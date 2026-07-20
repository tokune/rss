import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { feedsApi, articlesApi, type Feed, type ArticleFilter } from '@frontend/lib/api';

interface FeedsResponse {
  feeds: Feed[];
}

interface RefreshResponse {
  new_articles: number;
}

// Feeds hooks
export function useFeeds() {
  return useQuery({
    queryKey: ['feeds'],
    queryFn: () => feedsApi.getAll(),
    select: (data: FeedsResponse) => data.feeds,
  });
}

export function useFeed(id: number) {
  return useQuery({
    queryKey: ['feeds', id],
    queryFn: () => feedsApi.getById(id),
    enabled: id > 0,
  });
}

export function useSubscribeFeed() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ url, category }: { url: string; category?: string }) =>
      feedsApi.subscribe(url, category),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feeds'] });
    },
  });
}

export function useRefreshFeed() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => feedsApi.refresh(id),
    onSuccess: (_data: RefreshResponse, id: number) => {
      queryClient.invalidateQueries({ queryKey: ['articles', 'feed', id] });
    },
  });
}

export function useUnsubscribeFeed() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => feedsApi.unsubscribe(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feeds'] });
    },
  });
}

// Articles hooks
export function useArticles(limit = 50, filter: ArticleFilter = 'unread') {
  return useInfiniteQuery({
    queryKey: ['articles', filter, limit],
    queryFn: ({ pageParam }) => articlesApi.getAll(limit, pageParam as number, filter),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      return lastPage.articles.length === limit ? allPages.length * limit : undefined;
    },
    select: (data) => ({
      pages: data.pages,
      pageParams: data.pageParams,
      articles: data.pages.flatMap((page) => page.articles),
    }),
  });
}

export function useArticlesByFeed(feedId: number, limit = 50, filter: ArticleFilter = 'all') {
  return useInfiniteQuery({
    queryKey: ['articles', 'feed', feedId, limit, filter],
    queryFn: ({ pageParam }) => articlesApi.getByFeed(feedId, limit, pageParam as number, filter),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      return lastPage.articles.length === limit ? allPages.length * limit : undefined;
    },
    select: (data) => ({
      pages: data.pages,
      pageParams: data.pageParams,
      articles: data.pages.flatMap((page) => page.articles),
    }),
    enabled: feedId > 0,
  });
}

export function useArticle(id: number) {
  return useQuery({
    queryKey: ['articles', id],
    queryFn: () => articlesApi.getById(id),
    enabled: id > 0,
  });
}

export function useMarkAsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => articlesApi.markAsRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['articles'] });
      queryClient.invalidateQueries({ queryKey: ['unread-counts'] });
    },
  });
}

export function useMarkAllAsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (feedId: number | null) =>
      feedId ? articlesApi.markAllAsRead(feedId) : articlesApi.markAllAsReadGlobal(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['articles'] });
      queryClient.invalidateQueries({ queryKey: ['unread-counts'] });
    },
  });
}

// Unread counts hook
export function useUnreadCounts() {
  return useQuery({
    queryKey: ['unread-counts'],
    queryFn: () => feedsApi.getUnreadCounts(),
    select: (data) => {
      const map = new Map<number, number>();
      for (const item of data.counts) {
        map.set(item.feed_id, item.unread_count);
      }
      return map;
    },
    refetchInterval: 60000, // refresh every minute
  });
}

// Group feeds by category
export function groupFeedsByCategory(feeds: Feed[]): Map<string, Feed[]> {
  const grouped = new Map<string, Feed[]>();

  for (const feed of feeds) {
    const category = feed.category || 'Uncategorized';
    const existing = grouped.get(category) || [];
    grouped.set(category, [...existing, feed]);
  }

  return grouped;
}
