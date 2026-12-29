import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GlobalWorldServer } from './server/worldServer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function start() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);
  const worldServer = new GlobalWorldServer(server);

  app.get('/api/health', (_req, res) => {
    res.json(worldServer.getPublicHealth());
  });

  app.get('/api/download-game', (_req, res) => {
    const zipPath = path.resolve(__dirname, 'downloads', 'ultra-survival.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'Archive not found' });
      return;
    }
    res.download(zipPath, 'ultra-survival.zip');
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[ULTRA SURVIVAL] Global server listening on http://localhost:${PORT}`);
  });

  const shutdown = () => {
    worldServer.dispose();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
