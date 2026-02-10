import { Hono } from 'hono';
import { z } from 'zod';
import {
  getAllFeeds,
  getFeedById,
  getFeedByUrl,
  createFeed,
  deleteFeed,
  updateFeedLastFetched,
  getUnreadCountsByFeed,
} from '@/db/queries';
import { fetchRssFeed, parseRssFeed } from '@/services/rss';
import { createArticle } from '@/db/queries';
import type { Env } from '@/types';

const feeds = new Hono<{ Bindings: Env }>();

// Validation schemas
const subscribeSchema = z.object({
  url: z.string().url(),
  category: z.string().optional(),
});

// GET /api/feeds - List all feeds
feeds.get('/', async (c) => {
  try {
    const allFeeds = await getAllFeeds(c.env.DB);
    return c.json({ feeds: allFeeds });
  } catch (error) {
    console.error('Failed to fetch feeds:', error);
    return c.json({ error: 'Failed to fetch feeds' }, 500);
  }
});

// GET /api/feeds/unread-counts - Get unread article counts per feed
feeds.get('/unread-counts', async (c) => {
  try {
    const counts = await getUnreadCountsByFeed(c.env.DB);
    return c.json({ counts });
  } catch (error) {
    console.error('Failed to fetch unread counts:', error);
    return c.json({ error: 'Failed to fetch unread counts' }, 500);
  }
});

// GET /api/feeds/:id - Get single feed
feeds.get('/:id', async (c) => {
  try {
    const id = Number(c.req.param('id'));
    if (isNaN(id)) {
      return c.json({ error: 'Invalid feed ID' }, 400);
    }

    const feed = await getFeedById(c.env.DB, id);
    if (!feed) {
      return c.json({ error: 'Feed not found' }, 404);
    }

    return c.json(feed);
  } catch (error) {
    console.error('Failed to fetch feed:', error);
    return c.json({ error: 'Failed to fetch feed' }, 500);
  }
});

// POST /api/feeds/subscribe - Subscribe to a new feed
feeds.post('/subscribe', async (c) => {
  try {
    const body = await c.req.json();
    const validated = subscribeSchema.safeParse(body);

    if (!validated.success) {
      return c.json({ error: 'Invalid request', details: validated.error.issues }, 400);
    }

    const { url, category } = validated.data;

    // Check if already subscribed
    const existing = await getFeedByUrl(c.env.DB, url);
    if (existing) {
      return c.json({ error: 'Already subscribed to this feed', feed: existing }, 409);
    }

    // Fetch and parse the feed to get title
    const xml = await fetchRssFeed(url);
    const parsed = parseRssFeed(xml);

    // Create the feed
    const feed = await createFeed(c.env.DB, {
      url,
      title: parsed.title,
      category,
    });

    // Import initial articles
    let importedCount = 0;
    for (const item of parsed.items.slice(0, 50)) {
      const article = await createArticle(c.env.DB, {
        feed_id: feed.id,
        guid: item.guid,
        title: item.title,
        link: item.link,
        summary: item.summary,
        content_html: item.content,
        published_at: item.pubDate ? new Date(item.pubDate).toISOString() : undefined,
      });
      if (article) importedCount++;
    }

    await updateFeedLastFetched(c.env.DB, feed.id);

    return c.json({
      message: 'Subscribed successfully',
      feed,
      imported_articles: importedCount,
    }, 201);
  } catch (error) {
    console.error('Failed to subscribe:', error);
    return c.json({ error: 'Failed to subscribe to feed' }, 500);
  }
});

// POST /api/feeds/:id/refresh - Refresh a specific feed
feeds.post('/:id/refresh', async (c) => {
  try {
    const id = Number(c.req.param('id'));
    if (isNaN(id)) {
      return c.json({ error: 'Invalid feed ID' }, 400);
    }

    const feed = await getFeedById(c.env.DB, id);
    if (!feed) {
      return c.json({ error: 'Feed not found' }, 404);
    }

    // Fetch and parse the feed
    const xml = await fetchRssFeed(feed.url);
    const parsed = parseRssFeed(xml);

    // Import new articles
    let importedCount = 0;
    for (const item of parsed.items) {
      const article = await createArticle(c.env.DB, {
        feed_id: feed.id,
        guid: item.guid,
        title: item.title,
        link: item.link,
        summary: item.summary,
        content_html: item.content,
        published_at: item.pubDate ? new Date(item.pubDate).toISOString() : undefined,
      });
      if (article) importedCount++;
    }

    await updateFeedLastFetched(c.env.DB, id);

    return c.json({
      message: 'Feed refreshed',
      new_articles: importedCount,
    });
  } catch (error) {
    console.error('Failed to refresh feed:', error);
    return c.json({ error: 'Failed to refresh feed' }, 500);
  }
});

// DELETE /api/feeds/:id - Unsubscribe from a feed
feeds.delete('/:id', async (c) => {
  try {
    const id = Number(c.req.param('id'));
    if (isNaN(id)) {
      return c.json({ error: 'Invalid feed ID' }, 400);
    }

    const feed = await getFeedById(c.env.DB, id);
    if (!feed) {
      return c.json({ error: 'Feed not found' }, 404);
    }

    await deleteFeed(c.env.DB, id);

    return c.json({ message: 'Unsubscribed successfully' });
  } catch (error) {
    console.error('Failed to delete feed:', error);
    return c.json({ error: 'Failed to unsubscribe' }, 500);
  }
});

export { feeds };
