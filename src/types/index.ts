export type FileCategory = 'document' | 'image' | 'video' | 'audio' | 'other';

export interface User {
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

export interface InfrastructureInfo {
  databaseDriver: string;
  storageDriver: string;
  awsRegion: string;
  s3BucketConfigured: boolean;
  cloudWatchLogGroup: string;
  presignedUrlTtlSeconds: number;
  maxFileSizeBytes: number;
}

export interface FolderItem {
  id: string;
  owner: string;
  name: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FileItem {
  id: string;
  owner: string;
  originalName: string;
  objectKey: string;
  mimeType: string;
  fileSize: number;
  fileCategory: FileCategory;
  folder: string | null;
  folderName: string | null;
  isStarred: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  lastAccessedAt: string;
  uploadedAt: string;
  updatedAt: string;
  etag: string;
  canPreviewInline: boolean;
  activeShareCount: number;
  thumbnailUrl: string | null;
}

export interface BreadcrumbItem {
  id: string | null;
  name: string;
}

export type ShareStatus = 'active' | 'expired' | 'revoked' | 'limit_reached';

export interface ShareItem {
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

export interface PublicShareInfo {
  fileName: string;
  fileSize: number;
  fileCategory: FileCategory;
  mimeType: string;
  uploadedAt: string;
  sharedBy: string;
  expiresAt: string;
  downloadCount: number;
  maxDownloads: number | null;
  canPreviewInline: boolean;
  previewUrl: string | null;
}

export interface CategoryStat {
  category: FileCategory;
  count: number;
  totalSize: number;
  shareOfUsedPercent: number;
}

export interface DashboardStats {
  totalFiles: number;
  totalFolders: number;
  starredCount: number;
  sharedCount: number;
  trashCount: number;
  trashSize: number;
  storageLimit: number;
  storageUsed: number;
  availableStorage: number;
  usagePercent: number;
  categoryBreakdown: CategoryStat[];
}

export interface ApiSuccessResponse<T> {
  success: true;
  message?: string;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Array<{ field: string; message: string }>;
  };
}
