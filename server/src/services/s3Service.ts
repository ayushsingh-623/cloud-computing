import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { env, SAFE_INLINE_MIME_TYPES } from '../config/environment.ts';
import { AppError } from '../utils/errors.ts';
import { resolveConfinedObjectPath } from '../utils/sanitize.ts';

interface SignedUploadPayload {
  kind: 'upload';
  uploadId: string;
  objectKey: string;
  ownerId: string;
  mimeType: string;
  maxSize: number;
  exp: number;
}

interface SignedDownloadPayload {
  kind: 'download';
  objectKey: string;
  fileName: string;
  mimeType: string;
  disposition: 'attachment' | 'inline';
  exp: number;
}

type SignedPayload = SignedUploadPayload | SignedDownloadPayload;

function signPayload(payload: SignedPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', env.uploadSigningSecret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifyToken<T extends SignedPayload>(token: string, expectedKind: T['kind']): T {
  const parts = token.split('.');
  if (parts.length !== 2) {
    throw new AppError(403, 'Invalid or malformed pre-signed URL token.', 'INVALID_SIGNATURE');
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', env.uploadSigningSecret)
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new AppError(403, 'Pre-signed URL signature verification failed.', 'INVALID_SIGNATURE');
  }

  let parsed: T;
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    throw new AppError(403, 'Invalid pre-signed URL payload.', 'INVALID_SIGNATURE');
  }

  if (parsed.kind !== expectedKind) {
    throw new AppError(403, 'Pre-signed URL scope mismatch.', 'INVALID_SIGNATURE');
  }

  if (Date.now() > parsed.exp) {
    throw new AppError(403, 'Pre-signed URL has expired. Request a new URL.', 'URL_EXPIRED');
  }

  return parsed;
}

export const s3Service = {
  /**
   * Generates a short-lived pre-signed PUT upload URL matching the Amazon S3 workflow.
   */
  createPresignedUploadUrl(params: {
    uploadId: string;
    objectKey: string;
    ownerId: string;
    mimeType: string;
    expectedSize: number;
  }): { uploadUrl: string; expiresIn: number; expiresAt: string; method: 'PUT' } {
    const expiresIn = env.presignedUrlTtlSeconds;
    const exp = Date.now() + expiresIn * 1000;
    const token = signPayload({
      kind: 'upload',
      uploadId: params.uploadId,
      objectKey: params.objectKey,
      ownerId: params.ownerId,
      mimeType: params.mimeType,
      maxSize: Math.min(params.expectedSize + 1024, env.maxFileSizeBytes),
      exp,
    });

    return {
      uploadUrl: `/api/storage/upload/${encodeURIComponent(token)}`,
      expiresIn,
      expiresAt: new Date(exp).toISOString(),
      method: 'PUT',
    };
  },

  verifyUploadToken(token: string): SignedUploadPayload {
    return verifyToken<SignedUploadPayload>(token, 'upload');
  },

  /**
   * Generates a short-lived pre-signed GET download or inline-preview URL.
   * SVG/HTML/script types are strictly forced to attachment disposition.
   */
  createPresignedDownloadUrl(params: {
    objectKey: string;
    fileName: string;
    mimeType: string;
    disposition?: 'attachment' | 'inline';
  }): { downloadUrl: string; expiresIn: number; expiresAt: string } {
    const expiresIn = env.presignedUrlTtlSeconds;
    const exp = Date.now() + expiresIn * 1000;
    const normalizedMime = params.mimeType.split(';')[0].trim().toLowerCase();
    const safeDisposition: 'attachment' | 'inline' =
      params.disposition === 'inline' && SAFE_INLINE_MIME_TYPES.has(normalizedMime)
        ? 'inline'
        : 'attachment';

    const token = signPayload({
      kind: 'download',
      objectKey: params.objectKey,
      fileName: params.fileName,
      mimeType: normalizedMime || 'application/octet-stream',
      disposition: safeDisposition,
      exp,
    });

    return {
      downloadUrl: `/api/storage/download/${encodeURIComponent(token)}`,
      expiresIn,
      expiresAt: new Date(exp).toISOString(),
    };
  },

  verifyDownloadToken(token: string): SignedDownloadPayload {
    return verifyToken<SignedDownloadPayload>(token, 'download');
  },

  /**
   * Writes raw object bytes strictly inside the private object storage root.
   */
  writeObject(objectKey: string, data: Buffer): { size: number; etag: string } {
    const targetPath = resolveConfinedObjectPath(objectKey);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tempPath, data);
    fs.renameSync(tempPath, targetPath);
    const etag = crypto.createHash('sha256').update(data).digest('hex').slice(0, 32);
    return { size: data.byteLength, etag };
  },

  /**
   * Verifies object presence & actual stored byte length (S3 HeadObject equivalent).
   */
  headObject(objectKey: string): { exists: boolean; size: number; etag: string } {
    const targetPath = resolveConfinedObjectPath(objectKey);
    if (!fs.existsSync(targetPath)) {
      return { exists: false, size: 0, etag: '' };
    }
    const stat = fs.statSync(targetPath);
    if (!stat.isFile()) {
      return { exists: false, size: 0, etag: '' };
    }
    const data = fs.readFileSync(targetPath);
    const etag = crypto.createHash('sha256').update(data).digest('hex').slice(0, 32);
    return { exists: true, size: stat.size, etag };
  },

  /**
   * Opens a safe read stream for a stored object.
   */
  getObjectStream(objectKey: string): { stream: fs.ReadStream; size: number } {
    const targetPath = resolveConfinedObjectPath(objectKey);
    if (!fs.existsSync(targetPath)) {
      throw new AppError(404, 'Stored object not found.', 'OBJECT_NOT_FOUND');
    }
    const stat = fs.statSync(targetPath);
    return {
      stream: fs.createReadStream(targetPath),
      size: stat.size,
    };
  },

  /**
   * Permanently deletes a binary object from storage (used only on permanent delete / trash empty).
   */
  deleteObject(objectKey: string): void {
    const targetPath = resolveConfinedObjectPath(objectKey);
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  },
};
