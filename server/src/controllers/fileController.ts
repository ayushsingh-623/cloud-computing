import type { NextFunction, Request, Response } from 'express';
import { fileService } from '../services/fileService.ts';
import { s3Service } from '../services/s3Service.ts';
import { AppError, sendSuccess } from '../utils/errors.ts';
import { formatContentDisposition } from '../utils/sanitize.ts';
import {
  completeUploadSchema,
  createFolderSchema,
  listFilesQuerySchema,
  moveFileSchema,
  renameSchema,
  starSchema,
  uploadUrlSchema,
} from '../validators/schemas.ts';

export const fileController = {
  list(req: Request, res: Response, next: NextFunction) {
    try {
      const q = listFilesQuerySchema.parse(req.query);
      const result = fileService.listFiles(req.user!.id, {
        view: q.view,
        folder: q.folder === undefined ? undefined : q.folder === '' || q.folder === 'root' ? null : q.folder,
        search: q.search,
        category: q.category,
        dateRange: q.dateRange,
        sortBy: q.sortBy,
        sortOrder: q.sortOrder,
      });
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },

  requestUploadUrl(req: Request, res: Response, next: NextFunction) {
    try {
      const input = uploadUrlSchema.parse(req.body);
      const payload = fileService.requestUploadUrl(req.user!.id, {
        fileName: input.fileName,
        mimeType: input.mimeType,
        fileSize: input.fileSize,
        folder: input.folder ?? null,
      });
      sendSuccess(res, payload, 'Pre-signed upload URL generated.', 201);
    } catch (err) {
      next(err);
    }
  },

  completeUpload(req: Request, res: Response, next: NextFunction) {
    try {
      const input = completeUploadSchema.parse(req.body);
      const file = fileService.completeUpload(req.user!.id, input.uploadId);
      sendSuccess(res, { file }, 'Upload verified and saved.', 201);
    } catch (err) {
      next(err);
    }
  },

  getById(req: Request, res: Response, next: NextFunction) {
    try {
      const file = fileService.getFileById(req.user!.id, String(req.params.id));
      sendSuccess(res, { file });
    } catch (err) {
      next(err);
    }
  },

  getDownloadUrl(req: Request, res: Response, next: NextFunction) {
    try {
      const disposition = req.query.mode === 'inline' ? 'inline' : 'attachment';
      const result = fileService.getDownloadUrl(req.user!.id, String(req.params.id), disposition);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },

  rename(req: Request, res: Response, next: NextFunction) {
    try {
      const input = renameSchema.parse(req.body);
      const file = fileService.renameFile(req.user!.id, String(req.params.id), input.name);
      sendSuccess(res, { file }, 'File renamed.');
    } catch (err) {
      next(err);
    }
  },

  move(req: Request, res: Response, next: NextFunction) {
    try {
      const input = moveFileSchema.parse(req.body);
      const file = fileService.moveFile(req.user!.id, String(req.params.id), input.folder);
      sendSuccess(res, { file }, 'File moved.');
    } catch (err) {
      next(err);
    }
  },

  star(req: Request, res: Response, next: NextFunction) {
    try {
      const input = starSchema.parse(req.body || {});
      const file = fileService.toggleStar(req.user!.id, String(req.params.id), input.isStarred);
      sendSuccess(res, { file }, file.isStarred ? 'Added to starred.' : 'Removed from starred.');
    } catch (err) {
      next(err);
    }
  },

  softDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const file = fileService.softDeleteFile(req.user!.id, String(req.params.id));
      sendSuccess(res, { file }, 'Moved to trash.');
    } catch (err) {
      next(err);
    }
  },

  restore(req: Request, res: Response, next: NextFunction) {
    try {
      const file = fileService.restoreFile(req.user!.id, String(req.params.id));
      sendSuccess(res, { file }, 'File restored.');
    } catch (err) {
      next(err);
    }
  },

  permanentDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const result = fileService.permanentDeleteFile(req.user!.id, String(req.params.id));
      sendSuccess(res, result, 'File permanently deleted.');
    } catch (err) {
      next(err);
    }
  },

  emptyTrash(req: Request, res: Response, next: NextFunction) {
    try {
      const result = fileService.emptyTrash(req.user!.id);
      sendSuccess(res, result, 'Trash emptied.');
    } catch (err) {
      next(err);
    }
  },

  // Folders
  listFolders(req: Request, res: Response, next: NextFunction) {
    try {
      const folders = fileService.listAllFolders(req.user!.id);
      sendSuccess(res, { folders });
    } catch (err) {
      next(err);
    }
  },

  createFolder(req: Request, res: Response, next: NextFunction) {
    try {
      const input = createFolderSchema.parse(req.body);
      const folder = fileService.createFolder(req.user!.id, input.name, input.parentId ?? null);
      sendSuccess(res, { folder }, 'Folder created.', 201);
    } catch (err) {
      next(err);
    }
  },

  renameFolder(req: Request, res: Response, next: NextFunction) {
    try {
      const input = renameSchema.parse(req.body);
      const folder = fileService.renameFolder(req.user!.id, String(req.params.id), input.name);
      sendSuccess(res, { folder }, 'Folder renamed.');
    } catch (err) {
      next(err);
    }
  },

  deleteFolder(req: Request, res: Response, next: NextFunction) {
    try {
      const result = fileService.deleteFolder(req.user!.id, String(req.params.id));
      sendSuccess(res, result, 'Folder removed.');
    } catch (err) {
      next(err);
    }
  },

  // Signed object storage handlers (local S3-equivalent pre-signed target)
  handleSignedUpload(req: Request, res: Response, next: NextFunction) {
    try {
      const token = String(req.params.token || '');
      if (!Buffer.isBuffer(req.body)) {
        throw new AppError(400, 'Expected raw binary payload.', 'INVALID_PAYLOAD');
      }
      const result = fileService.receivePresignedUpload(token, req.body);
      res.setHeader('ETag', `"${result.etag}"`);
      sendSuccess(res, result, 'Object stored.');
    } catch (err) {
      next(err);
    }
  },

  handleSignedDownload(req: Request, res: Response, next: NextFunction) {
    try {
      const token = String(req.params.token || '');
      const payload = s3Service.verifyDownloadToken(token);
      const { stream, size } = s3Service.getObjectStream(payload.objectKey);

      res.setHeader('Content-Type', payload.mimeType);
      res.setHeader('Content-Length', String(size));
      res.setHeader(
        'Content-Disposition',
        formatContentDisposition(payload.disposition, payload.fileName)
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=180');
      if (payload.disposition === 'inline' && payload.mimeType === 'application/pdf') {
        res.setHeader('Content-Security-Policy', "default-src 'none'; plugin-types application/pdf; style-src 'unsafe-inline'");
      } else {
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      }

      stream.on('error', (streamErr) => next(streamErr));
      stream.pipe(res);
    } catch (err) {
      next(err);
    }
  },
};
