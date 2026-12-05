import { Router } from 'express';
import { dashboardController } from '../controllers/dashboardController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';

export const dashboardRoutes = Router();
dashboardRoutes.use(requireAuth);

dashboardRoutes.get('/stats', dashboardController.stats);
dashboardRoutes.get('/recent-files', dashboardController.recentFiles);
