import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError, sendError } from '../utils/errors.ts';
import { logger } from '../utils/logger.ts';

export function notFoundHandler(req: Request, res: Response): void {
  sendError(res, 404, `Route ${req.method} ${req.originalUrl} not found.`, 'NOT_FOUND');
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    const issues = err.issues.map((i) => ({
      field: i.path.join('.'),
      message: i.message,
    }));
    sendError(res, 400, issues[0]?.message || 'Validation failed.', 'VALIDATION_ERROR', issues);
    return;
  }

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error('Application error', {
        method: req.method,
        path: req.path,
        statusCode: err.statusCode,
        code: err.code,
        message: err.message,
      });
    }
    sendError(res, err.statusCode, err.message, err.code, err.details);
    return;
  }

  const message = err instanceof Error ? err.message : 'Unexpected server error';
  logger.error('Unhandled server error', {
    method: req.method,
    path: req.path,
    error: message,
  });
  sendError(res, 500, 'An unexpected error occurred. Please try again.', 'INTERNAL_ERROR');
}
