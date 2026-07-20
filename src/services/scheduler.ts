import {
  getStaleFeeds,
  deleteReadArticlesOlderThan,
  READ_ARTICLE_RETENTION_DAYS,
} from '@/db/queries';
import type { Env } from '@/types';

const REFRESH_TIMEOUT_MS = 30_000; // 30s per feed
/** Max rows to prune on the daily retention cron. */
const PRUNE_MAX_PER_DAY = 50_000;
/** Cron expression for daily retention (must match wrangler.toml). */
const DAILY_PRUNE_CRON = '0 3 * * *';

/**
 * Cron dispatcher.
 * - daily 03:00 UTC: prune read articles older than retention window
 * - every 10 minutes: refresh stale feeds via self-fetch subrequests
 */
export async function handleScheduled(env: Env, cron = ''): Promise<void> {
  if (cron === DAILY_PRUNE_CRON) {
    await runRetentionPrune(env);
    return;
  }

  await runFeedRefresh(env);
}

async function runRetentionPrune(env: Env): Promise<void> {
  console.log(
    `Daily retention prune started (read + older than ${READ_ARTICLE_RETENTION_DAYS} days)...`
  );

  try {
    const deleted = await deleteReadArticlesOlderThan(
      env.DB,
      READ_ARTICLE_RETENTION_DAYS,
      500,
      PRUNE_MAX_PER_DAY
    );
    console.log(`Daily retention prune completed: deleted ${deleted} articles`);
  } catch (error) {
    console.error('Daily retention prune failed:', error);
    throw error;
  }
}

/**
 * Lightweight feed refresh — does NOT parse XML itself.
 * Dispatches feed refresh via fetch() subrequests to the Worker's own public URL.
 * Each subrequest creates an independent Worker invocation with its own CPU budget.
 */
async function runFeedRefresh(env: Env): Promise<void> {
  console.log('Feed refresh cron started...');

  const workerUrl = env.WORKER_URL;
  if (!workerUrl) {
    console.error('WORKER_URL not configured — cannot dispatch refresh subrequests');
    return;
  }

  try {
    const feeds = await getStaleFeeds(env.DB, 10);
    console.log(`Found ${feeds.length} stale feeds to refresh`);

    if (feeds.length === 0) {
      console.log('Feed refresh cron completed: No feeds need refreshing');
      return;
    }

    // Build auth header to bypass auth middleware
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (env.AUTH_PASSWORD) {
      headers['X-Cron-Secret'] = env.AUTH_PASSWORD;
    }

    // Dispatch all refresh requests concurrently via fetch() subrequests.
    // Each fetch() creates a NEW Worker invocation with independent CPU budget.
    const results = await Promise.allSettled(
      feeds.map(async (feed) => {
        const url = `${workerUrl}/api/feeds/${feed.id}/refresh`;
        console.log(`Dispatching subrequest: POST ${url}`);

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS);

        try {
          const response = await fetch(url, {
            method: 'POST',
            headers,
            signal: controller.signal,
          });

          if (response.ok) {
            const data = (await response.json()) as { new_articles: number };
            return { feedId: feed.id, newArticles: data.new_articles || 0 };
          } else {
            const errorText = await response.text();
            console.error(`Refresh feed ${feed.id} returned ${response.status}: ${errorText}`);
            return { feedId: feed.id, newArticles: 0, error: response.status };
          }
        } finally {
          clearTimeout(timeoutId);
        }
      })
    );

    // Summarize results
    let successful = 0;
    let totalNewArticles = 0;
    for (const result of results) {
      if (result.status === 'fulfilled' && !result.value.error) {
        successful++;
        totalNewArticles += result.value.newArticles;
      } else if (result.status === 'rejected') {
        console.error('Feed refresh rejected:', result.reason);
      }
    }

    console.log(
      `Feed refresh cron completed: ${successful}/${feeds.length} feeds refreshed, ${totalNewArticles} new articles`
    );
  } catch (error) {
    console.error('Feed refresh cron failed:', error);
    throw error;
  }
}
