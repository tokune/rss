import { useArticle, useMarkAsRead } from '@frontend/hooks/useFeeds';
import { useEffect, useMemo } from 'react';
import { getProxyImageUrl } from '@frontend/lib/api';

interface ArticleDetailProps {
  articleId: number | null;
}

// Process HTML content to proxy all images
function proxyImages(html: string): string {
  if (!html) return '';
  
  // Replace img src attributes with proxied URLs
  return html.replace(
    /<img([^>]*)\ssrc=["']([^"']+)["']([^>]*)>/gi,
    (match, before, src, after) => {
      // Skip data URLs and already proxied URLs
      if (src.startsWith('data:') || src.includes('/api/proxy/image')) {
        return match;
      }
      const proxiedSrc = getProxyImageUrl(src);
      return `<img${before} src="${proxiedSrc}"${after}>`;
    }
  );
}

export function ArticleDetail({ articleId }: ArticleDetailProps) {
  const { data: article, isLoading } = useArticle(articleId || 0);
  const markAsRead = useMarkAsRead();

  useEffect(() => {
    if (article && !article.is_read) {
      markAsRead.mutate(article.id);
    }
  }, [article?.id]);

  // Process article content to proxy images
  const processedContent = useMemo(() => {
    if (!article) return '';
    return proxyImages(article.content_html || article.summary || '');
  }, [article]);

  if (!articleId) {
    return (
      <div className="flex-1 bg-black flex items-center justify-center">
        <p className="text-zinc-600 font-mono text-sm">Select an article to read</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex-1 bg-black p-8">
        <div className="animate-pulse space-y-4 max-w-3xl mx-auto">
          <div className="h-8 bg-zinc-900 rounded w-3/4" />
          <div className="h-4 bg-zinc-900 rounded w-1/4" />
          <div className="space-y-2 mt-8">
            {[...Array(10)].map((_, i) => (
              <div key={i} className="h-4 bg-zinc-900 rounded" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="flex-1 bg-black flex items-center justify-center">
        <p className="text-zinc-500 font-mono">Article not found</p>
      </div>
    );
  }

  return (
    <article className="flex-1 bg-black overflow-y-auto">
      <div className="max-w-3xl mx-auto p-8 lg:p-12">
        <header className="mb-10 border-b border-zinc-800 pb-8">
          <h1 className="text-3xl md:text-4xl font-bold text-zinc-100 mb-6 tracking-tight leading-tight">
            {article.title}
          </h1>
          <div className="flex items-center gap-6 text-zinc-500 text-xs font-mono uppercase tracking-wider">
            {article.published_at && (
              <time>{new Date(article.published_at).toLocaleString()}</time>
            )}
            {article.link && (
              <a
                href={article.link}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-500 hover:text-blue-400 hover:underline transition-colors"
              >
                Open original ↗
              </a>
            )}
          </div>
        </header>

        <div
          className="prose prose-invert prose-zinc max-w-none 
            prose-headings:font-bold prose-headings:tracking-tight 
            prose-h1:text-3xl prose-h2:text-2xl prose-h3:text-xl
            prose-a:text-blue-500 prose-a:no-underline hover:prose-a:underline
            prose-pre:bg-zinc-900 prose-pre:border prose-pre:border-zinc-800
            prose-code:text-yellow-300 prose-code:bg-zinc-900 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:before:content-none prose-code:after:content-none
            [&_img]:rounded-lg [&_img]:border [&_img]:border-zinc-800"
          dangerouslySetInnerHTML={{ __html: processedContent }}
        />
      </div>
    </article>
  );
}
