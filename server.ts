import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApiRequest } from './src/server/dbHandler';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const portArgIdx = process.argv.indexOf('--port');
const cliPort = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) : NaN;
const PORT = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : 3000;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Redirect legacy database.html route to members.html
  app.get('/database.html', (_req, res) => {
    res.redirect(301, '/members.html');
  });

  // Mount API routes identically to Netlify Functions (/api/*)
  app.all('/api/*', async (req, res) => {
    const normalizedHeaders: Record<string, string | undefined> = {};
    for (const [key, val] of Object.entries(req.headers)) {
      normalizedHeaders[key] = Array.isArray(val) ? val.join('; ') : val;
    }

    const result = await handleApiRequest({
      method: req.method,
      path: req.originalUrl,
      headers: normalizedHeaders,
      body: req.body,
    });

    for (const [k, v] of Object.entries(result.headers)) {
      res.setHeader(k, v);
    }
    res.status(result.status).json(result.body);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DCF Management System listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
