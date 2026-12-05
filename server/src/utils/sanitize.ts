import crypto from 'node:crypto';
import path from 'node:path';
import { env } from '../config/environment.ts';
import { AppError } from './errors.ts';

/**
 * Sanitizes an untrusted user-supplied file or folder name for safe metadata storage
 * and display without allowing path traversal or control characters.
 */
export function sanitizeDisplayName(input: string, maxLength = 180): string {
  const stripped = input
    // Strip control characters and null bytes
    .replace(/[\u0000-\u001F\u007F]/g, '')
    // Replace path separators and forbidden filesystem chars
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

  if (!stripped || stripped === '.' || stripped === '..') {
    throw new AppError(400, 'Please provide a valid file or folder name.', 'INVALID_NAME');
  }

  if (stripped.length > maxLength) {
    const ext = path.extname(stripped);
    if (ext && ext.length < 20) {
      return `${stripped.slice(0, maxLength - ext.length)}${ext}`;
    }
    return stripped.slice(0, maxLength);
  }

  return stripped;
}

/**
 * Generates a unique, non-guessable S3/object storage key decoupled from user filenames.
 */
export function buildObjectKey(ownerId: string, originalName: string): string {
  const safeOwner = ownerId.replace(/[^a-zA-Z0-9_-]/g, '');
  const rawExt = path.extname(originalName).toLowerCase();
  const safeExt = /^\.[a-z0-9]{1,12}$/.test(rawExt) ? rawExt : '.bin';
  return `users/${safeOwner}/${crypto.randomUUID()}${safeExt}`;
}

/**
 * Resolves an object key to a confined local filesystem path and verifies trailing path.sep boundary.
 */
export function resolveConfinedObjectPath(objectKey: string): string {
  if (!objectKey || objectKey.includes('\0') || objectKey.includes('..')) {
    throw new AppError(400, 'Invalid object key.', 'INVALID_OBJECT_KEY');
  }
  const baseDir = path.resolve(env.objectsDir);
  const resolved = path.resolve(baseDir, objectKey);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new AppError(403, 'Access outside storage boundary denied.', 'PATH_TRAVERSAL_BLOCKED');
  }
  return resolved;
}

/**
 * Formats an RFC 5987 safe Content-Disposition header value.
 */
export function formatContentDisposition(
  disposition: 'attachment' | 'inline',
  fileName: string
): string {
  const asciiSafe = fileName
    .replace(/[\r\n"\\]/g, '_')
    .replace(/[^\x20-\x7E]/g, '_')
    .slice(0, 150) || 'download';
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `${disposition}; filename="${asciiSafe}"; filename*=UTF-8''${encoded}`;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateShareToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}
