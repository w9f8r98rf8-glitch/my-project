import { randomBytes } from 'node:crypto';
import express from 'express';
import { createRequireAuth } from './middleware/requireAuth.js';
import { createAuthRouter } from './routes/auth.js';
import { createItemsRouter } from './routes/items.js';
import { createItemsStore } from './store/itemsStore.js';
import { createUsersStore } from './store/usersStore.js';

/**
 * Create and configure the Express application instance.
 * @param {{ jwtSecret?: string, tokenTtlSeconds?: number }} [config]
 */
export function createApp({
  jwtSecret = process.env.JWT_SECRET || randomBytes(32).toString('hex'),
  tokenTtlSeconds = Number(process.env.TOKEN_TTL_SECONDS) || 3600,
} = {}) {
  const app = express();
  const itemsStore = createItemsStore();
  const usersStore = createUsersStore();
  const requireAuth = createRequireAuth({ usersStore, jwtSecret });

  app.use(express.json());

  app.get('/', (_req, res) => {
    res.json({
      name: 'my-project REST API',
      status: 'running',
      endpoints: {
        health: '/health',
        auth: '/api/auth',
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

  app.use(
    '/api/auth',
    createAuthRouter({
      usersStore,
      jwtSecret,
      tokenTtlSeconds,
      requireAuth,
    }),
  );

  app.use('/api/items', requireAuth, createItemsRouter(itemsStore));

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
