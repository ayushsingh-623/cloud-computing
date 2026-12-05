import { Router } from 'express';
import { shareController } from '../controllers/shareController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';
import { createRateLimiter } from '../middleware/rateLimitMiddleware.ts';

const publicShareLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 120,
});

export const shareRoutes = Router();

shareRoutes.post('/', requireAuth, shareController.create);
shareRoutes.get('/', requireAuth, shareController.list);
shareRoutes.delete('/:id', requireAuth, shareController.revoke);

// Public expiring token routes
shareRoutes.get('/:token', publicShareLimiter, shareController.inspectPublic);
shareRoutes.get('/:token/download-url', publicShareLimiter, shareController.downloadPublic);
