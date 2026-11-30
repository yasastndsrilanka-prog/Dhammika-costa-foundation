import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { handleApiRequest } from './src/server/dbHandler';
import { getMockDb } from './src/server/mockDb';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const portArgIdx = process.argv.indexOf('--port');
const cliPort = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) : NaN;
const PORT = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : 3000;

const CLEAN_PAGES = new Set([
  'dashboard',
  'branches',
  'groups',
  'income',
  'memberreg',
  'members',
  'payment',
  'reports',
  'transaction',
  'usercontrol',
]);

function buildRedirectTarget(basePath: string, originalUrl: string): string {
  const qIdx = originalUrl.indexOf('?');
  return qIdx !== -1 ? `${basePath}${originalUrl.slice(qIdx)}` : basePath;
}

const rawTursoUrl = process.env.TURSO_DATABASE_URL?.trim() || '';
const rawTursoToken = process.env.TURSO_AUTH_TOKEN?.trim() || '';
const isValidTursoUrl = /^(libsql|https?|wss?):\/\/[^\s]+$/i.test(rawTursoUrl);
const hasTursoConfig =
  isValidTursoUrl &&
  rawTursoToken.length > 0 &&
  !rawTursoToken.startsWith('#');

if (!hasTursoConfig) {
  console.warn(
    '[AI Studio] Valid TURSO_DATABASE_URL / TURSO_AUTH_TOKEN not set — using in-memory mock database'
  );
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  const isViteModuleRequest = (req: express.Request): boolean =>
    'html-proxy' in req.query || 'import' in req.query || 'direct' in req.query;

  // Clean URL redirects (strip .html and redirect legacy /database route)
  app.get('/index.html', (req, res, next) => {
    if (isViteModuleRequest(req)) {
      next();
      return;
    }
    res.redirect(301, buildRedirectTarget('/', req.originalUrl));
  });
  app.get(['/database', '/database.html'], (req, res, next) => {
    if (isViteModuleRequest(req)) {
      next();
      return;
    }
    res.redirect(301, buildRedirectTarget('/members', req.originalUrl));
  });
  app.get('/:page.html', (req, res, next) => {
    if (isViteModuleRequest(req)) {
      next();
      return;
    }
    const page = String(req.params.page || '').toLowerCase();
    if (CLEAN_PAGES.has(page)) {
      res.redirect(301, buildRedirectTarget(`/${page}`, req.originalUrl));
      return;
    }
    next();
  });

  // Mount API routes identically to Netlify Functions (/api/*)
  app.all('/api/*', async (req, res) => {
    const normalizedHeaders: Record<string, string | undefined> = {};
    for (const [key, val] of Object.entries(req.headers)) {
      normalizedHeaders[key] = Array.isArray(val) ? val.join('; ') : val;
    }

    const result = await handleApiRequest(
      {
        method: req.method,
        path: req.originalUrl,
        headers: normalizedHeaders,
        body: req.body,
      },
      hasTursoConfig ? {} : { getDbClient: () => getMockDb() }
    );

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

    app.get('/:page', async (req, res, next) => {
      const page = String(req.params.page || '').toLowerCase();
      if (!CLEAN_PAGES.has(page)) {
        next();
        return;
      }
      try {
        const htmlPath = path.resolve(__dirname, `${page}.html`);
        const rawHtml = fs.readFileSync(htmlPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(`/${page}.html`, rawHtml);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.get('/:page', (req, res, next) => {
      const page = String(req.params.page || '').toLowerCase();
      if (!CLEAN_PAGES.has(page)) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, `${page}.html`));
    });
    app.use(express.static(distDir));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DCF Management System listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
