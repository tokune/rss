import { getAllFeeds, updateFeedLastFetched, createArticle } from '@/db/queries';
import { fetchRssFeed, parseRssFeed } from '@/services/rss';
import type { Env } from '@/types';

export async function handleScheduled(env: Env): Promise<void> {
  console.log('Cron job started: Fetching RSS feeds...');

  try {
    const feeds = await getAllFeeds(env.DB);
    console.log(`Found ${feeds.length} feeds to refresh`);

    // Process feeds in parallel with concurrency limit
    const BATCH_SIZE = 5;
    const results: { feedId: number; success: boolean; newArticles: number }[] = [];

    for (let i = 0; i < feeds.length; i += BATCH_SIZE) {
      const batch = feeds.slice(i, i + BATCH_SIZE);

      const batchResults = await Promise.allSettled(
        batch.map(async (feed) => {
          try {
            const xml = await fetchRssFeed(feed.url);
            const parsed = parseRssFeed(xml);

            let newArticles = 0;
            for (const item of parsed.items) {
              const article = await createArticle(env.DB, {
                feed_id: feed.id,
                guid: item.guid,
                title: item.title,
                link: item.link,
                summary: item.summary,
                content_html: item.content,
                published_at: item.pubDate ? new Date(item.pubDate).toISOString() : undefined,
              });
              if (article) newArticles++;
            }

            await updateFeedLastFetched(env.DB, feed.id);

            return { feedId: feed.id, success: true, newArticles };
          } catch (error) {
            console.error(`Failed to fetch feed ${feed.id} (${feed.url}):`, error);
            return { feedId: feed.id, success: false, newArticles: 0 };
          }
        })
      );

      for (const result of batchResults) {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        }
      }
    }

    const successful = results.filter((r) => r.success).length;
    const totalNewArticles = results.reduce((sum, r) => sum + r.newArticles, 0);

    console.log(
      `Cron job completed: ${successful}/${feeds.length} feeds refreshed, ${totalNewArticles} new articles`
    );
  } catch (error) {
    console.error('Cron job failed:', error);
    throw error;
  }
}
