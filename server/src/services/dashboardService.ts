import { db } from '../config/database.ts';
import type { FileCategory } from '../config/environment.ts';
import { AppError } from '../utils/errors.ts';
import { fileService } from './fileService.ts';

const CATEGORIES: FileCategory[] = ['document', 'image', 'video', 'audio', 'other'];

export const dashboardService = {
  getStats(userId: string) {
    const user = db.data.users.find((u) => u.id === userId);
    if (!user) {
      throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
    }

    const allOwned = db.data.files.filter((f) => f.owner === userId);
    const activeFiles = allOwned.filter((f) => !f.isDeleted);
    const trashedFiles = allOwned.filter((f) => f.isDeleted);
    const starredFiles = activeFiles.filter((f) => f.isStarred);
    const foldersCount = db.data.folders.filter((f) => f.owner === userId).length;

    const now = Date.now();
    const activeShares = db.data.shares.filter((s) => {
      if (s.owner !== userId || s.isRevoked) return false;
      if (new Date(s.expiresAt).getTime() <= now) return false;
      if (s.maxDownloads !== null && s.downloadCount >= s.maxDownloads) return false;
      const file = activeFiles.find((f) => f.id === s.file);
      return Boolean(file);
    });

    const storageUsed = db.recalculateUserStorage(userId);
    const trashSize = trashedFiles.reduce((acc, f) => acc + f.fileSize, 0);
    const availableStorage = Math.max(0, user.storageLimit - storageUsed);
    const usagePercent =
      user.storageLimit > 0 ? Number(((storageUsed / user.storageLimit) * 100).toFixed(2)) : 0;

    const categoryBreakdown = CATEGORIES.map((category) => {
      const items = activeFiles.filter((f) => f.fileCategory === category);
      const totalSize = items.reduce((acc, f) => acc + f.fileSize, 0);
      return {
        category,
        count: items.length,
        totalSize,
        shareOfUsedPercent:
          storageUsed > 0 ? Number(((totalSize / storageUsed) * 100).toFixed(1)) : 0,
      };
    });

    return {
      totalFiles: activeFiles.length,
      totalFolders: foldersCount,
      starredCount: starredFiles.length,
      sharedCount: activeShares.length,
      trashCount: trashedFiles.length,
      trashSize,
      storageLimit: user.storageLimit,
      storageUsed,
      availableStorage,
      usagePercent,
      categoryBreakdown,
    };
  },

  getRecentFiles(userId: string, limit = 8) {
    const safeLimit = Math.max(1, Math.min(25, limit));
    const { files } = fileService.listFiles(userId, { view: 'recent' });
    return files.slice(0, safeLimit);
  },
};
