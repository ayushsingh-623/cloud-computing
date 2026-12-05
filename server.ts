import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createApiApp } from './server/src/app.ts';
import { env } from './server/src/config/environment.ts';
import { logger } from './server/src/utils/logger.ts';

async function startServer() {
  const app = createApiApp();
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!env.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(env.port, '0.0.0.0', () => {
    logger.info('CloudVault server listening', {
      port: env.port,
      mode: env.nodeEnv,
    });
  });
}

startServer().catch((err) => {
  logger.error('Failed to start CloudVault server', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
