import { useState } from 'react';
import { useFeeds, useUnreadCounts, groupFeedsByCategory, useUnsubscribeFeed } from '@frontend/hooks/useFeeds';
import type { Feed } from '@frontend/lib/api';

interface SidebarProps {
  selectedFeedId: number | null;
  onSelectFeed: (feedId: number | null) => void;
  onAddFeed: () => void;
}

export function Sidebar({ selectedFeedId, onSelectFeed, onAddFeed }: SidebarProps) {
  const { data: feeds, isLoading } = useFeeds();
  const { mutate: unsubscribe } = useUnsubscribeFeed();
  const { data: unreadCounts } = useUnreadCounts();
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());

  const handleDelete = (e: React.MouseEvent, feedId: number) => {
    e.stopPropagation();
    if (confirm('Are you sure you want to delete this feed?')) {
      unsubscribe(feedId);
    }
  };

  const toggleCategory = (category: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });
  };

  // Compute total unread count
  const totalUnread = unreadCounts
    ? Array.from(unreadCounts.values()).reduce((sum, count) => sum + count, 0)
    : 0;

  // Get unread count for a specific feed
  const getFeedUnreadCount = (feedId: number) => unreadCounts?.get(feedId) ?? 0;

  // Get unread count for a category
  const getCategoryUnreadCount = (categoryFeeds: Feed[]) =>
    categoryFeeds.reduce((sum, feed) => sum + getFeedUnreadCount(feed.id), 0);

  if (isLoading) {
    return (
      <aside className="w-64 bg-black border-r border-zinc-800 p-4">
        <div className="animate-pulse space-y-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-8 bg-zinc-900 rounded" />
          ))}
        </div>
      </aside>
    );
  }

  const groupedFeeds = feeds ? groupFeedsByCategory(feeds) : new Map();

  return (
    <aside className="w-64 bg-black border-r border-zinc-800 flex flex-col font-mono text-sm">
      <div className="p-4 border-b border-zinc-800 flex items-center gap-2">
        <div className="w-6 h-6 border border-zinc-600 flex items-center justify-center rounded-sm text-xs font-bold text-yellow-400">
          FN
        </div>
        <h1 className="text-lg font-bold text-zinc-100 tracking-tight">Folo-Next</h1>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        <button
          onClick={() => onSelectFeed(null)}
          className={`w-full text-left px-3 py-2 rounded-md transition-colors duration-200 border border-transparent flex items-center justify-between ${selectedFeedId === null
              ? 'bg-zinc-900 text-yellow-400 border-zinc-800'
              : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
            }`}
        >
          <span>All Articles</span>
          {totalUnread > 0 && (
            <span className="ml-2 min-w-[20px] text-center text-[10px] font-bold bg-yellow-400/15 text-yellow-400 px-1.5 py-0.5 rounded-full">
              {totalUnread}
            </span>
          )}
        </button>

        {Array.from(groupedFeeds.entries()).map(([category, categoryFeeds]) => {
          const categoryUnread = getCategoryUnreadCount(categoryFeeds as Feed[]);
          return (
            <div key={category} className="pt-2">
              <button
                onClick={() => toggleCategory(category)}
                className="w-full flex items-center justify-between px-3 py-1.5 text-zinc-500 hover:text-zinc-300 text-xs font-semibold uppercase tracking-wider"
              >
                <span className="flex items-center gap-2">
                  {category}
                  {categoryUnread > 0 && (
                    <span className="text-[10px] font-bold text-zinc-500 bg-zinc-800 px-1.5 py-0.5 rounded-full normal-case tracking-normal">
                      {categoryUnread}
                    </span>
                  )}
                </span>
                <span className="text-[10px]">{expandedCategories.has(category) ? '−' : '+'}</span>
              </button>

              {expandedCategories.has(category) && (
                <div className="mt-1 space-y-0.5">
                  {(categoryFeeds as Feed[]).map((feed: Feed) => {
                    const feedUnread = getFeedUnreadCount(feed.id);
                    return (
                      <div
                        key={feed.id}
                        onClick={() => onSelectFeed(feed.id)}
                        className={`w-full text-left px-3 py-1.5 rounded-md text-xs transition-colors duration-200 border border-transparent flex items-center justify-between group cursor-pointer ${selectedFeedId === feed.id
                            ? 'bg-zinc-900 text-yellow-400 border-zinc-800'
                            : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
                          }`}
                      >
                        <span className="truncate">{feed.title || feed.url}</span>
                        <div className="flex items-center gap-2">
                          {feedUnread > 0 && (
                            <span className="flex-shrink-0 min-w-[18px] text-center text-[10px] font-bold bg-blue-500/15 text-blue-400 px-1.5 py-0.5 rounded-full">
                              {feedUnread}
                            </span>
                          )}
                          <button
                            onClick={(e) => handleDelete(e, feed.id)}
                            className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-500 transition-opacity p-0.5"
                            title="Unsubscribe"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="p-4 border-t border-zinc-800">
        <button
          onClick={onAddFeed}
          className="w-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold uppercase tracking-wide px-4 py-2.5 rounded transition-colors shadow-lg shadow-blue-900/20"
        >
          + Add Feed
        </button>
      </div>
    </aside>
  );
}
