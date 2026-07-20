import { useRef, useEffect } from 'react';
import type { Article, ArticleFilter } from '@frontend/lib/api';

interface ArticleListProps {
  articles: Article[] | undefined;
  isLoading: boolean;
  selectedArticleId: number | null;
  onSelectArticle: (articleId: number) => void;
  filter: ArticleFilter;
  onFilterChange: (filter: ArticleFilter) => void;
  onMarkAllAsRead?: () => void;
  fetchNextPage?: () => void;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  feedId: number | null;
}

const FILTER_OPTIONS: { value: ArticleFilter; label: string }[] = [
  { value: 'unread', label: 'Unread' },
  { value: 'read', label: 'Read' },
  { value: 'all', label: 'All' },
];

export function ArticleList({
  articles,
  isLoading,
  selectedArticleId,
  onSelectArticle,
  filter,
  onFilterChange,
  onMarkAllAsRead,
  fetchNextPage,
  hasNextPage,
  isFetchingNextPage,
  feedId,
}: ArticleListProps) {
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [feedId, filter]);

  useEffect(() => {
    if (!fetchNextPage || !hasNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      {
        root: scrollContainerRef.current,
        rootMargin: '100px'
      }
    );

    if (loadMoreRef.current) {
      observer.observe(loadMoreRef.current);
    }

    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const filterBar = (
    <div className="p-3 border-b border-zinc-800 flex items-center gap-2 bg-black/50 backdrop-blur-sm sticky top-0 z-10">
      <div className="flex gap-2 flex-1">
        {FILTER_OPTIONS.map((option) => (
          <button
            key={option.value}
            onClick={() => onFilterChange(option.value)}
            className={`px-3 py-1 text-[10px] font-mono uppercase tracking-wider rounded border transition-all duration-200 ${filter === option.value
                ? 'bg-blue-600 border-blue-500 text-white shadow-md shadow-blue-900/20'
                : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-600 hover:text-zinc-300'
              }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      {onMarkAllAsRead && (
        <button
          onClick={onMarkAllAsRead}
          title="Mark all as read (Shift+M)"
          className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider rounded border bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-emerald-600 hover:text-emerald-400 hover:bg-emerald-950/30 transition-all duration-200"
        >
          ✓ All
        </button>
      )}
    </div>
  );

  if (isLoading) {
    return (
      <div className="w-80 bg-black border-r border-zinc-800 flex flex-col">
        {filterBar}
        <div className="p-4 flex-1">
          <div className="animate-pulse space-y-4">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="h-4 bg-zinc-900 rounded w-3/4" />
                <div className="h-3 bg-zinc-900 rounded w-1/2" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!articles || articles.length === 0) {
    return (
      <div className="w-80 bg-black border-r border-zinc-800 flex flex-col">
        {filterBar}
        <div className="flex-1 flex items-center justify-center">
          <p className="text-zinc-600 font-mono text-xs">No articles found</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-80 bg-black border-r border-zinc-800 flex flex-col">
      {filterBar}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto divide-y divide-zinc-800/50"
      >
        {articles.map((article) => (
          <button
            key={article.id}
            onClick={() => onSelectArticle(article.id)}
            className={`w-full text-left p-4 transition-all duration-200 relative group ${selectedArticleId === article.id
                ? 'bg-zinc-900/50'
                : 'hover:bg-zinc-900/30'
              } ${article.is_read ? 'opacity-60 grayscale' : ''}`}
          >
            {selectedArticleId === article.id && (
              <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-yellow-400" />
            )}
            <h3 className={`font-medium text-sm line-clamp-2 mb-1.5 leading-snug ${selectedArticleId === article.id ? 'text-yellow-100' : 'text-zinc-300 group-hover:text-white'
              }`}>
              {article.title || 'Untitled'}
            </h3>
            <div className="flex items-center justify-between mt-2">
              {article.published_at && (
                <time className="text-[10px] font-mono text-zinc-600 group-hover:text-zinc-500">
                  {new Date(article.published_at).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' })}
                </time>
              )}
            </div>
          </button>
        ))}
        {hasNextPage && (
          <div
            ref={loadMoreRef}
            className="p-4 flex justify-center items-center text-zinc-500 text-xs"
          >
            {isFetchingNextPage ? (
              <div className="flex gap-1">
                <div className="w-1.5 h-1.5 bg-zinc-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <div className="w-1.5 h-1.5 bg-zinc-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                <div className="w-1.5 h-1.5 bg-zinc-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            ) : (
              'Load more'
            )}
          </div>
        )}
      </div>
    </div>
  );
}
