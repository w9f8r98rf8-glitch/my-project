import express from 'express';
import { createItemsRouter } from './routes/items.js';
import { createItemsStore } from './store/itemsStore.js';

/**
 * Create and configure the Express application instance.
 */
export function createApp() {
  const app = express();
  const itemsStore = createItemsStore();

  app.use(express.json());

  app.get('/', (_req, res) => {
    res.json({
      name: 'my-project REST API',
      status: 'running',
      endpoints: {
        health: '/health',
        items: '/api/items',
      },
    });
  });

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/items', createItemsRouter(itemsStore));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found.' });
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'Malformed JSON request body.' });
    }

    const status = err.statusCode || err.status || 500;
    const message = status >= 500 ? 'Internal server error.' : err.message;
    return res.status(status).json({ error: message });
  });

  return app;
}
