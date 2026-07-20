import { useState, useMemo, useCallback, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Sidebar } from '@frontend/components/Sidebar';
import { ArticleList } from '@frontend/components/ArticleList';
import { ArticleDetail } from '@frontend/components/ArticleDetail';
import { AddFeedModal } from '@frontend/components/AddFeedModal';
import { HelpModal } from '@frontend/components/HelpModal';
import { LoginPage } from '@frontend/pages/LoginPage';
import {
  useArticles,
  useArticlesByFeed,
  useFeeds,
  useRefreshFeed,
  useMarkAsRead,
  useMarkAllAsRead,
} from '@frontend/hooks/useFeeds';
import { useVimKeys } from '@frontend/hooks/useVimKeys';
import { authApi, type Article, type ArticleFilter } from '@frontend/lib/api';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60, // 1 minute
      refetchOnWindowFocus: false,
    },
  },
});

function MainApp() {
  const [selectedFeedId, setSelectedFeedId] = useState<number | null>(null);
  const [selectedArticleId, setSelectedArticleId] = useState<number | null>(null);
  const [isAddFeedOpen, setIsAddFeedOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [filter, setFilter] = useState<ArticleFilter>('unread');

  const { data: feeds } = useFeeds();

  const {
    data: allArticlesData,
    isLoading: isAllArticlesLoading,
    fetchNextPage: fetchNextAllArticles,
    hasNextPage: hasNextAllArticles,
    isFetchingNextPage: isFetchingNextAllArticles
  } = useArticles(50, filter);

  const {
    data: feedArticlesData,
    isLoading: isFeedArticlesLoading,
    fetchNextPage: fetchNextFeedArticles,
    hasNextPage: hasNextFeedArticles,
    isFetchingNextPage: isFetchingNextFeedArticles
  } = useArticlesByFeed(selectedFeedId || 0, 50, filter);

  const articles = selectedFeedId ? feedArticlesData?.articles : allArticlesData?.articles;
  const isLoading = selectedFeedId ? isFeedArticlesLoading : isAllArticlesLoading;
  const fetchNextPage = selectedFeedId ? fetchNextFeedArticles : fetchNextAllArticles;
  const hasNextPage = selectedFeedId ? hasNextFeedArticles : hasNextAllArticles;
  const isFetchingNextPage = selectedFeedId ? isFetchingNextFeedArticles : isFetchingNextAllArticles;
  
  const refreshFeed = useRefreshFeed();
  const markAsRead = useMarkAsRead();
  const markAllAsRead = useMarkAllAsRead();

  // Get current article index
  const currentArticleIndex = useMemo(() => {
    if (!articles || selectedArticleId === null) return -1;
    return articles.findIndex((a: Article) => a.id === selectedArticleId);
  }, [articles, selectedArticleId]);

  // Get current feed index
  const currentFeedIndex = useMemo(() => {
    if (!feeds || selectedFeedId === null) return -1;
    return feeds.findIndex((f) => f.id === selectedFeedId);
  }, [feeds, selectedFeedId]);

  // Get current article
  const currentArticle = useMemo(() => {
    if (!articles || currentArticleIndex === -1) return null;
    return articles[currentArticleIndex];
  }, [articles, currentArticleIndex]);

  // Navigation handlers
  const handleNextArticle = useCallback(() => {
    if (!articles || articles.length === 0) return;
    if (currentArticleIndex === -1) {
      setSelectedArticleId(articles[0].id);
    } else if (currentArticleIndex < articles.length - 1) {
      setSelectedArticleId(articles[currentArticleIndex + 1].id);
    }
  }, [articles, currentArticleIndex]);

  const handlePrevArticle = useCallback(() => {
    if (!articles || articles.length === 0) return;
    if (currentArticleIndex === -1) {
      setSelectedArticleId(articles[articles.length - 1].id);
    } else if (currentArticleIndex > 0) {
      setSelectedArticleId(articles[currentArticleIndex - 1].id);
    }
  }, [articles, currentArticleIndex]);

  const handleNextFeed = useCallback(() => {
    if (!feeds || feeds.length === 0) return;
    if (currentFeedIndex === -1) {
      setSelectedFeedId(feeds[0].id);
    } else if (currentFeedIndex < feeds.length - 1) {
      setSelectedFeedId(feeds[currentFeedIndex + 1].id);
    }
    setSelectedArticleId(null);
  }, [feeds, currentFeedIndex]);

  const handlePrevFeed = useCallback(() => {
    if (!feeds || feeds.length === 0) return;
    if (currentFeedIndex === -1) {
      setSelectedFeedId(feeds[feeds.length - 1].id);
    } else if (currentFeedIndex > 0) {
      setSelectedFeedId(feeds[currentFeedIndex - 1].id);
    } else {
      setSelectedFeedId(null);
    }
    setSelectedArticleId(null);
  }, [feeds, currentFeedIndex]);

  const handleFirstArticle = useCallback(() => {
    if (!articles || articles.length === 0) return;
    setSelectedArticleId(articles[0].id);
  }, [articles]);

  const handleLastArticle = useCallback(() => {
    if (!articles || articles.length === 0) return;
    setSelectedArticleId(articles[articles.length - 1].id);
  }, [articles]);

  const handleRefresh = useCallback(() => {
    if (selectedFeedId) {
      refreshFeed.mutate(selectedFeedId);
    }
  }, [selectedFeedId, refreshFeed]);

  const handleMarkRead = useCallback(() => {
    if (selectedArticleId) {
      markAsRead.mutate(selectedArticleId);
    }
  }, [selectedArticleId, markAsRead]);

  const handleMarkAllRead = useCallback(() => {
    markAllAsRead.mutate(selectedFeedId);
  }, [selectedFeedId, markAllAsRead]);

  const handleOpenExternal = useCallback(() => {
    if (currentArticle?.link) {
      window.open(currentArticle.link, '_blank');
    }
  }, [currentArticle]);

  const handleGoBack = useCallback(() => {
    if (selectedArticleId) {
      setSelectedArticleId(null);
    } else if (selectedFeedId) {
      setSelectedFeedId(null);
    }
  }, [selectedArticleId, selectedFeedId]);

  const handleEscape = useCallback(() => {
    if (isHelpOpen) {
      setIsHelpOpen(false);
    } else if (isAddFeedOpen) {
      setIsAddFeedOpen(false);
    } else if (selectedArticleId) {
      setSelectedArticleId(null);
    }
  }, [isHelpOpen, isAddFeedOpen, selectedArticleId]);

  useVimKeys({
    onNextArticle: handleNextArticle,
    onPrevArticle: handlePrevArticle,
    onNextFeed: handleNextFeed,
    onPrevFeed: handlePrevFeed,
    onOpenArticle: handleNextArticle,
    onGoBack: handleGoBack,
    onRefresh: handleRefresh,
    onMarkRead: handleMarkRead,
    onMarkAllRead: handleMarkAllRead,
    onOpenExternal: handleOpenExternal,
    onToggleHelp: () => setIsHelpOpen((prev) => !prev),
    onAddFeed: () => setIsAddFeedOpen(true),
    onFirstArticle: handleFirstArticle,
    onLastArticle: handleLastArticle,
    onEscape: handleEscape,
  });

  return (
    <div className="h-screen flex bg-black text-zinc-300 font-sans">
      <Sidebar
        selectedFeedId={selectedFeedId}
        onSelectFeed={(id) => {
          setSelectedFeedId(id);
          setSelectedArticleId(null);
        }}
        onAddFeed={() => setIsAddFeedOpen(true)}
      />

      <ArticleList
        articles={articles}
        isLoading={isLoading}
        selectedArticleId={selectedArticleId}
        onSelectArticle={setSelectedArticleId}
        filter={filter}
        onFilterChange={setFilter}
        onMarkAllAsRead={handleMarkAllRead}
        fetchNextPage={fetchNextPage}
        hasNextPage={hasNextPage}
        isFetchingNextPage={isFetchingNextPage}
        feedId={selectedFeedId}
      />

      <ArticleDetail articleId={selectedArticleId} />

      <AddFeedModal isOpen={isAddFeedOpen} onClose={() => setIsAddFeedOpen(false)} />
      <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />

      <div className="fixed bottom-4 right-4 text-gray-600 text-xs">
        Press <kbd className="bg-gray-800 px-1.5 py-0.5 rounded text-gray-400">?</kbd> for
        keyboard shortcuts
      </div>
    </div>
  );
}

function AppContent() {
  const [authState, setAuthState] = useState<'loading' | 'authenticated' | 'login'>('loading');

  useEffect(() => {
    // Check auth status on mount
    authApi.getStatus()
      .then((status) => {
        if (!status.authRequired || status.authenticated) {
          setAuthState('authenticated');
        } else {
          setAuthState('login');
        }
      })
      .catch(() => {
        // If auth check fails, assume authenticated (no auth configured)
        setAuthState('authenticated');
      });

    // Listen for auth required events
    const handleAuthRequired = () => setAuthState('login');
    window.addEventListener('auth:required', handleAuthRequired);
    return () => window.removeEventListener('auth:required', handleAuthRequired);
  }, []);

  const handleLoginSuccess = useCallback(() => {
    setAuthState('authenticated');
    // Invalidate all queries to refetch with new auth
    queryClient.invalidateQueries();
  }, []);

  if (authState === 'loading') {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="animate-pulse text-gray-500">Loading...</div>
      </div>
    );
  }

  if (authState === 'login') {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return <MainApp />;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppContent />
    </QueryClientProvider>
  );
}
