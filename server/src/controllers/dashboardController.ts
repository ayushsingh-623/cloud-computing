import type { NextFunction, Request, Response } from 'express';
import { dashboardService } from '../services/dashboardService.ts';
import { sendSuccess } from '../utils/errors.ts';

export const dashboardController = {
  stats(req: Request, res: Response, next: NextFunction) {
    try {
      const stats = dashboardService.getStats(req.user!.id);
      sendSuccess(res, { stats });
    } catch (err) {
      next(err);
    }
  },

  recentFiles(req: Request, res: Response, next: NextFunction) {
    try {
      const rawLimit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 8;
      const files = dashboardService.getRecentFiles(
        req.user!.id,
        Number.isFinite(rawLimit) ? rawLimit : 8
      );
      sendSuccess(res, { files });
    } catch (err) {
      next(err);
    }
  },
};
