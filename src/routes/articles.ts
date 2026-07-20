import { Hono } from 'hono';
import {
  getArticlesByFeed,
  getArticleById,
  getUnreadArticles,
  markArticleAsRead,
  markAllArticlesAsRead,
  markAllGlobalArticlesAsRead,
  updateArticleAiSummary,
  pruneOldArticles,
  getArticleStats,
  deleteReadArticlesOlderThan,
  countReadArticlesOlderThan,
  READ_ARTICLE_RETENTION_DAYS,
} from '@/db/queries';
import type { ArticleFilter } from '@/db/queries';
import { generateSummary } from '@/services/ai';
import type { Env } from '@/types';

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

const articles = new Hono<{ Bindings: Env }>();

function parseFilter(value: string | undefined): ArticleFilter {
  if (value === 'read' || value === 'unread' || value === 'all') {
    return value;
  }
  return 'unread'; // default for /api/articles
}

// GET /api/articles - Get articles with optional filter
articles.get('/', async (c) => {
  try {
    const limit = Number(c.req.query('limit')) || 100;
    const offset = Number(c.req.query('offset')) || 0;
    const filter = parseFilter(c.req.query('filter'));
    const articleList = await getUnreadArticles(c.env.DB, limit, filter, offset);
    return c.json({ articles: articleList });
  } catch (error) {
    console.error('Failed to fetch articles:', error);
    return c.json({ error: 'Failed to fetch articles' }, 500);
  }
});

// GET /api/articles/feed/:feedId - Get articles by feed
articles.get('/feed/:feedId', async (c) => {
  try {
    const feedId = Number(c.req.param('feedId'));
    if (isNaN(feedId)) {
      return c.json({ error: 'Invalid feed ID' }, 400);
    }

    const limit = Number(c.req.query('limit')) || 50;
    const offset = Number(c.req.query('offset')) || 0;
    // For feed view, default to 'all' instead of 'unread'
    const feedFilter = c.req.query('filter') ? parseFilter(c.req.query('filter')) : 'all';

    const feedArticles = await getArticlesByFeed(c.env.DB, feedId, limit, offset, feedFilter);
    return c.json({ articles: feedArticles });
  } catch (error) {
    console.error('Failed to fetch articles:', error);
    return c.json({ error: 'Failed to fetch articles' }, 500);
  }
});

// Static paths MUST be registered before /:id
// GET /api/articles/stats - Article counts (debug / ops)
articles.get('/stats', async (c) => {
  try {
    const stats = await getArticleStats(c.env.DB);
    return c.json(stats);
  } catch (error) {
    console.error('Failed to fetch article stats:', error);
    return c.json({ error: 'Failed to fetch stats', detail: errorMessage(error) }, 500);
  }
});

// POST /api/articles/prune - Retention + emergency cleanup
// Default: delete read articles older than 30 days (published_at).
// body: {
//   olderThanDays?: number (default 30),
//   maxDelete?: number (default 5000, max 20000),
//   mode?: 'retention' | 'emergency'  (default 'retention')
//   // emergency-only:
//   keepLatest?, readOnly?: boolean
// }
articles.post('/prune', async (c) => {
  try {
    const body = (await c.req.json().catch(() => ({}))) as {
      olderThanDays?: number;
      maxDelete?: number;
      mode?: 'retention' | 'emergency';
      keepLatest?: number;
      readOnly?: boolean;
    };

    const maxDelete = Math.min(Number(body.maxDelete) || 5000, 20_000);
    const mode = body.mode === 'emergency' ? 'emergency' : 'retention';

    let deleted = 0;
    if (mode === 'emergency') {
      const keepLatest = Number(body.keepLatest) || 500;
      const readOnly = body.readOnly !== false;
      deleted = await pruneOldArticles(c.env.DB, keepLatest, maxDelete, readOnly);
    } else {
      const olderThanDays = Number(body.olderThanDays) || READ_ARTICLE_RETENTION_DAYS;
      deleted = await deleteReadArticlesOlderThan(c.env.DB, olderThanDays, 500, maxDelete);
    }

    const stats = await getArticleStats(c.env.DB);
    const eligible =
      mode === 'retention'
        ? await countReadArticlesOlderThan(
            c.env.DB,
            Number(body.olderThanDays) || READ_ARTICLE_RETENTION_DAYS
          )
        : undefined;

    return c.json({
      message: mode === 'retention' ? 'Pruned old read articles' : 'Emergency pruned articles',
      mode,
      deleted,
      eligibleRemaining: eligible,
      stats,
    });
  } catch (error) {
    console.error('Failed to prune articles:', error);
    return c.json({ error: 'Failed to prune articles', detail: errorMessage(error) }, 500);
  }
});

// POST /api/articles/read-all - Mark all articles as read (global)
articles.post('/read-all', async (c) => {
  try {
    const updated = await markAllGlobalArticlesAsRead(c.env.DB);
    return c.json({ message: 'All articles marked as read', updated });
  } catch (error) {
    console.error('Failed to mark all articles as read:', error);
    return c.json({ error: 'Failed to mark as read', detail: errorMessage(error) }, 500);
  }
});

// POST /api/articles/feed/:feedId/read-all - Mark all articles in feed as read
articles.post('/feed/:feedId/read-all', async (c) => {
  try {
    const feedId = Number(c.req.param('feedId'));
    if (isNaN(feedId)) {
      return c.json({ error: 'Invalid feed ID' }, 400);
    }

    const updated = await markAllArticlesAsRead(c.env.DB, feedId);
    return c.json({ message: 'All articles marked as read', updated });
  } catch (error) {
    console.error('Failed to mark articles as read:', error);
    return c.json({ error: 'Failed to mark as read', detail: errorMessage(error) }, 500);
  }
});

// GET /api/articles/:id - Get single article
articles.get('/:id', async (c) => {
  try {
    const id = Number(c.req.param('id'));
    if (isNaN(id)) {
      return c.json({ error: 'Invalid article ID' }, 400);
    }

    const article = await getArticleById(c.env.DB, id);
    if (!article) {
      return c.json({ error: 'Article not found' }, 404);
    }

    return c.json(article);
  } catch (error) {
    console.error('Failed to fetch article:', error);
    return c.json({ error: 'Failed to fetch article' }, 500);
  }
});

// POST /api/articles/:id/read - Mark article as read
articles.post('/:id/read', async (c) => {
  try {
    const id = Number(c.req.param('id'));
    if (isNaN(id)) {
      return c.json({ error: 'Invalid article ID' }, 400);
    }

    await markArticleAsRead(c.env.DB, id);
    return c.json({ message: 'Marked as read' });
  } catch (error) {
    console.error('Failed to mark article as read:', error);
    return c.json({ error: 'Failed to mark as read', detail: errorMessage(error) }, 500);
  }
});

// POST /api/articles/:id/summarize - Generate AI summary for article
articles.post('/:id/summarize', async (c) => {
  try {
    const id = Number(c.req.param('id'));
    if (isNaN(id)) {
      return c.json({ error: 'Invalid article ID' }, 400);
    }

    const article = await getArticleById(c.env.DB, id);
    if (!article) {
      return c.json({ error: 'Article not found' }, 404);
    }

    // Check if already summarized
    if (article.ai_summary) {
      return c.json({ summary: article.ai_summary, cached: true });
    }

    // Generate summary from content or summary
    const content = article.content_html || article.summary || article.title || '';
    if (!content) {
      return c.json({ error: 'No content to summarize' }, 400);
    }

    const summary = await generateSummary(c.env.AI, content);
    await updateArticleAiSummary(c.env.DB, id, summary);

    return c.json({ summary, cached: false });
  } catch (error) {
    console.error('Failed to generate summary:', error);
    return c.json({ error: 'Failed to generate summary' }, 500);
  }
});

export { articles };
