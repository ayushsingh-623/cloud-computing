import axios, { AxiosError } from 'axios';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  BreadcrumbItem,
  DashboardStats,
  FileCategory,
  FileItem,
  FolderItem,
  InfrastructureInfo,
  PublicShareInfo,
  ShareItem,
  User,
} from '../types';

// In-memory session token fallback for strict iframe environments where third-party cookies are blocked.
// Intentionally never persisted to localStorage or sessionStorage.
let memoryAccessToken: string | null = null;

export function setMemoryAccessToken(token: string | null): void {
  memoryAccessToken = token;
}

export function getMemoryAccessToken(): string | null {
  return memoryAccessToken;
}

export const apiClient = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    'X-Requested-With': 'XMLHttpRequest',
  },
});

apiClient.interceptors.request.use((config) => {
  if (memoryAccessToken) {
    config.headers.Authorization = `Bearer ${memoryAccessToken}`;
  }
  return config;
});

export function extractApiError(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    const axiosErr = err as AxiosError<ApiErrorResponse>;
    const msg = axiosErr.response?.data?.error?.message;
    if (msg) return msg;
    if (axiosErr.message) return axiosErr.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export const authApi = {
  async register(payload: {
    name: string;
    email: string;
    password: string;
    includeStarterFiles?: boolean;
  }): Promise<{ user: User; token: string }> {
    const res = await apiClient.post<ApiSuccessResponse<{ user: User; token: string }>>(
      '/auth/register',
      payload
    );
    setMemoryAccessToken(res.data.data.token);
    return res.data.data;
  },

  async login(payload: { email: string; password: string }): Promise<{ user: User; token: string }> {
    const res = await apiClient.post<ApiSuccessResponse<{ user: User; token: string }>>(
      '/auth/login',
      payload
    );
    setMemoryAccessToken(res.data.data.token);
    return res.data.data;
  },

  async startDemo(): Promise<{ user: User; token: string }> {
    const res = await apiClient.post<ApiSuccessResponse<{ user: User; token: string }>>('/auth/demo');
    setMemoryAccessToken(res.data.data.token);
    return res.data.data;
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      setMemoryAccessToken(null);
    }
  },

  async getProfile(): Promise<{ user: User; infrastructure: InfrastructureInfo }> {
    const res = await apiClient.get<
      ApiSuccessResponse<{ user: User; infrastructure: InfrastructureInfo }>
    >('/auth/profile');
    return res.data.data;
  },

  async updateProfile(payload: {
    name?: string;
    currentPassword?: string;
    newPassword?: string;
  }): Promise<User> {
    const res = await apiClient.patch<ApiSuccessResponse<{ user: User }>>('/auth/profile', payload);
    return res.data.data.user;
  },
};

export interface ListFilesParams {
  view?: 'all' | 'recent' | 'starred' | 'trash';
  folder?: string | null;
  search?: string;
  category?: FileCategory | 'all';
  dateRange?: 'all' | 'today' | '7d' | '30d';
  sortBy?: 'name' | 'size' | 'date';
  sortOrder?: 'asc' | 'desc';
}

export const fileApi = {
  async list(params: ListFilesParams = {}): Promise<{
    files: FileItem[];
    folders: FolderItem[];
    breadcrumbs: BreadcrumbItem[];
  }> {
    const query: Record<string, string> = {};
    if (params.view) query.view = params.view;
    if (params.folder !== undefined) query.folder = params.folder === null ? 'root' : params.folder;
    if (params.search) query.search = params.search;
    if (params.category && params.category !== 'all') query.category = params.category;
    if (params.dateRange && params.dateRange !== 'all') query.dateRange = params.dateRange;
    if (params.sortBy) query.sortBy = params.sortBy;
    if (params.sortOrder) query.sortOrder = params.sortOrder;

    const res = await apiClient.get<
      ApiSuccessResponse<{
        files: FileItem[];
        folders: FolderItem[];
        breadcrumbs: BreadcrumbItem[];
      }>
    >('/files', { params: query });
    return res.data.data;
  },

  /**
   * Executes the 3-step Amazon S3 pre-signed URL upload workflow:
   * 1. Request pre-signed PUT URL from Express API
   * 2. Stream raw binary file directly to the signed storage URL with progress callback
   * 3. Notify backend to verify stored object (HeadObject) and save file metadata
   */
  async uploadWithPresignedUrl(
    file: File,
    folder: string | null,
    onStage?: (stage: 'signing' | 'uploading' | 'verifying', progressPercent: number) => void
  ): Promise<FileItem> {
    onStage?.('signing', 5);
    const mimeType = file.type || 'application/octet-stream';
    const urlRes = await apiClient.post<
      ApiSuccessResponse<{
        uploadId: string;
        objectKey: string;
        uploadUrl: string;
        method: 'PUT';
        expiresIn: number;
        headers: Record<string, string>;
      }>
    >('/files/upload-url', {
      fileName: file.name,
      mimeType,
      fileSize: file.size,
      folder,
    });

    const { uploadId, uploadUrl } = urlRes.data.data;

    onStage?.('uploading', 12);
    await axios.put(uploadUrl, file, {
      headers: {
        'Content-Type': mimeType,
      },
      onUploadProgress: (evt) => {
        if (evt.total && evt.total > 0) {
          const pct = Math.min(92, Math.max(12, Math.round(12 + (evt.loaded / evt.total) * 80)));
          onStage?.('uploading', pct);
        }
      },
    });

    onStage?.('verifying', 96);
    const completeRes = await apiClient.post<ApiSuccessResponse<{ file: FileItem }>>(
      '/files/complete-upload',
      { uploadId }
    );
    onStage?.('verifying', 100);
    return completeRes.data.data.file;
  },

  async getDownloadUrl(
    fileId: string,
    mode: 'attachment' | 'inline' = 'attachment'
  ): Promise<{ downloadUrl: string; expiresIn: number; fileName: string; mimeType: string; fileSize: number }> {
    const res = await apiClient.get<
      ApiSuccessResponse<{
        downloadUrl: string;
        expiresIn: number;
        fileName: string;
        mimeType: string;
        fileSize: number;
      }>
    >(`/files/${encodeURIComponent(fileId)}/download-url`, { params: { mode } });
    return res.data.data;
  },

  async rename(fileId: string, name: string): Promise<FileItem> {
    const res = await apiClient.patch<ApiSuccessResponse<{ file: FileItem }>>(
      `/files/${encodeURIComponent(fileId)}/rename`,
      { name }
    );
    return res.data.data.file;
  },

  async move(fileId: string, folder: string | null): Promise<FileItem> {
    const res = await apiClient.patch<ApiSuccessResponse<{ file: FileItem }>>(
      `/files/${encodeURIComponent(fileId)}/move`,
      { folder }
    );
    return res.data.data.file;
  },

  async toggleStar(fileId: string, isStarred?: boolean): Promise<FileItem> {
    const res = await apiClient.patch<ApiSuccessResponse<{ file: FileItem }>>(
      `/files/${encodeURIComponent(fileId)}/star`,
      isStarred === undefined ? {} : { isStarred }
    );
    return res.data.data.file;
  },

  async softDelete(fileId: string): Promise<FileItem> {
    const res = await apiClient.delete<ApiSuccessResponse<{ file: FileItem }>>(
      `/files/${encodeURIComponent(fileId)}`
    );
    return res.data.data.file;
  },

  async restore(fileId: string): Promise<FileItem> {
    const res = await apiClient.patch<ApiSuccessResponse<{ file: FileItem }>>(
      `/files/${encodeURIComponent(fileId)}/restore`
    );
    return res.data.data.file;
  },

  async permanentDelete(fileId: string): Promise<{ deletedId: string; reclaimedBytes: number }> {
    const res = await apiClient.delete<
      ApiSuccessResponse<{ deletedId: string; reclaimedBytes: number }>
    >(`/files/${encodeURIComponent(fileId)}/permanent`);
    return res.data.data;
  },

  async emptyTrash(): Promise<{ deletedCount: number; reclaimedBytes: number }> {
    const res = await apiClient.delete<
      ApiSuccessResponse<{ deletedCount: number; reclaimedBytes: number }>
    >('/files/trash/empty');
    return res.data.data;
  },
};

export const folderApi = {
  async listAll(): Promise<FolderItem[]> {
    const res = await apiClient.get<ApiSuccessResponse<{ folders: FolderItem[] }>>('/folders');
    return res.data.data.folders;
  },

  async create(name: string, parentId: string | null = null): Promise<FolderItem> {
    const res = await apiClient.post<ApiSuccessResponse<{ folder: FolderItem }>>('/folders', {
      name,
      parentId,
    });
    return res.data.data.folder;
  },

  async rename(folderId: string, name: string): Promise<FolderItem> {
    const res = await apiClient.patch<ApiSuccessResponse<{ folder: FolderItem }>>(
      `/folders/${encodeURIComponent(folderId)}`,
      { name }
    );
    return res.data.data.folder;
  },

  async remove(folderId: string): Promise<{ movedFilesToTrash: number }> {
    const res = await apiClient.delete<ApiSuccessResponse<{ movedFilesToTrash: number }>>(
      `/folders/${encodeURIComponent(folderId)}`
    );
    return res.data.data;
  },
};

export const shareApi = {
  async create(payload: {
    fileId: string;
    expiresInHours: number;
    maxDownloads?: number | null;
  }): Promise<{ share: ShareItem; shareToken: string; sharePath: string }> {
    const res = await apiClient.post<
      ApiSuccessResponse<{ share: ShareItem; shareToken: string; sharePath: string }>
    >('/shares', payload);
    return res.data.data;
  },

  async list(fileId?: string): Promise<ShareItem[]> {
    const res = await apiClient.get<ApiSuccessResponse<{ shares: ShareItem[] }>>('/shares', {
      params: fileId ? { fileId } : undefined,
    });
    return res.data.data.shares;
  },

  async revoke(shareId: string): Promise<void> {
    await apiClient.delete(`/shares/${encodeURIComponent(shareId)}`);
  },

  async inspectPublic(token: string): Promise<PublicShareInfo> {
    const res = await axios.get<ApiSuccessResponse<PublicShareInfo>>(
      `/api/shares/${encodeURIComponent(token)}`
    );
    return res.data.data;
  },

  async getPublicDownloadUrl(
    token: string
  ): Promise<{ downloadUrl: string; expiresIn: number; fileName: string; downloadCount: number }> {
    const res = await axios.get<
      ApiSuccessResponse<{
        downloadUrl: string;
        expiresIn: number;
        fileName: string;
        downloadCount: number;
      }>
    >(`/api/shares/${encodeURIComponent(token)}/download-url`);
    return res.data.data;
  },
};

export const dashboardApi = {
  async getStats(): Promise<DashboardStats> {
    const res = await apiClient.get<ApiSuccessResponse<{ stats: DashboardStats }>>(
      '/dashboard/stats'
    );
    return res.data.data.stats;
  },

  async getRecentFiles(limit = 8): Promise<FileItem[]> {
    const res = await apiClient.get<ApiSuccessResponse<{ files: FileItem[] }>>(
      '/dashboard/recent-files',
      { params: { limit } }
    );
    return res.data.data.files;
  },
};
