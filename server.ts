import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import healthHandler from './api/health.js';
import generateStoryboardHandler from './api/storyboard/generate.js';
import regenerateBeatHandler from './api/storyboard/regenerate-beat.js';
import ttsBeatHandler from './api/tts/beat.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.all('/api/storyboard/generate', (req, res, next) => {
    generateStoryboardHandler(req, res).catch(next);
  });

  app.all('/api/storyboard/regenerate-beat', (req, res, next) => {
    regenerateBeatHandler(req, res).catch(next);
  });

  app.all('/api/tts/beat', (req, res, next) => {
    ttsBeatHandler(req, res).catch(next);
  });

  app.all('/api/health', (req, res, next) => {
    healthHandler(req, res).catch(next);
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (req.path.startsWith('/api/')) {
        const status =
          typeof (err as { status?: number })?.status === 'number'
            ? (err as { status: number }).status
            : 500;
        const message =
          err instanceof Error ? err.message : 'Internal server error.';
        res.status(status).json({ error: message });
        return;
      }
      next(err);
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TheExamPanic server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
