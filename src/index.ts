import app from '@/app';
import { handleScheduled } from '@/services/scheduler';
import type { Env } from '@/types';

// Export for Cloudflare Workers
export default {
  fetch: app.fetch,

  // Cron trigger handler
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(handleScheduled(env, event.cron));
  },
};
