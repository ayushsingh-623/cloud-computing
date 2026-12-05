import { Router } from 'express';
import { authController } from '../controllers/authController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';
import { createRateLimiter } from '../middleware/rateLimitMiddleware.ts';

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 60,
  message: 'Too many authentication attempts. Please wait a few minutes.',
});

export const authRoutes = Router();

authRoutes.post('/register', authLimiter, authController.register);
authRoutes.post('/login', authLimiter, authController.login);
authRoutes.post('/demo', authLimiter, authController.demo);
authRoutes.post('/logout', authController.logout);
authRoutes.get('/profile', requireAuth, authController.profile);
authRoutes.patch('/profile', requireAuth, authController.updateProfile);
