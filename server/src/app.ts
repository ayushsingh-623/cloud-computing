import cookieParser from 'cookie-parser';
import express from 'express';
import { db } from './config/database.ts';
import { env } from './config/environment.ts';
import { fileController } from './controllers/fileController.ts';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.ts';
import { authRoutes } from './routes/authRoutes.ts';
import { dashboardRoutes } from './routes/dashboardRoutes.ts';
import { fileRoutes, folderRoutes } from './routes/fileRoutes.ts';
import { shareRoutes } from './routes/shareRoutes.ts';
import { sendSuccess } from './utils/errors.ts';
import { logger } from './utils/logger.ts';

export function createApiApp() {
  db.init();
  const app = express();

  // Trust proxy headers behind ALB / Cloud Run reverse proxies
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Security headers compatible with iframe embedding
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Strict origin-checked CORS (no wildcard on credentialed endpoints)
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
    if (origin) {
      let allowed = false;
      if (env.clientOrigin && origin === env.clientOrigin) allowed = true;
      if (env.appUrl && origin === env.appUrl) allowed = true;
      if (host) {
        try {
          if (new URL(origin).host === host.split(',')[0].trim()) allowed = true;
        } catch {
          allowed = false;
        }
      }
      if (allowed) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Requested-With'
        );
        res.setHeader('Vary', 'Origin');
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Request audit logging (no sensitive headers, query tokens, or bodies logged)
  app.use('/api', (req, res, next) => {
    const started = Date.now();
    res.on('finish', () => {
      if (req.path === '/health') return;
      const safePath = req.path.startsWith('/storage/') ? '/storage/[SIGNED]' : req.path;
      logger.info('HTTP request', {
        method: req.method,
        path: safePath,
        status: res.statusCode,
        durationMs: Date.now() - started,
      });
    });
    next();
  });

  app.use(cookieParser());

  // Pre-signed direct binary upload/download routes (must precede JSON parser)
  app.put(
    '/api/storage/upload/:token',
    express.raw({ type: '*/*', limit: env.maxFileSizeBytes + 1024 * 16 }),
    fileController.handleSignedUpload
  );
  app.get('/api/storage/download/:token', fileController.handleSignedDownload);

  app.use('/api', express.json({ limit: '1mb' }));

  // Health check for ALB / ECS Fargate target groups
  app.get('/api/health', (_req, res) => {
    sendSuccess(res, {
      status: 'healthy',
      service: 'cloudvault-api',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      infrastructure: db.getDriverInfo(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/files', fileRoutes);
  app.use('/api/folders', folderRoutes);
  app.use('/api/shares', shareRoutes);
  app.use('/api/dashboard', dashboardRoutes);

  // Scoped 404 for unknown API paths so SPA router handles frontend paths
  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
