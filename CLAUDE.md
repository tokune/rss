# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repo overview

This is an **edge-first RSS reader**:

- **Backend**: Cloudflare Worker (TypeScript) using **Hono** for routing. Persists data in **Cloudflare D1** (SQLite). Uses **KV** for auth tokens / caching and **Workers AI** for summarization + translation.
- **Frontend**: React + Vite app in `frontend/`, using TanStack React Query and a Vim-key navigation layer.

The repo is a **pnpm workspace** (`pnpm-workspace.yaml`) with 2 packages: root (worker) + `frontend/`.

## Common commands

### Install

```bash
pnpm install
```

### Development (2 terminals)

**Worker API (Cloudflare Workers dev server)**

```bash
pnpm dev
```

**Frontend (Vite)**

```bash
pnpm dev:frontend
```

- Vite runs on **http://localhost:5173** and proxies `/api` → **http://localhost:8787** (`frontend/vite.config.ts`).

### Local RSS fetch proxy (optional)

Cloudflare’s local runtime can be restrictive for outbound fetches. There’s a simple local proxy:

```bash
pnpm dev:proxy
```

Then run the worker with `RSS_PROXY_URL=http://localhost:3456` (typically via `.dev.vars` for `wrangler dev`).

### Build

```bash
pnpm build
```

- `build:worker` runs a **dry-run deploy** via Wrangler.
- `build:frontend` outputs to `dist/frontend`.

### Lint / format / typecheck

```bash
pnpm lint
pnpm lint:fix
pnpm format
pnpm typecheck
```

### Tests (Vitest)

```bash
pnpm test
pnpm test:watch
```

Run a single test file:

```bash
pnpm test -- src/services/rss.test.ts
```

### Database (D1) migrations

Schema lives in `migrations/001_initial_schema.sql`.

Run migration locally:

```bash
pnpm db:migrate
```

Run migration against production D1:

```bash
pnpm db:migrate:prod
```

### Deploy

```bash
pnpm cf:deploy      # Worker
pnpm cf:pages       # Frontend to Pages (builds first)
pnpm cf:deploy-all  # Worker + Pages
```

## Backend architecture (Cloudflare Worker)

### Entry points

- `src/index.ts`: Worker module export:
  - `fetch` delegates to the Hono app.
  - `scheduled` (cron) delegates to `handleScheduled()`.
- `src/app.ts`: Hono app composition:
  - Middleware: logger, CORS for `/api/*`, then auth middleware.
  - Routes mounted under `/api/*`.

### Env bindings / types

- `src/types/index.ts` defines `Env`:
  - `DB` (D1Database)
  - `KV` (KVNamespace)
  - `AI` (Workers AI)
  - optional vars: `AUTH_PASSWORD`, `AUTH_SALT`, `WORKER_URL`

### Data model

Defined in `migrations/001_initial_schema.sql`:

- `feeds`: `url`, `title`, `category`, `last_fetched_at`
- `articles`: linked to `feeds` by `feed_id`, unique `(feed_id, guid)`, includes `is_read` and `ai_summary`

All DB access is centralized in `src/db/queries.ts` (D1 prepared statements). For refresh/import, `batchCreateArticles()` uses `db.batch()` and chunking to reduce D1 subrequests.

### API routes

Routes are Hono sub-apps mounted in `src/app.ts`:

- `src/routes/auth.ts` (`/api/auth/*`)
  - Login sets an HttpOnly cookie (`folo_auth`).
  - Auth tokens + lockout state are stored in KV (`auth:<token>`, `lockout:<ip>`).
- `src/routes/feeds.ts` (`/api/feeds/*`)
  - Subscribe: fetch + parse RSS, create feed, import initial articles.
  - Refresh: fetch + parse RSS, then batch insert recent articles.
- `src/routes/articles.ts` (`/api/articles/*`)
  - List (supports `filter=unread|read|all`, `limit`, `offset`).
  - Mark read / mark-all-read.
  - Summarize: `POST /api/articles/:id/summarize` calls Workers AI and stores `ai_summary`.
- `src/routes/translate.ts` (`/api/translate`)
  - Translation via Workers AI model.
- `src/routes/proxy.ts` (`/api/proxy/image`)
  - Image proxy with KV caching to bypass hotlink protection.

### Services

- `src/services/rss.ts`
  - Fetching + parsing RSS/Atom/RDF using `fast-xml-parser`.
  - Response size limiting (stream reader) and HTTPS→HTTP fallback for certain failures.
  - Optional `RSS_PROXY_URL` support for local development.
- `src/services/ai.ts`
  - `generateSummary()` uses Workers AI chat model.
  - `translateText()` uses Workers AI translation model.
- `src/services/auth.ts`
  - Auth middleware for `/api/*` (skips `/api/auth/login`, `/api/auth/status`, `/`).
  - Cron bypass: requests with `X-Cron-Secret` matching `AUTH_PASSWORD` are allowed.
- `src/services/scheduler.ts`
  - Cron handler selects stale feeds (`getStaleFeeds`) and dispatches **subrequests** to the Worker’s own public URL (`WORKER_URL`) to refresh feeds with independent CPU budgets.

## Frontend architecture (React + Vite)

- `frontend/src/lib/api.ts`: typed API client
  - Dev uses relative `/api` (Vite proxy).
  - Prod uses a hard-coded API base (`https://rss-api.os.io/api`).
  - On `401` with `requiresAuth`, dispatches a `window` event (`auth:required`) that `frontend/src/App.tsx` listens for.
- `frontend/src/hooks/useFeeds.ts`: TanStack Query hooks
  - `useInfiniteQuery` for paginated article lists.
  - Mutations invalidate relevant query keys (`feeds`, `articles`, `unread-counts`).
- `frontend/src/App.tsx`: top-level app shell
  - Sidebar + article list + article detail, login gating, and Vim keybindings integration.

## Wrangler config notes

Wrangler config is expected at `wrangler.toml` (often gitignored in this repo). It defines bindings for D1 (`DB`), KV (`KV`), Workers AI (`AI`), cron schedule, and `WORKER_URL` used by the cron dispatcher.
