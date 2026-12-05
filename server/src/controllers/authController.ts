import type { NextFunction, Request, Response } from 'express';
import { db } from '../config/database.ts';
import { clearSessionCookie, setSessionCookie } from '../middleware/authMiddleware.ts';
import { authService } from '../services/authService.ts';
import { sendSuccess } from '../utils/errors.ts';
import { loginSchema, registerSchema, updateProfileSchema } from '../validators/schemas.ts';

export const authController = {
  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const input = registerSchema.parse(req.body);
      const { user, token } = await authService.register(input);
      setSessionCookie(res, token);
      sendSuccess(res, { user, token }, 'Account created successfully.', 201);
    } catch (err) {
      next(err);
    }
  },

  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const input = loginSchema.parse(req.body);
      const { user, token } = await authService.login(input);
      setSessionCookie(res, token);
      sendSuccess(res, { user, token }, 'Signed in successfully.');
    } catch (err) {
      next(err);
    }
  },

  async demo(_req: Request, res: Response, next: NextFunction) {
    try {
      const { user, token } = await authService.createDemoSession();
      setSessionCookie(res, token);
      sendSuccess(res, { user, token }, 'Demo workspace initialized.', 201);
    } catch (err) {
      next(err);
    }
  },

  logout(_req: Request, res: Response) {
    clearSessionCookie(res);
    sendSuccess(res, { loggedOut: true }, 'Signed out successfully.');
  },

  profile(req: Request, res: Response, next: NextFunction) {
    try {
      const user = authService.getProfile(req.user!.id);
      sendSuccess(res, { user, infrastructure: db.getDriverInfo() });
    } catch (err) {
      next(err);
    }
  },

  async updateProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const input = updateProfileSchema.parse(req.body);
      const user = await authService.updateProfile(req.user!.id, input);
      sendSuccess(res, { user }, 'Profile updated.');
    } catch (err) {
      next(err);
    }
  },
};
