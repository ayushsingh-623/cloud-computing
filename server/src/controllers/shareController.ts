import type { NextFunction, Request, Response } from 'express';
import { shareService } from '../services/shareService.ts';
import { sendSuccess } from '../utils/errors.ts';
import { createShareSchema } from '../validators/schemas.ts';

export const shareController = {
  create(req: Request, res: Response, next: NextFunction) {
    try {
      const input = createShareSchema.parse(req.body);
      const result = shareService.createShare(req.user!.id, {
        fileId: input.fileId,
        expiresInHours: input.expiresInHours,
        maxDownloads: input.maxDownloads ?? null,
      });
      sendSuccess(res, result, 'Share link created.', 201);
    } catch (err) {
      next(err);
    }
  },

  list(req: Request, res: Response, next: NextFunction) {
    try {
      const fileId = typeof req.query.fileId === 'string' && req.query.fileId ? req.query.fileId : undefined;
      const shares = shareService.listUserShares(req.user!.id, fileId);
      sendSuccess(res, { shares });
    } catch (err) {
      next(err);
    }
  },

  revoke(req: Request, res: Response, next: NextFunction) {
    try {
      const result = shareService.revokeShare(req.user!.id, String(req.params.id));
      sendSuccess(res, result, 'Share link revoked.');
    } catch (err) {
      next(err);
    }
  },

  inspectPublic(req: Request, res: Response, next: NextFunction) {
    try {
      const data = shareService.inspectPublicShare(String(req.params.token));
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },

  downloadPublic(req: Request, res: Response, next: NextFunction) {
    try {
      const data = shareService.getPublicShareDownloadUrl(String(req.params.token));
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
};
