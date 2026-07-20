// Use relative path in dev (proxied by Vite), absolute URL in production
const API_BASE = import.meta.env.PROD
  ? 'https://rss-api.os.io/api'
  : '/api';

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
  published_at: string | null;
  is_read: boolean;
}

export interface AuthStatus {
  authenticated: boolean;
  authRequired: boolean;
}

export type ArticleFilter = 'all' | 'unread' | 'read';

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (response.status === 401) {
    const error = await response.json().catch(() => ({ requiresAuth: true }));
    if (error.requiresAuth) {
      // Trigger auth required event
      window.dispatchEvent(new CustomEvent('auth:required'));
    }
    throw new Error('Unauthorized');
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

// Auth API
export const authApi = {
  getStatus: () =>
    fetch(`${API_BASE}/auth/status`, { credentials: 'include' })
      .then(res => res.json()) as Promise<AuthStatus>,

  login: async (password: string): Promise<{ success: boolean; error?: string }> => {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    return response.json();
  },

  logout: () =>
    fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    }).then(res => res.json()),
};

// Feeds API
export const feedsApi = {
  getAll: () => fetchJson<{ feeds: Feed[] }>(`${API_BASE}/feeds`),

  getById: (id: number) => fetchJson<Feed>(`${API_BASE}/feeds/${id}`),

  subscribe: (url: string, category?: string) =>
    fetchJson<{ feed: Feed; imported_articles: number }>(`${API_BASE}/feeds/subscribe`, {
      method: 'POST',
      body: JSON.stringify({ url, category }),
    }),

  refresh: (id: number) =>
    fetchJson<{ new_articles: number }>(`${API_BASE}/feeds/${id}/refresh`, {
      method: 'POST',
    }),

  unsubscribe: (id: number) =>
    fetchJson<{ message: string }>(`${API_BASE}/feeds/${id}`, {
      method: 'DELETE',
    }),

  getUnreadCounts: () =>
    fetchJson<{ counts: { feed_id: number; unread_count: number }[] }>(`${API_BASE}/feeds/unread-counts`),
};

// Articles API
export const articlesApi = {
  getAll: (limit = 100, offset = 0, filter: ArticleFilter = 'unread') =>
    fetchJson<{ articles: Article[] }>(`${API_BASE}/articles?limit=${limit}&offset=${offset}&filter=${filter}`),

  getByFeed: (feedId: number, limit = 50, offset = 0, filter: ArticleFilter = 'all') =>
    fetchJson<{ articles: Article[] }>(
      `${API_BASE}/articles/feed/${feedId}?limit=${limit}&offset=${offset}&filter=${filter}`
    ),

  getById: (id: number) => fetchJson<Article>(`${API_BASE}/articles/${id}`),

  markAsRead: (id: number) =>
    fetchJson<{ message: string }>(`${API_BASE}/articles/${id}/read`, {
      method: 'POST',
    }),

  markAllAsRead: (feedId: number) =>
    fetchJson<{ message: string }>(`${API_BASE}/articles/feed/${feedId}/read-all`, {
      method: 'POST',
    }),

  markAllAsReadGlobal: () =>
    fetchJson<{ message: string }>(`${API_BASE}/articles/read-all`, {
      method: 'POST',
    }),
};

// Translation API
export const translateApi = {
  translate: (text: string, sourceLang = 'en', targetLang = 'zh') =>
    fetchJson<{ original: string; translated: string }>(`${API_BASE}/translate`, {
      method: 'POST',
      body: JSON.stringify({ text, source_lang: sourceLang, target_lang: targetLang }),
    }),
};

// Image proxy
export const getProxyImageUrl = (url: string) =>
  `${API_BASE}/proxy/image?url=${encodeURIComponent(url)}`;
