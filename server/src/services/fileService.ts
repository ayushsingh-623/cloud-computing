import crypto from 'node:crypto';
import { db } from '../config/database.ts';
import {
  classifyFileCategory,
  env,
  isAllowedUpload,
  SAFE_INLINE_MIME_TYPES,
  type FileCategory,
} from '../config/environment.ts';
import type { FileRecord, FolderRecord, PendingUploadRecord } from '../models/types.ts';
import { AppError } from '../utils/errors.ts';
import { logger } from '../utils/logger.ts';
import { buildObjectKey, sanitizeDisplayName } from '../utils/sanitize.ts';
import { s3Service } from './s3Service.ts';

export interface ListFilesQuery {
  view?: 'all' | 'recent' | 'starred' | 'trash';
  folder?: string | null;
  search?: string;
  category?: FileCategory | 'all';
  dateRange?: 'all' | 'today' | '7d' | '30d';
  sortBy?: 'name' | 'size' | 'date';
  sortOrder?: 'asc' | 'desc';
}

export interface FileResponse extends FileRecord {
  folderName: string | null;
  canPreviewInline: boolean;
  activeShareCount: number;
  thumbnailUrl: string | null;
}

function enrichFile(file: FileRecord, foldersById: Map<string, FolderRecord>): FileResponse {
  const now = Date.now();
  const activeShareCount = db.data.shares.filter(
    (s) =>
      s.file === file.id &&
      !s.isRevoked &&
      new Date(s.expiresAt).getTime() > now &&
      (s.maxDownloads === null || s.downloadCount < s.maxDownloads)
  ).length;

  const normalizedMime = file.mimeType.split(';')[0].trim().toLowerCase();
  const canPreviewInline = SAFE_INLINE_MIME_TYPES.has(normalizedMime);

  let thumbnailUrl: string | null = null;
  if (!file.isDeleted && file.fileCategory === 'image' && canPreviewInline) {
    thumbnailUrl = s3Service.createPresignedDownloadUrl({
      objectKey: file.objectKey,
      fileName: file.originalName,
      mimeType: file.mimeType,
      disposition: 'inline',
    }).downloadUrl;
  }

  return {
    ...file,
    folderName: file.folder ? foldersById.get(file.folder)?.name ?? null : null,
    canPreviewInline,
    activeShareCount,
    thumbnailUrl,
  };
}

function getOwnedFile(userId: string, fileId: string): FileRecord {
  const file = db.data.files.find((f) => f.id === fileId && f.owner === userId);
  if (!file) {
    throw new AppError(404, 'File not found.', 'FILE_NOT_FOUND');
  }
  return file;
}

export const fileService = {
  listFiles(userId: string, query: ListFilesQuery = {}): {
    files: FileResponse[];
    folders: FolderRecord[];
    breadcrumbs: Array<{ id: string | null; name: string }>;
  } {
    const view = query.view || 'all';
    const userFolders = db.data.folders.filter((f) => f.owner === userId);
    const foldersById = new Map(userFolders.map((f) => [f.id, f]));

    const search = (query.search || '').trim().toLowerCase();
    const category = query.category || 'all';
    const dateRange = query.dateRange || 'all';
    const sortBy = query.sortBy || 'date';
    const sortOrder = query.sortOrder || (sortBy === 'name' ? 'asc' : 'desc');

    let files = db.data.files.filter((f) => f.owner === userId);

    if (view === 'trash') {
      files = files.filter((f) => f.isDeleted);
    } else {
      files = files.filter((f) => !f.isDeleted);
      if (view === 'starred') {
        files = files.filter((f) => f.isStarred);
      } else if (view === 'all' && !search && category === 'all' && dateRange === 'all') {
        if (query.folder !== undefined) {
          const folderTarget = query.folder || null;
          files = files.filter((f) => f.folder === folderTarget);
        }
      } else if (view === 'all' && query.folder) {
        files = files.filter((f) => f.folder === query.folder);
      }
    }

    if (search) {
      files = files.filter((f) => f.originalName.toLowerCase().includes(search));
    }

    if (category !== 'all') {
      files = files.filter((f) => f.fileCategory === category);
    }

    if (dateRange !== 'all') {
      const now = Date.now();
      const windowMs =
        dateRange === 'today'
          ? 24 * 3600 * 1000
          : dateRange === '7d'
          ? 7 * 24 * 3600 * 1000
          : 30 * 24 * 3600 * 1000;
      files = files.filter((f) => now - new Date(f.uploadedAt).getTime() <= windowMs);
    }

    files.sort((a, b) => {
      let cmp = 0;
      if (view === 'recent' && !query.sortBy) {
        cmp = new Date(a.lastAccessedAt).getTime() - new Date(b.lastAccessedAt).getTime();
        return -cmp;
      }
      if (sortBy === 'name') {
        cmp = a.originalName.localeCompare(b.originalName, undefined, { sensitivity: 'base' });
      } else if (sortBy === 'size') {
        cmp = a.fileSize - b.fileSize;
      } else {
        const aTime = new Date(view === 'trash' && a.deletedAt ? a.deletedAt : a.updatedAt).getTime();
        const bTime = new Date(view === 'trash' && b.deletedAt ? b.deletedAt : b.updatedAt).getTime();
        cmp = aTime - bTime;
      }
      return sortOrder === 'asc' ? cmp : -cmp;
    });

    // Subfolders shown in 'all' view when inside a folder (or root)
    let visibleFolders: FolderRecord[] = [];
    if (view === 'all') {
      const currentParent = query.folder || null;
      visibleFolders = userFolders
        .filter((f) => (search ? f.name.toLowerCase().includes(search) : f.parentId === currentParent))
        .sort((a, b) => a.name.localeCompare(b.name));
    }

    // Build folder breadcrumbs
    const breadcrumbs: Array<{ id: string | null; name: string }> = [{ id: null, name: 'My Files' }];
    if (query.folder && foldersById.has(query.folder)) {
      const trail: FolderRecord[] = [];
      let cursor: FolderRecord | undefined = foldersById.get(query.folder);
      const seen = new Set<string>();
      while (cursor && !seen.has(cursor.id)) {
        seen.add(cursor.id);
        trail.unshift(cursor);
        cursor = cursor.parentId ? foldersById.get(cursor.parentId) : undefined;
      }
      for (const node of trail) {
        breadcrumbs.push({ id: node.id, name: node.name });
      }
    }

    return {
      files: files.map((f) => enrichFile(f, foldersById)),
      folders: visibleFolders,
      breadcrumbs,
    };
  },

  listAllFolders(userId: string): FolderRecord[] {
    return db.data.folders
      .filter((f) => f.owner === userId)
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  createFolder(userId: string, name: string, parentId: string | null = null): FolderRecord {
    const cleanName = sanitizeDisplayName(name, 80);
    if (parentId) {
      const parent = db.data.folders.find((f) => f.id === parentId && f.owner === userId);
      if (!parent) {
        throw new AppError(404, 'Parent folder not found.', 'FOLDER_NOT_FOUND');
      }
    }

    const duplicate = db.data.folders.find(
      (f) =>
        f.owner === userId &&
        f.parentId === (parentId || null) &&
        f.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      throw new AppError(409, 'A folder with this name already exists here.', 'FOLDER_EXISTS');
    }

    const now = new Date().toISOString();
    const folder: FolderRecord = {
      id: crypto.randomUUID(),
      owner: userId,
      name: cleanName,
      parentId: parentId || null,
      createdAt: now,
      updatedAt: now,
    };
    db.data.folders.push(folder);
    db.persist();
    logger.info('Folder created', { userId, folderId: folder.id });
    return folder;
  },

  renameFolder(userId: string, folderId: string, name: string): FolderRecord {
    const folder = db.data.folders.find((f) => f.id === folderId && f.owner === userId);
    if (!folder) {
      throw new AppError(404, 'Folder not found.', 'FOLDER_NOT_FOUND');
    }
    const cleanName = sanitizeDisplayName(name, 80);
    const duplicate = db.data.folders.find(
      (f) =>
        f.owner === userId &&
        f.parentId === folder.parentId &&
        f.id !== folder.id &&
        f.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      throw new AppError(409, 'A folder with this name already exists here.', 'FOLDER_EXISTS');
    }
    folder.name = cleanName;
    folder.updatedAt = new Date().toISOString();
    db.persist();
    return folder;
  },

  deleteFolder(userId: string, folderId: string): { movedFilesToTrash: number } {
    const target = db.data.folders.find((f) => f.id === folderId && f.owner === userId);
    if (!target) {
      throw new AppError(404, 'Folder not found.', 'FOLDER_NOT_FOUND');
    }

    // Gather folder + all descendant folders
    const toRemove = new Set<string>([folderId]);
    let added = true;
    while (added) {
      added = false;
      for (const f of db.data.folders) {
        if (f.owner === userId && f.parentId && toRemove.has(f.parentId) && !toRemove.has(f.id)) {
          toRemove.add(f.id);
          added = true;
        }
      }
    }

    const now = new Date().toISOString();
    let movedFilesToTrash = 0;
    for (const file of db.data.files) {
      if (file.owner === userId && file.folder && toRemove.has(file.folder)) {
        file.folder = null;
        if (!file.isDeleted) {
          file.isDeleted = true;
          file.deletedAt = now;
          file.updatedAt = now;
          movedFilesToTrash += 1;
        }
      }
    }

    db.data.folders = db.data.folders.filter((f) => !toRemove.has(f.id));
    db.persist();
    logger.info('Folder removed', { userId, folderId, movedFilesToTrash });
    return { movedFilesToTrash };
  },

  /**
   * Step 2-4 of the S3 upload workflow: validate user quota, MIME type & size,
   * record a pending upload, and issue a short-lived pre-signed PUT URL.
   */
  requestUploadUrl(
    userId: string,
    params: { fileName: string; mimeType: string; fileSize: number; folder?: string | null }
  ) {
    const user = db.data.users.find((u) => u.id === userId);
    if (!user) {
      throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
    }

    const originalName = sanitizeDisplayName(params.fileName);
    const mimeType = (params.mimeType || 'application/octet-stream').split(';')[0].trim().toLowerCase();

    if (!Number.isFinite(params.fileSize) || params.fileSize <= 0) {
      throw new AppError(400, 'File must be greater than 0 bytes.', 'INVALID_FILE_SIZE');
    }
    if (params.fileSize > env.maxFileSizeBytes) {
      const limitMb = Math.round(env.maxFileSizeBytes / (1024 * 1024));
      throw new AppError(413, `File exceeds the ${limitMb} MB single-file limit.`, 'FILE_TOO_LARGE');
    }
    if (!isAllowedUpload(mimeType, originalName)) {
      throw new AppError(
        415,
        'This file type is not permitted for security reasons (executable and active HTML/SVG scripts are blocked).',
        'UNSUPPORTED_MEDIA_TYPE'
      );
    }

    const used = db.recalculateUserStorage(userId);
    if (used + params.fileSize > user.storageLimit) {
      throw new AppError(507, 'Insufficient storage quota. Remove unused files from Trash to free space.', 'QUOTA_EXCEEDED');
    }

    const folderId = params.folder || null;
    if (folderId) {
      const folderExists = db.data.folders.some((f) => f.id === folderId && f.owner === userId);
      if (!folderExists) {
        throw new AppError(404, 'Target folder not found.', 'FOLDER_NOT_FOUND');
      }
    }

    db.pruneExpiredPendingUploads();

    const uploadId = crypto.randomUUID();
    const objectKey = buildObjectKey(userId, originalName);
    const signed = s3Service.createPresignedUploadUrl({
      uploadId,
      objectKey,
      ownerId: userId,
      mimeType,
      expectedSize: params.fileSize,
    });

    const pending: PendingUploadRecord = {
      id: uploadId,
      owner: userId,
      objectKey,
      originalName,
      mimeType,
      expectedSize: params.fileSize,
      folder: folderId,
      expiresAt: signed.expiresAt,
      uploaded: false,
      actualSize: 0,
      etag: '',
      createdAt: new Date().toISOString(),
    };

    db.data.pendingUploads.push(pending);
    db.persist();

    logger.info('Pre-signed upload URL issued', { userId, uploadId, mimeType, fileSize: params.fileSize });

    return {
      uploadId,
      objectKey,
      uploadUrl: signed.uploadUrl,
      method: signed.method,
      expiresIn: signed.expiresIn,
      expiresAt: signed.expiresAt,
      headers: {
        'Content-Type': mimeType,
      },
    };
  },

  /**
   * Step 5 (local pre-signed PUT target): persists binary payload into private storage.
   */
  receivePresignedUpload(token: string, bodyBuffer: Buffer): { uploadId: string; size: number; etag: string } {
    const payload = s3Service.verifyUploadToken(token);
    const pending = db.data.pendingUploads.find(
      (p) => p.id === payload.uploadId && p.owner === payload.ownerId && p.objectKey === payload.objectKey
    );
    if (!pending) {
      throw new AppError(404, 'Upload session not found or already finalized.', 'UPLOAD_NOT_FOUND');
    }
    if (Date.now() > new Date(pending.expiresAt).getTime()) {
      throw new AppError(403, 'Upload session expired.', 'URL_EXPIRED');
    }
    if (bodyBuffer.byteLength === 0) {
      throw new AppError(400, 'Uploaded payload is empty.', 'EMPTY_UPLOAD');
    }
    if (bodyBuffer.byteLength > payload.maxSize || bodyBuffer.byteLength > env.maxFileSizeBytes) {
      throw new AppError(413, 'Uploaded payload exceeds declared file size limit.', 'FILE_TOO_LARGE');
    }

    const written = s3Service.writeObject(pending.objectKey, bodyBuffer);
    pending.uploaded = true;
    pending.actualSize = written.size;
    pending.etag = written.etag;
    db.persist();

    return { uploadId: pending.id, size: written.size, etag: written.etag };
  },

  /**
   * Step 6-7: verifies object exists in storage via headObject and commits file metadata.
   */
  completeUpload(userId: string, uploadId: string): FileResponse {
    const idx = db.data.pendingUploads.findIndex((p) => p.id === uploadId && p.owner === userId);
    if (idx === -1) {
      throw new AppError(404, 'Pending upload not found.', 'UPLOAD_NOT_FOUND');
    }

    const pending = db.data.pendingUploads[idx];
    const head = s3Service.headObject(pending.objectKey);
    if (!head.exists || head.size <= 0) {
      throw new AppError(400, 'Uploaded object could not be verified in storage.', 'OBJECT_VERIFICATION_FAILED');
    }

    const user = db.data.users.find((u) => u.id === userId);
    if (!user) {
      throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
    }

    const currentUsed = db.recalculateUserStorage(userId);
    if (currentUsed + head.size > user.storageLimit) {
      s3Service.deleteObject(pending.objectKey);
      db.data.pendingUploads.splice(idx, 1);
      db.persist();
      throw new AppError(507, 'Storage quota exceeded during upload verification.', 'QUOTA_EXCEEDED');
    }

    const now = new Date().toISOString();
    const record: FileRecord = {
      id: crypto.randomUUID(),
      owner: userId,
      originalName: pending.originalName,
      objectKey: pending.objectKey,
      mimeType: pending.mimeType,
      fileSize: head.size,
      fileCategory: classifyFileCategory(pending.mimeType, pending.originalName),
      folder: pending.folder,
      isStarred: false,
      isDeleted: false,
      deletedAt: null,
      lastAccessedAt: now,
      uploadedAt: now,
      updatedAt: now,
      etag: head.etag,
    };

    db.data.files.push(record);
    db.data.pendingUploads.splice(idx, 1);
    db.recalculateUserStorage(userId);
    db.persist();

    logger.info('File upload verified and committed', {
      userId,
      fileId: record.id,
      fileSize: record.fileSize,
      category: record.fileCategory,
    });

    const foldersById = new Map(
      db.data.folders.filter((f) => f.owner === userId).map((f) => [f.id, f])
    );
    return enrichFile(record, foldersById);
  },

  getFileById(userId: string, fileId: string): FileResponse {
    const file = getOwnedFile(userId, fileId);
    file.lastAccessedAt = new Date().toISOString();
    db.persist();
    const foldersById = new Map(
      db.data.folders.filter((f) => f.owner === userId).map((f) => [f.id, f])
    );
    return enrichFile(file, foldersById);
  },

  getDownloadUrl(userId: string, fileId: string, disposition: 'attachment' | 'inline' = 'attachment') {
    const file = getOwnedFile(userId, fileId);
    if (file.isDeleted) {
      throw new AppError(400, 'Restore this file from Trash before downloading or previewing.', 'FILE_IN_TRASH');
    }
    const head = s3Service.headObject(file.objectKey);
    if (!head.exists) {
      throw new AppError(404, 'Stored file object is missing.', 'OBJECT_NOT_FOUND');
    }

    file.lastAccessedAt = new Date().toISOString();
    db.persist();

    const signed = s3Service.createPresignedDownloadUrl({
      objectKey: file.objectKey,
      fileName: file.originalName,
      mimeType: file.mimeType,
      disposition,
    });

    logger.info('Pre-signed download URL issued', { userId, fileId, disposition });
    return {
      downloadUrl: signed.downloadUrl,
      expiresIn: signed.expiresIn,
      expiresAt: signed.expiresAt,
      fileName: file.originalName,
      mimeType: file.mimeType,
      fileSize: file.fileSize,
    };
  },

  renameFile(userId: string, fileId: string, newName: string): FileResponse {
    const file = getOwnedFile(userId, fileId);
    const cleanName = sanitizeDisplayName(newName);
    file.originalName = cleanName;
    file.fileCategory = classifyFileCategory(file.mimeType, cleanName);
    file.updatedAt = new Date().toISOString();
    db.persist();
    const foldersById = new Map(
      db.data.folders.filter((f) => f.owner === userId).map((f) => [f.id, f])
    );
    return enrichFile(file, foldersById);
  },

  moveFile(userId: string, fileId: string, folderId: string | null): FileResponse {
    const file = getOwnedFile(userId, fileId);
    if (folderId) {
      const target = db.data.folders.find((f) => f.id === folderId && f.owner === userId);
      if (!target) {
        throw new AppError(404, 'Destination folder not found.', 'FOLDER_NOT_FOUND');
      }
    }
    file.folder = folderId || null;
    file.updatedAt = new Date().toISOString();
    db.persist();
    const foldersById = new Map(
      db.data.folders.filter((f) => f.owner === userId).map((f) => [f.id, f])
    );
    return enrichFile(file, foldersById);
  },

  toggleStar(userId: string, fileId: string, isStarred?: boolean): FileResponse {
    const file = getOwnedFile(userId, fileId);
    if (file.isDeleted) {
      throw new AppError(400, 'Cannot star a file in Trash.', 'FILE_IN_TRASH');
    }
    file.isStarred = typeof isStarred === 'boolean' ? isStarred : !file.isStarred;
    file.updatedAt = new Date().toISOString();
    db.persist();
    const foldersById = new Map(
      db.data.folders.filter((f) => f.owner === userId).map((f) => [f.id, f])
    );
    return enrichFile(file, foldersById);
  },

  /**
   * Soft delete: moves file to Trash without deleting the underlying S3 object.
   */
  softDeleteFile(userId: string, fileId: string): FileResponse {
    const file = getOwnedFile(userId, fileId);
    if (file.isDeleted) {
      // Idempotent soft-delete return
      const foldersById = new Map(
        db.data.folders.filter((f) => f.owner === userId).map((f) => [f.id, f])
      );
      return enrichFile(file, foldersById);
    }
    const now = new Date().toISOString();
    file.isDeleted = true;
    file.isStarred = false;
    file.deletedAt = now;
    file.updatedAt = now;
    db.persist();
    logger.info('File moved to trash', { userId, fileId });
    const foldersById = new Map(
      db.data.folders.filter((f) => f.owner === userId).map((f) => [f.id, f])
    );
    return enrichFile(file, foldersById);
  },

  restoreFile(userId: string, fileId: string): FileResponse {
    const file = getOwnedFile(userId, fileId);
    file.isDeleted = false;
    file.deletedAt = null;
    if (file.folder) {
      const folderStillExists = db.data.folders.some((f) => f.id === file.folder && f.owner === userId);
      if (!folderStillExists) {
        file.folder = null;
      }
    }
    file.updatedAt = new Date().toISOString();
    db.persist();
    logger.info('File restored from trash', { userId, fileId });
    const foldersById = new Map(
      db.data.folders.filter((f) => f.owner === userId).map((f) => [f.id, f])
    );
    return enrichFile(file, foldersById);
  },

  /**
   * Permanent delete: removes object from S3/storage, revokes share links, and reclaims quota.
   */
  permanentDeleteFile(userId: string, fileId: string): { deletedId: string; reclaimedBytes: number } {
    const idx = db.data.files.findIndex((f) => f.id === fileId && f.owner === userId);
    if (idx === -1) {
      throw new AppError(404, 'File not found.', 'FILE_NOT_FOUND');
    }
    const file = db.data.files[idx];
    s3Service.deleteObject(file.objectKey);
    db.data.files.splice(idx, 1);
    db.data.shares = db.data.shares.filter((s) => s.file !== file.id);
    db.recalculateUserStorage(userId);
    db.persist();
    logger.info('File permanently deleted', { userId, fileId, reclaimedBytes: file.fileSize });
    return { deletedId: file.id, reclaimedBytes: file.fileSize };
  },

  emptyTrash(userId: string): { deletedCount: number; reclaimedBytes: number } {
    const trashed = db.data.files.filter((f) => f.owner === userId && f.isDeleted);
    let reclaimedBytes = 0;
    const trashedIds = new Set<string>();
    for (const file of trashed) {
      s3Service.deleteObject(file.objectKey);
      reclaimedBytes += file.fileSize;
      trashedIds.add(file.id);
    }
    db.data.files = db.data.files.filter((f) => !trashedIds.has(f.id));
    db.data.shares = db.data.shares.filter((s) => !trashedIds.has(s.file));
    db.recalculateUserStorage(userId);
    db.persist();
    logger.info('Trash emptied', { userId, deletedCount: trashed.length, reclaimedBytes });
    return { deletedCount: trashed.length, reclaimedBytes };
  },
};
