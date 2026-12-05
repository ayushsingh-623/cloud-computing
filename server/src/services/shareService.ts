import crypto from 'node:crypto';
import { db } from '../config/database.ts';
import { SAFE_INLINE_MIME_TYPES, type FileCategory } from '../config/environment.ts';
import type { ShareRecord } from '../models/types.ts';
import { AppError } from '../utils/errors.ts';
import { logger } from '../utils/logger.ts';
import { generateShareToken, hashToken } from '../utils/sanitize.ts';
import { s3Service } from './s3Service.ts';

export type ShareStatus = 'active' | 'expired' | 'revoked' | 'limit_reached';

export interface ShareListItem {
  id: string;
  fileId: string;
  fileName: string;
  fileCategory: FileCategory;
  fileSize: number;
  mimeType: string;
  tokenPreview: string;
  expiresAt: string;
  isRevoked: boolean;
  downloadCount: number;
  maxDownloads: number | null;
  status: ShareStatus;
  createdAt: string;
}

function computeStatus(share: ShareRecord, fileDeleted: boolean): ShareStatus {
  if (share.isRevoked || fileDeleted) return 'revoked';
  if (Date.now() > new Date(share.expiresAt).getTime()) return 'expired';
  if (share.maxDownloads !== null && share.downloadCount >= share.maxDownloads) return 'limit_reached';
  return 'active';
}

export const shareService = {
  createShare(
    userId: string,
    params: { fileId: string; expiresInHours: number; maxDownloads?: number | null }
  ) {
    const file = db.data.files.find((f) => f.id === params.fileId && f.owner === userId);
    if (!file || file.isDeleted) {
      throw new AppError(404, 'File not found or currently in Trash.', 'FILE_NOT_FOUND');
    }

    const clampedHours = Math.max(1, Math.min(24 * 30, Math.round(params.expiresInHours)));
    const rawToken = generateShareToken();
    const tokenHash = hashToken(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + clampedHours * 3600 * 1000).toISOString();

    const share: ShareRecord = {
      id: crypto.randomUUID(),
      file: file.id,
      owner: userId,
      tokenHash,
      tokenPreview: `${rawToken.slice(0, 6)}...${rawToken.slice(-4)}`,
      expiresAt,
      isRevoked: false,
      downloadCount: 0,
      maxDownloads: params.maxDownloads && params.maxDownloads > 0 ? Math.min(1000, params.maxDownloads) : null,
      createdAt: now.toISOString(),
    };

    db.data.shares.push(share);
    db.persist();

    logger.info('Share link created', { userId, fileId: file.id, shareId: share.id, expiresInHours: clampedHours });

    return {
      share: {
        id: share.id,
        fileId: file.id,
        fileName: file.originalName,
        fileCategory: file.fileCategory,
        fileSize: file.fileSize,
        mimeType: file.mimeType,
        tokenPreview: share.tokenPreview,
        expiresAt: share.expiresAt,
        isRevoked: share.isRevoked,
        downloadCount: share.downloadCount,
        maxDownloads: share.maxDownloads,
        status: 'active' as ShareStatus,
        createdAt: share.createdAt,
      },
      // Plaintext token returned strictly once on creation
      shareToken: rawToken,
      sharePath: `/s/${rawToken}`,
    };
  },

  listUserShares(userId: string, fileId?: string): ShareListItem[] {
    const filesById = new Map(
      db.data.files.filter((f) => f.owner === userId).map((f) => [f.id, f])
    );

    return db.data.shares
      .filter((s) => s.owner === userId && (!fileId || s.file === fileId))
      .map((s) => {
        const file = filesById.get(s.file);
        if (!file) return null;
        return {
          id: s.id,
          fileId: file.id,
          fileName: file.originalName,
          fileCategory: file.fileCategory,
          fileSize: file.fileSize,
          mimeType: file.mimeType,
          tokenPreview: s.tokenPreview,
          expiresAt: s.expiresAt,
          isRevoked: s.isRevoked,
          downloadCount: s.downloadCount,
          maxDownloads: s.maxDownloads,
          status: computeStatus(s, file.isDeleted),
          createdAt: s.createdAt,
        };
      })
      .filter((item): item is ShareListItem => item !== null)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  revokeShare(userId: string, shareId: string): { id: string; isRevoked: boolean } {
    const share = db.data.shares.find((s) => s.id === shareId && s.owner === userId);
    if (!share) {
      throw new AppError(404, 'Share link not found.', 'SHARE_NOT_FOUND');
    }
    share.isRevoked = true;
    db.persist();
    logger.info('Share link revoked', { userId, shareId });
    return { id: share.id, isRevoked: true };
  },

  privateResolveValidShare(rawToken: string) {
    if (!rawToken || rawToken.length < 16 || rawToken.length > 128) {
      throw new AppError(404, 'This share link is invalid or does not exist.', 'SHARE_INVALID');
    }
    const lookupHash = hashToken(rawToken);
    const share = db.data.shares.find((s) => {
      const a = Buffer.from(s.tokenHash, 'hex');
      const b = Buffer.from(lookupHash, 'hex');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    });

    if (!share) {
      throw new AppError(404, 'This share link is invalid or does not exist.', 'SHARE_INVALID');
    }

    const file = db.data.files.find((f) => f.id === share.file);
    if (!file || file.isDeleted) {
      throw new AppError(410, 'The shared file is no longer available.', 'SHARE_UNAVAILABLE');
    }

    if (share.isRevoked) {
      throw new AppError(410, 'This share link has been revoked by the owner.', 'SHARE_REVOKED');
    }

    if (Date.now() > new Date(share.expiresAt).getTime()) {
      throw new AppError(410, 'This share link has expired.', 'SHARE_EXPIRED');
    }

    if (share.maxDownloads !== null && share.downloadCount >= share.maxDownloads) {
      throw new AppError(410, 'This share link has reached its maximum download limit.', 'SHARE_LIMIT_REACHED');
    }

    const owner = db.data.users.find((u) => u.id === share.owner);
    return { share, file, ownerName: owner?.name || 'CloudVault User' };
  },

  inspectPublicShare(rawToken: string) {
    const { share, file, ownerName } = this.privateResolveValidShare(rawToken);
    const normalizedMime = file.mimeType.split(';')[0].trim().toLowerCase();
    const canPreviewInline = SAFE_INLINE_MIME_TYPES.has(normalizedMime);

    let previewUrl: string | null = null;
    if (canPreviewInline) {
      previewUrl = s3Service.createPresignedDownloadUrl({
        objectKey: file.objectKey,
        fileName: file.originalName,
        mimeType: file.mimeType,
        disposition: 'inline',
      }).downloadUrl;
    }

    return {
      fileName: file.originalName,
      fileSize: file.fileSize,
      fileCategory: file.fileCategory,
      mimeType: file.mimeType,
      uploadedAt: file.uploadedAt,
      sharedBy: ownerName,
      expiresAt: share.expiresAt,
      downloadCount: share.downloadCount,
      maxDownloads: share.maxDownloads,
      canPreviewInline,
      previewUrl,
    };
  },

  getPublicShareDownloadUrl(rawToken: string) {
    const { share, file } = this.privateResolveValidShare(rawToken);
    const signed = s3Service.createPresignedDownloadUrl({
      objectKey: file.objectKey,
      fileName: file.originalName,
      mimeType: file.mimeType,
      disposition: 'attachment',
    });

    share.downloadCount += 1;
    db.persist();
    logger.info('Public share download authorized', { shareId: share.id, fileId: file.id });

    return {
      downloadUrl: signed.downloadUrl,
      expiresIn: signed.expiresIn,
      fileName: file.originalName,
      downloadCount: share.downloadCount,
    };
  },
};
