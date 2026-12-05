import type { NextFunction, Request, Response } from 'express';
import { db } from '../config/database.ts';
import { env } from '../config/environment.ts';
import { verifySessionToken } from '../services/authService.ts';
import { AppError } from '../utils/errors.ts';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        name: string;
        isDemo: boolean;
      };
      authSource?: 'cookie' | 'bearer';
    }
  }
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function isSameOriginRequest(req: Request): boolean {
  // Custom header set by Axios client prevents cross-site simple form/CSRF submissions
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return true;
  }

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host.split(',')[0].trim()) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  try {
    const authHeader = req.headers.authorization;
    let token: string | undefined;
    let source: 'cookie' | 'bearer' = 'cookie';

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
      source = 'bearer';
    } else if (req.cookies && typeof req.cookies[env.cookieName] === 'string') {
      token = req.cookies[env.cookieName];
      source = 'cookie';
    }

    if (!token) {
      throw new AppError(401, 'Authentication required.', 'UNAUTHORIZED');
    }

    // Verify CSRF header/origin on cookie-authenticated state-changing requests
    if (source === 'cookie' && MUTATING_METHODS.has(req.method.toUpperCase())) {
      if (!isSameOriginRequest(req)) {
        throw new AppError(403, 'Cross-site request validation failed.', 'CSRF_FAILED');
      }
    }

    const payload = verifySessionToken(token);
    const user = db.data.users.find((u) => u.id === payload.sub);
    if (!user) {
      throw new AppError(401, 'Account session is no longer valid.', 'UNAUTHORIZED');
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      isDemo: user.isDemo,
    };
    req.authSource = source;
    next();
  } catch (err) {
    next(err);
  }
}

export function setSessionCookie(res: Response, token: string): void {
  const maxAgeSeconds = 7 * 24 * 60 * 60;
  // Emit HttpOnly; Secure; SameSite=None; Partitioned for iframe compatibility over HTTPS
  res.setHeader(
    'Set-Cookie',
    `${env.cookieName}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${env.cookieName}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}
