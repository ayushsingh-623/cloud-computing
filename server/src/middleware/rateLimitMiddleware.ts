import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/errors.ts';

interface Bucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: { windowMs: number; maxRequests: number; message?: string }) {
  const buckets = new Map<string, Bucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip =
      ((req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0] || '').trim() ||
      req.ip ||
      'unknown';
    const key = `${ip}:${req.baseUrl}`;
    const now = Date.now();

    let bucket = buckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.maxRequests - bucket.count)));

    if (buckets.size > 5000) {
      for (const [k, v] of buckets.entries()) {
        if (now > v.resetAt) buckets.delete(k);
      }
    }

    if (bucket.count > options.maxRequests) {
      next(
        new AppError(
          429,
          options.message || 'Too many requests. Please wait a moment before trying again.',
          'RATE_LIMITED'
        )
      );
      return;
    }

    next();
  };
}
