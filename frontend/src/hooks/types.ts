import type { Feed, Article } from '@frontend/lib/api';

interface FeedQueryResult {
  feeds: Feed[];
}

interface ArticlesQueryResult {
  articles: Article[];
}

interface SummarizeResult {
  summary: string;
  cached: boolean;
}

// Re-export types for use with hooks
export type { Feed, Article, FeedQueryResult, ArticlesQueryResult, SummarizeResult };
