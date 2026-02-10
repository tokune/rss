import type { D1Database } from '@cloudflare/workers-types';
import type { Feed, Article } from '@/types';

// Feed queries
export async function getAllFeeds(db: D1Database): Promise<Feed[]> {
  const result = await db.prepare('SELECT * FROM feeds ORDER BY category, title').all<Feed>();
  return result.results;
}

export async function getFeedById(db: D1Database, id: number): Promise<Feed | null> {
  return db.prepare('SELECT * FROM feeds WHERE id = ?').bind(id).first<Feed>();
}

export async function getFeedByUrl(db: D1Database, url: string): Promise<Feed | null> {
  return db.prepare('SELECT * FROM feeds WHERE url = ?').bind(url).first<Feed>();
}

export async function createFeed(
  db: D1Database,
  feed: { url: string; title?: string; category?: string }
): Promise<Feed> {
  const result = await db
    .prepare('INSERT INTO feeds (url, title, category) VALUES (?, ?, ?) RETURNING *')
    .bind(feed.url, feed.title || null, feed.category || null)
    .first<Feed>();

  if (!result) {
    throw new Error('Failed to create feed');
  }
  return result;
}

export async function updateFeedLastFetched(db: D1Database, id: number): Promise<void> {
  await db
    .prepare('UPDATE feeds SET last_fetched_at = datetime("now") WHERE id = ?')
    .bind(id)
    .run();
}

export async function deleteFeed(db: D1Database, id: number): Promise<void> {
  await db.prepare('DELETE FROM feeds WHERE id = ?').bind(id).run();
}

// Article filter type
export type ArticleFilter = 'all' | 'unread' | 'read';

// Article queries
export async function getArticlesByFeed(
  db: D1Database,
  feedId: number,
  limit = 50,
  offset = 0,
  filter: ArticleFilter = 'all'
): Promise<Article[]> {
  let sql = 'SELECT * FROM articles WHERE feed_id = ?';
  const params: (number | string)[] = [feedId];

  if (filter === 'unread') {
    sql += ' AND is_read = 0';
  } else if (filter === 'read') {
    sql += ' AND is_read = 1';
  }

  sql += ' ORDER BY published_at DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const result = await db
    .prepare(sql)
    .bind(...params)
    .all<Article>();
  return result.results;
}

export async function getArticleById(db: D1Database, id: number): Promise<Article | null> {
  return db.prepare('SELECT * FROM articles WHERE id = ?').bind(id).first<Article>();
}

export async function getUnreadArticles(db: D1Database, limit = 100, filter: ArticleFilter = 'unread'): Promise<Article[]> {
  let sql = 'SELECT * FROM articles';
  const params: number[] = [];

  if (filter === 'unread') {
    sql += ' WHERE is_read = 0';
  } else if (filter === 'read') {
    sql += ' WHERE is_read = 1';
  }

  sql += ' ORDER BY published_at DESC LIMIT ?';
  params.push(limit);

  const result = await db
    .prepare(sql)
    .bind(...params)
    .all<Article>();
  return result.results;
}

export async function createArticle(
  db: D1Database,
  article: {
    feed_id: number;
    guid: string;
    title?: string;
    link?: string;
    summary?: string;
    content_html?: string;
    published_at?: string;
  }
): Promise<Article | null> {
  try {
    const result = await db
      .prepare(
        `INSERT INTO articles (feed_id, guid, title, link, summary, content_html, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(feed_id, guid) DO NOTHING
         RETURNING *`
      )
      .bind(
        article.feed_id,
        article.guid,
        article.title || null,
        article.link || null,
        article.summary || null,
        article.content_html || null,
        article.published_at || null
      )
      .first<Article>();
    return result;
  } catch {
    // Article already exists
    return null;
  }
}

export async function updateArticleAiSummary(
  db: D1Database,
  id: number,
  aiSummary: string
): Promise<void> {
  await db
    .prepare('UPDATE articles SET ai_summary = ? WHERE id = ?')
    .bind(aiSummary, id)
    .run();
}

export async function getUnreadCountsByFeed(db: D1Database): Promise<{ feed_id: number; unread_count: number }[]> {
  const result = await db
    .prepare('SELECT feed_id, COUNT(*) as unread_count FROM articles WHERE is_read = 0 GROUP BY feed_id')
    .all<{ feed_id: number; unread_count: number }>();
  return result.results;
}

export async function markArticleAsRead(db: D1Database, id: number): Promise<void> {
  await db.prepare('UPDATE articles SET is_read = 1 WHERE id = ?').bind(id).run();
}

export async function markAllArticlesAsRead(db: D1Database, feedId: number): Promise<void> {
  await db.prepare('UPDATE articles SET is_read = 1 WHERE feed_id = ?').bind(feedId).run();
}

export async function markAllGlobalArticlesAsRead(db: D1Database): Promise<void> {
  await db.prepare('UPDATE articles SET is_read = 1 WHERE is_read = 0').run();
}
