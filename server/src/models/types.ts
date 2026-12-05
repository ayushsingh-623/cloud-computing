import type { FileCategory } from '../config/environment.ts';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  avatarUrl: string | null;
  storageLimit: number;
  storageUsed: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  storageLimit: number;
  storageUsed: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FolderRecord {
  id: string;
  owner: string;
  name: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FileRecord {
  id: string;
  owner: string;
  originalName: string;
  objectKey: string;
  mimeType: string;
  fileSize: number;
  fileCategory: FileCategory;
  folder: string | null;
  isStarred: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  lastAccessedAt: string;
  uploadedAt: string;
  updatedAt: string;
  etag: string;
}

export interface ShareRecord {
  id: string;
  file: string;
  owner: string;
  tokenHash: string;
  tokenPreview: string;
  expiresAt: string;
  isRevoked: boolean;
  downloadCount: number;
  maxDownloads: number | null;
  createdAt: string;
}

export interface PendingUploadRecord {
  id: string;
  owner: string;
  objectKey: string;
  originalName: string;
  mimeType: string;
  expectedSize: number;
  folder: string | null;
  expiresAt: string;
  uploaded: boolean;
  actualSize: number;
  etag: string;
  createdAt: string;
}

export interface DatabaseSchema {
  users: UserRecord[];
  folders: FolderRecord[];
  files: FileRecord[];
  shares: ShareRecord[];
  pendingUploads: PendingUploadRecord[];
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    storageLimit: user.storageLimit,
    storageUsed: user.storageUsed,
    isDemo: user.isDemo,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
