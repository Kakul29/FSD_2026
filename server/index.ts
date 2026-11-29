// Local / self-hosted server entry point: `npm run dev` (with Vite) or `npm start` (production build).
// On Vercel, server/vercelEntry.ts is used instead.
import 'dotenv/config'; // load .env before any module reads process.env
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDB } from './db';
import { createApp } from './app';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function startServer() {
  const app = createApp();
  const server = http.createServer(app);
  const PORT = parseInt(process.env.PORT || '3000', 10);
  const isProduction = process.env.NODE_ENV === 'production';

  // MongoDB, or the in-memory store if MONGODB_URI is missing / unreachable
  await connectDB();

  if (!isProduction) {
    // Development: serve the React app through Vite, with hot reload on save
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: rootDir,
      server: { middlewareMode: true, hmr: { server } },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Production: serve the built frontend from dist/
    const distPath = path.join(rootDir, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[LabelLens] Running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[LabelLens] Failed to start server:', err);
  process.exit(1);
});
