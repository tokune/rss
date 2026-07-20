import type { D1Database } from '@cloudflare/workers-types';
import type { Feed, Article } from '@/types';

// Feed queries
export async function getAllFeeds(db: D1Database): Promise<Feed[]> {
  const result = await db
    .prepare(
      `SELECT f.*, COUNT(a.id) as unread_count
       FROM feeds f
       LEFT JOIN articles a ON f.id = a.feed_id AND a.is_read = 0
       GROUP BY f.id
       ORDER BY unread_count DESC, f.category, f.title`
    )
    .all<Feed>();
  return result.results;
}

/**
 * Get feeds that need refreshing (never fetched or last fetched more than `staleMinutes` ago).
 * Used by cron to skip recently-fetched feeds and reduce resource usage.
 */
export async function getStaleFeeds(db: D1Database, staleMinutes = 15): Promise<Feed[]> {
  const result = await db
    .prepare(
      `SELECT * FROM feeds
       WHERE last_fetched_at IS NULL
          OR last_fetched_at < datetime('now', '-' || ? || ' minutes')
       ORDER BY last_fetched_at ASC NULLS FIRST`
    )
    .bind(staleMinutes)
    .all<Feed>();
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
  await db.batch([
    db.prepare('DELETE FROM articles WHERE feed_id = ?').bind(id),
    db.prepare('DELETE FROM feeds WHERE id = ?').bind(id),
  ]);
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

export async function getUnreadArticles(
  db: D1Database,
  limit = 100,
  filter: ArticleFilter = 'unread',
  offset = 0
): Promise<Article[]> {
  let sql = 'SELECT * FROM articles';
  const params: number[] = [];

  if (filter === 'unread') {
    sql += ' WHERE is_read = 0';
  } else if (filter === 'read') {
    sql += ' WHERE is_read = 1';
  }

  sql += ' ORDER BY published_at DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);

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

/**
 * Batch-insert articles using db.batch() to reduce subrequest count.
 * Accepts optional extra statements (e.g. updateFeedLastFetched) to merge
 * into the same batch call, saving additional subrequests.
 * Returns the number of newly inserted articles.
 */
export async function batchCreateArticles(
  db: D1Database,
  articles: {
    feed_id: number;
    guid: string;
    title?: string;
    link?: string;
    summary?: string;
    content_html?: string;
    published_at?: string;
  }[],
  extraStatements: D1PreparedStatement[] = []
): Promise<number> {
  if (articles.length === 0 && extraStatements.length === 0) return 0;

  const statements = articles.map((article) =>
    db
      .prepare(
        `INSERT INTO articles (feed_id, guid, title, link, summary, content_html, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(feed_id, guid) DO NOTHING`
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
  );

  // Append extra statements (e.g. UPDATE feed last_fetched_at)
  statements.push(...extraStatements);

  // D1 batch supports up to ~100 statements; chunk if needed
  const CHUNK_SIZE = 80;
  let inserted = 0;

  for (let i = 0; i < statements.length; i += CHUNK_SIZE) {
    const chunk = statements.slice(i, i + CHUNK_SIZE);
    const results = await db.batch(chunk);
    for (const r of results) {
      if (r.meta?.changes && r.meta.changes > 0) {
        inserted += r.meta.changes;
      }
    }
  }

  return inserted;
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
  const result = await db.prepare('UPDATE articles SET is_read = 1 WHERE id = ?').bind(id).run();
  if (!result.success) {
    throw new Error(`D1 markArticleAsRead failed: ${JSON.stringify(result.error ?? result)}`);
  }
}

/**
 * Mark articles as read in chunks to avoid D1 "too many rows" / statement size limits.
 * Returns total rows updated.
 */
async function markReadInChunks(
  db: D1Database,
  whereSql: string,
  binds: (number | string)[] = [],
  chunkSize = 500
): Promise<number> {
  let total = 0;

  // Prefer indexed id-range style updates via subquery LIMIT (SQLite supports this).
  const sql = `UPDATE articles SET is_read = 1
    WHERE id IN (
      SELECT id FROM articles
      WHERE ${whereSql} AND is_read = 0
      LIMIT ?
    )`;

  // Safety cap to avoid infinite loops on pathological failures
  const maxIterations = 10_000;
  for (let i = 0; i < maxIterations; i++) {
    const result = await db
      .prepare(sql)
      .bind(...binds, chunkSize)
      .run();

    if (!result.success) {
      throw new Error(`D1 markReadInChunks failed: ${JSON.stringify(result.error ?? result)}`);
    }

    const changes = result.meta?.changes ?? 0;
    total += changes;
    if (changes < chunkSize) break;
  }

  return total;
}

export async function markAllArticlesAsRead(db: D1Database, feedId: number): Promise<number> {
  return markReadInChunks(db, 'feed_id = ?', [feedId]);
}

export async function markAllGlobalArticlesAsRead(db: D1Database): Promise<number> {
  return markReadInChunks(db, '1 = 1');
}

/** Default retention for read articles (days). */
export const READ_ARTICLE_RETENTION_DAYS = 30;

/**
 * Delete read articles older than `olderThanDays` (based on published_at).
 * Rows with NULL published_at are treated as old enough to prune when read.
 * Runs in chunks to avoid D1 statement limits. Returns total deleted rows.
 */
export async function deleteReadArticlesOlderThan(
  db: D1Database,
  olderThanDays = READ_ARTICLE_RETENTION_DAYS,
  chunkSize = 500,
  maxDelete = 20_000
): Promise<number> {
  const sql = `DELETE FROM articles
    WHERE id IN (
      SELECT id FROM articles
      WHERE is_read = 1
        AND (
          published_at IS NULL
          OR published_at < datetime('now', '-' || ? || ' days')
        )
      ORDER BY id ASC
      LIMIT ?
    )`;

  let total = 0;
  const maxIterations = Math.ceil(maxDelete / chunkSize) + 1;

  for (let i = 0; i < maxIterations && total < maxDelete; i++) {
    const limit = Math.min(chunkSize, maxDelete - total);
    const result = await db.prepare(sql).bind(olderThanDays, limit).run();

    if (!result.success) {
      throw new Error(
        `D1 deleteReadArticlesOlderThan failed: ${JSON.stringify(result.error ?? result)}`
      );
    }

    const changes = result.meta?.changes ?? 0;
    total += changes;
    if (changes < limit) break;
  }

  return total;
}

/** Count read articles eligible for retention prune. */
export async function countReadArticlesOlderThan(
  db: D1Database,
  olderThanDays = READ_ARTICLE_RETENTION_DAYS
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) as cnt FROM articles
       WHERE is_read = 1
         AND (
           published_at IS NULL
           OR published_at < datetime('now', '-' || ? || ' days')
         )`
    )
    .bind(olderThanDays)
    .first<{ cnt: number }>();
  return row?.cnt ?? 0;
}

/**
 * Emergency prune: delete oldest articles to free D1 space.
 * - readOnly=true (default): only delete already-read rows
 * - readOnly=false: delete any old rows (when even UPDATE fails)
 */
export async function pruneOldArticles(
  db: D1Database,
  _keepLatest = 500,
  maxDelete = 2000,
  readOnly = true
): Promise<number> {
  const readFilter = readOnly ? 'AND is_read = 1' : '';
  const result = await db
    .prepare(
      `DELETE FROM articles
       WHERE id IN (
         SELECT id FROM articles
         WHERE 1 = 1 ${readFilter}
         ORDER BY id ASC
         LIMIT ?
       )`
    )
    .bind(maxDelete)
    .run();

  if (!result.success) {
    throw new Error(`D1 pruneOldArticles failed: ${JSON.stringify(result.error ?? result)}`);
  }

  return result.meta?.changes ?? 0;
}

export async function getArticleStats(db: D1Database): Promise<{
  total: number;
  unread: number;
  read: number;
}> {
  const row = await db
    .prepare(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) as unread,
         SUM(CASE WHEN is_read = 1 THEN 1 ELSE 0 END) as read
       FROM articles`
    )
    .first<{ total: number; unread: number; read: number }>();

  return {
    total: row?.total ?? 0,
    unread: row?.unread ?? 0,
    read: row?.read ?? 0,
  };
}
