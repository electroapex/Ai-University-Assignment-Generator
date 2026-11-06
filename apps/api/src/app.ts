import express from 'express';
import cors from 'cors';
import { config } from '@docgen/config';
import { createImportRouter } from './routes/import.routes.js';
import { createScanRouter } from './routes/scan.routes.js';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { initializeStorage } from './services/storage.service.js';

export function createApp() {
  initializeStorage(config.storage.path);

  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/api', createImportRouter());
  app.use('/api', createScanRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
