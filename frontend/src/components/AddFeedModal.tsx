import { useState } from 'react';
import { useSubscribeFeed } from '@frontend/hooks/useFeeds';

interface AddFeedModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AddFeedModal({ isOpen, onClose }: AddFeedModalProps) {
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('');
  const subscribe = useSubscribeFeed();

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url) return;

    try {
      await subscribe.mutateAsync({ url, category: category || undefined });
      setUrl('');
      setCategory('');
      onClose();
    } catch (error) {
      console.error('Failed to subscribe:', error);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-6 w-full max-w-md shadow-2xl">
        <h2 className="text-xl font-bold text-white mb-6 font-mono tracking-tight">Add RSS Feed</h2>
        
        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label className="block text-zinc-400 text-xs uppercase font-bold tracking-wider mb-2">Feed URL</label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/feed.xml"
              className="w-full bg-black border border-zinc-700 rounded p-3 text-white placeholder-zinc-600 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors font-mono text-sm"
              required
            />
          </div>
          
          <div className="mb-8">
            <label className="block text-zinc-400 text-xs uppercase font-bold tracking-wider mb-2">Category (optional)</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Tech News"
              className="w-full bg-black border border-zinc-700 rounded p-3 text-white placeholder-zinc-600 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors font-mono text-sm"
            />
          </div>
          
          {subscribe.error && (
            <div className="bg-red-900/20 border border-red-900/50 p-3 rounded mb-6">
              <p className="text-red-400 text-sm font-mono">
                {subscribe.error instanceof Error ? subscribe.error.message : 'Failed to subscribe'}
              </p>
            </div>
          )}
          
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-4 py-2.5 rounded font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={subscribe.isPending}
              className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2.5 rounded font-bold uppercase tracking-wide transition-colors shadow-lg shadow-blue-900/20"
            >
              {subscribe.isPending ? 'Adding...' : 'Add Feed'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
