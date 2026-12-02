# CallMeNow

A private web app for a long-distance couple (Mexico City ↔ Amsterdam). Each person paints a
typical week; the app shows, on each person's own clock, the hours when both are free, and
books calls that land in both phone calendars.

The full product spec (in Spanish) is in [SPEC.md](SPEC.md). The app itself is English-only.

**Status:** phase 1 of 6 (foundation). See the spec's build plan for what comes next.

## Stack

Next.js 16 (App Router) · strict TypeScript · Tailwind CSS 4 · shadcn/ui · Supabase (Postgres,
Auth, Row Level Security) · Luxon · Zod · Vitest · Playwright · Vercel.

## Setup

Prerequisites: Node.js 24, pnpm (`corepack enable pnpm`), Docker (for the local Supabase stack).

```bash
pnpm install
pnpm db:start                 # starts local Supabase in Docker and applies migrations
pnpm exec supabase status     # prints the local API URL and publishable key
cp .env.example .env.local    # then paste the URL and publishable key, and set CRON_SECRET
pnpm dev                      # http://localhost:3000
```

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev server |
| `pnpm test` | Unit tests (Vitest), incl. time zone and DST cases |
| `pnpm e2e` | Playwright smoke test at 390 px (builds and starts the app) |
| `pnpm lint` / `pnpm typecheck` | ESLint / TypeScript |
| `pnpm db:start` / `pnpm db:stop` | Local Supabase |
| `pnpm db:reset` | Recreate the local database from `supabase/migrations` |
| `pnpm db:test` | Database tests (pgTAP): RLS, couple size limit, constraints |

First-time Playwright setup: `pnpm exec playwright install chromium`.

## Project layout

```
src/domain/        Pure business logic (no React, no Supabase). Zod schemas + registry,
                   ready to be exposed as LLM tools. time/ holds the time zone core.
src/lib/supabase/  Supabase clients for the browser, the server and the proxy.
src/lib/env.ts     Zod-validated environment variables.
src/app/           Next.js routes. api/cron/keepalive is the daily Supabase ping.
supabase/          Local config, migrations and pgTAP tests.
e2e/               Playwright tests.
```

## Deploying (Vercel)

1. Create a Supabase project and push the schema: `pnpm exec supabase link` then
   `pnpm exec supabase db push`.
2. Import the GitHub repo in Vercel and set these environment variables (Production and Preview):
   - `NEXT_PUBLIC_SUPABASE_URL`: Supabase → Project Settings → API
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the `sb_publishable_…` key
   - `CRON_SECRET`: output of `openssl rand -hex 32`
3. `vercel.json` schedules `/api/cron/keepalive` once a day so the free Supabase project is
   not paused for inactivity.

The Supabase secret key (formerly `service_role`) is not used and must never be added with a
`NEXT_PUBLIC_` prefix.

## License

[Apache License 2.0](LICENSE). Copyright 2026 Ulises Calderon.
