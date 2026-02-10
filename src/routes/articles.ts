import { Hono } from 'hono';
import {
  getArticlesByFeed,
  getArticleById,
  getUnreadArticles,
  markArticleAsRead,
  markAllArticlesAsRead,
  markAllGlobalArticlesAsRead,
  updateArticleAiSummary,
} from '@/db/queries';
import type { ArticleFilter } from '@/db/queries';
import { generateSummary } from '@/services/ai';
import type { Env } from '@/types';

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
    const filter = parseFilter(c.req.query('filter'));
    const articleList = await getUnreadArticles(c.env.DB, limit, filter);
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
    const filter = parseFilter(c.req.query('filter')) === 'unread' ? 'all' : parseFilter(c.req.query('filter'));
    // For feed view, default to 'all' instead of 'unread'
    const feedFilter = c.req.query('filter') ? parseFilter(c.req.query('filter')) : 'all';

    const feedArticles = await getArticlesByFeed(c.env.DB, feedId, limit, offset, feedFilter);
    return c.json({ articles: feedArticles });
  } catch (error) {
    console.error('Failed to fetch articles:', error);
    return c.json({ error: 'Failed to fetch articles' }, 500);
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
    return c.json({ error: 'Failed to mark as read' }, 500);
  }
});

// POST /api/articles/read-all - Mark all articles as read (global)
articles.post('/read-all', async (c) => {
  try {
    await markAllGlobalArticlesAsRead(c.env.DB);
    return c.json({ message: 'All articles marked as read' });
  } catch (error) {
    console.error('Failed to mark all articles as read:', error);
    return c.json({ error: 'Failed to mark as read' }, 500);
  }
});

// POST /api/articles/feed/:feedId/read-all - Mark all articles in feed as read
articles.post('/feed/:feedId/read-all', async (c) => {
  try {
    const feedId = Number(c.req.param('feedId'));
    if (isNaN(feedId)) {
      return c.json({ error: 'Invalid feed ID' }, 400);
    }

    await markAllArticlesAsRead(c.env.DB, feedId);
    return c.json({ message: 'All articles marked as read' });
  } catch (error) {
    console.error('Failed to mark articles as read:', error);
    return c.json({ error: 'Failed to mark as read' }, 500);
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
