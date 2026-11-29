import express from 'express';
import cors from 'cors';
import apiRouter from './routes/api';

// Express app with the API mounted; shared by the local server (server.ts)
// and the Vercel serverless function (server/vercelEntry.ts)
export function createApp() {
  const app = express();
  app.use(cors());
  // Larger limit so label photos (compressed client-side) can be sent when adding a product
  app.use(express.json({ limit: '10mb' }));
  app.use('/api', apiRouter);
  return app;
}
