import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { feeds } from '@/routes/feeds';
import { articles } from '@/routes/articles';
import { translate } from '@/routes/translate';
import { proxy } from '@/routes/proxy';
import { auth } from '@/routes/auth';
import { authMiddleware } from '@/services/auth';
import { handleScheduled } from '@/services/scheduler';
import type { Env } from '@/types';

const app = new Hono<{ Bindings: Env }>();

// Middleware
app.use('*', logger());
app.use(
  '/api/*',
  cors({
    origin: ['https://folo-next.pages.dev', 'http://localhost:5173'],
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  })
);

// Auth middleware - must be after CORS
app.use('/api/*', async (c, next) => {
  const middleware = authMiddleware(c.env.AUTH_PASSWORD || '');
  return middleware(c, next);
});

// Health check
app.get('/', (c) => {
  return c.json({
    name: 'Folo-Next API',
    version: '1.0.0',
    status: 'healthy',
  });
});

// API Routes
app.route('/api/auth', auth);
app.route('/api/feeds', feeds);
app.route('/api/articles', articles);
app.route('/api/translate', translate);
app.route('/api/proxy', proxy);

// 404 handler
app.notFound((c) => {
  return c.json({ error: 'Not Found' }, 404);
});

// Error handler
app.onError((err, c) => {
  console.error('Unhandled error:', err);
  return c.json({ error: 'Internal Server Error' }, 500);
});

// Export for Cloudflare Workers
export default {
  fetch: app.fetch,
  
  // Cron trigger handler
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(handleScheduled(env));
  },
};
