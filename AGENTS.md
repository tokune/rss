# AGENTS.md - Folo-Next Development Guidelines

This document provides guidelines for AI agents working on the Folo-Next codebase, a serverless RSS reader built on Cloudflare Workers.

## Project Overview

**Folo-Next** is an edge-first RSS reader application with:
- **Backend**: Cloudflare Workers with Hono framework (TypeScript)
- **Frontend**: React + Vite + Tailwind CSS (hosted on Cloudflare Pages)
- **Database**: Cloudflare D1 (edge SQLite)
- **AI**: Cloudflare Workers AI (Llama 3, M2M100 for translation)
- **Cache**: Cloudflare KV
- **Scheduler**: Cron Triggers for RSS fetching

## Project Structure

```
/
├── src/
│   ├── index.ts              # Worker entry point (Hono app)
│   ├── routes/               # API route handlers
│   ├── services/             # Business logic (RSS parsing, AI summarization)
│   ├── db/                   # D1 database queries and migrations
│   └── types/                # TypeScript type definitions
├── frontend/
│   ├── src/
│   │   ├── components/       # React components
│   │   ├── hooks/            # Custom React hooks
│   │   ├── pages/            # Page components
│   │   └── lib/              # Utilities and API client
│   └── vite.config.ts
├── migrations/               # D1 SQL migration files
├── wrangler.toml             # Cloudflare Workers configuration
├── package.json
└── tsconfig.json
```

## Build, Lint, and Test Commands

```bash
# Install dependencies
pnpm install

# Development
pnpm dev                      # Start local dev server (wrangler dev)
pnpm dev:frontend             # Start Vite dev server for frontend

# Build
pnpm build                    # Build both worker and frontend
pnpm build:worker             # Build worker only
pnpm build:frontend           # Build frontend only

# Linting & Formatting
pnpm lint                     # Run ESLint
pnpm lint:fix                 # Fix ESLint issues
pnpm format                   # Run Prettier
pnpm typecheck                # Run TypeScript type checking

# Testing
pnpm test                     # Run all tests
pnpm test <pattern>           # Run tests matching pattern
pnpm test:watch               # Run tests in watch mode
pnpm test src/services/rss.test.ts           # Run single test file
pnpm test -t "should parse RSS feed"         # Run single test by name

# Database
pnpm db:migrate               # Run D1 migrations locally
pnpm db:migrate:prod          # Run D1 migrations in production

# Deployment
pnpm deploy                   # Deploy to Cloudflare Workers
pnpm deploy:preview           # Deploy to preview environment
```

## Code Style Guidelines

### TypeScript

- Use TypeScript strict mode (`"strict": true` in tsconfig.json)
- Prefer `interface` over `type` for object shapes
- Use explicit return types for public functions
- Avoid `any`; use `unknown` and narrow types when needed
- Use `const` by default; `let` only when reassignment is needed

```typescript
// Good
interface Article {
  id: number;
  title: string;
  aiSummary: string | null;
}

async function fetchArticle(id: number): Promise<Article | null> {
  // ...
}

// Bad
type Article = { id: any; title: any; }
```

### Imports

- Use named exports (avoid default exports except for React components/pages)
- Order imports: external packages, then internal modules, then types
- Use path aliases (`@/` for src, `@frontend/` for frontend/src)

```typescript
// External packages first
import { Hono } from 'hono';
import { z } from 'zod';

// Internal modules
import { fetchRssFeed } from '@/services/rss';
import { db } from '@/db';

// Types last (use type-only imports)
import type { Article, Feed } from '@/types';
```

### Naming Conventions

| Element | Convention | Example |
|---------|------------|---------|
| Files | kebab-case | `rss-parser.ts`, `use-articles.ts` |
| Variables/Functions | camelCase | `fetchArticles`, `aiSummary` |
| Classes/Interfaces/Types | PascalCase | `ArticleService`, `FeedConfig` |
| Constants | SCREAMING_SNAKE_CASE | `MAX_ARTICLES_PER_FEED` |
| React Components | PascalCase | `ArticleCard.tsx` |
| Database columns | snake_case | `ai_summary`, `feed_id` |

### React/Frontend

- Use functional components with hooks
- Use TanStack Query (React Query) for data fetching
- Prefer composition over prop drilling
- Keep components small and focused (< 150 lines)

```typescript
// Component file structure
import { useQuery } from '@tanstack/react-query';
import { ArticleCard } from '@frontend/components/ArticleCard';
import type { Article } from '@/types';

export function ArticleList({ feedId }: { feedId: number }) {
  const { data, isLoading } = useQuery({
    queryKey: ['articles', feedId],
    queryFn: () => fetchArticles(feedId),
  });
  // ...
}
```

### Error Handling

- Use try/catch for async operations
- Return structured error responses from API endpoints
- Log errors with context for debugging
- Never expose internal errors to clients

```typescript
// API error handling pattern
app.get('/api/articles/:id', async (c) => {
  try {
    const id = Number(c.req.param('id'));
    const article = await getArticle(c.env.DB, id);
    
    if (!article) {
      return c.json({ error: 'Article not found' }, 404);
    }
    
    return c.json(article);
  } catch (error) {
    console.error('Failed to fetch article:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});
```

### D1 Database

- Use parameterized queries to prevent SQL injection
- Keep queries in dedicated files under `src/db/`
- Use transactions for related writes

```typescript
// Good - parameterized query
const article = await db
  .prepare('SELECT * FROM articles WHERE id = ?')
  .bind(articleId)
  .first<Article>();

// Bad - string interpolation
const article = await db.prepare(`SELECT * FROM articles WHERE id = ${id}`);
```

### Workers AI

- Handle AI response timeouts gracefully
- Truncate long content before sending to AI (max ~4000 chars)
- Cache AI responses when possible

```typescript
const ai = new Ai(env.AI);
const truncatedContent = content.slice(0, 4000);

const response = await ai.run('@cf/meta/llama-3-8b-instruct', {
  messages: [
    { role: 'system', content: 'Summarize this article in 3 bullet points.' },
    { role: 'user', content: truncatedContent },
  ],
});
```

## Testing Guidelines

- Write unit tests for business logic in `src/services/`
- Use Vitest as the test runner
- Mock external dependencies (D1, Workers AI, fetch)
- Test file naming: `*.test.ts` or `*.spec.ts`

```typescript
// src/services/rss.test.ts
import { describe, it, expect, vi } from 'vitest';
import { parseRssFeed } from './rss';

describe('parseRssFeed', () => {
  it('should parse valid RSS feed', async () => {
    const mockXml = '<rss>...</rss>';
    const result = await parseRssFeed(mockXml);
    expect(result.items).toHaveLength(10);
  });
});
```

## Key Dependencies

- `hono` - Web framework for Workers
- `fast-xml-parser` - RSS/XML parsing
- `@cloudflare/ai` - Workers AI bindings
- `zod` - Runtime validation
- `@tanstack/react-query` - Data fetching (frontend)
- `vitest` - Testing framework

## Common Patterns

### Adding a new API endpoint

1. Create route handler in `src/routes/`
2. Add types to `src/types/`
3. Register route in `src/index.ts`
4. Write tests

### Adding a new React component

1. Create component in `frontend/src/components/`
2. Use TanStack Query for data fetching
3. Style with Tailwind CSS classes

## Environment Variables

Configure in `wrangler.toml` or `.dev.vars` for local development:
- `DB` - D1 database binding
- `AI` - Workers AI binding
- `KV` - KV namespace for caching
