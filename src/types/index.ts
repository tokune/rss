export interface Feed {
  id: number;
  url: string;
  title: string | null;
  icon_url: string | null;
  category: string | null;
  last_fetched_at: string | null;
}

export interface Article {
  id: number;
  feed_id: number;
  guid: string;
  title: string | null;
  link: string | null;
  summary: string | null;
  content_html: string | null;
  ai_summary: string | null;
  published_at: string | null;
  is_read: boolean;
}

export interface Env {
  DB: D1Database;
  AI: Ai;
  KV: KVNamespace;
  // Auth configuration (set via wrangler secrets)
  AUTH_PASSWORD?: string;
  AUTH_SALT?: string;
  // Worker's own public URL for self-invocation in cron
  WORKER_URL?: string;
}

export interface FeedItem {
  guid: string;
  title: string;
  link: string;
  summary: string;
  content: string;
  pubDate: string;
}

export interface ParsedFeed {
  title: string;
  items: FeedItem[];
}
