# CallMeNow

A private web app for a long-distance couple (Mexico City ↔ Amsterdam). Each person paints a
typical week; the app shows, on each person's own clock, the hours when both are free, and
books calls that land in both phone calendars.

The full product spec (in Spanish) is in [SPEC.md](SPEC.md). The app itself is English-only.

**Status:** v1 is done: pairing, "My week" (paint your typical week), date exceptions, the two-week
overlap heatmap on both clocks, calls (one-time or weekly) with an .ics download and a calendar
subscription feed, and an installable PWA. Next: use it for two weeks, then v2 (see the spec).

## What's where in the app

| Route | What it does |
| --- | --- |
| `/home` | The next 7 + 7 days from today on either clock, "Next shared time", book or ask for a call, requests, at-a-glance facts |
| `/week` | Paint your typical week (tap/drag/keyboard), date exceptions, your partner's week on your clock |
| `/calls` | Upcoming calls on both clocks: add to calendar (.ics), change, cancel, book |
| `/settings` | Profile and time zone, partner, calendar subscription link, sign out, delete account |
| `/calls/<id>/ics` | One call as .ics (signed-in members of the couple only) |
| `/api/calendar/<token>.ics` | Calendar subscription feed; the 256-bit token is the credential (regenerable in Settings) |

Weekly calls repeat at the same local time on the clock of whoever booked them, so the other
person's time moves by an hour when only one country changes clocks.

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
| `pnpm e2e` | Playwright at 390 px and 1280 px, incl. the two-user story (builds and starts the app) |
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
   - `RESEND_API_KEY`: a send-only Resend key for the mail.nohred.com domain (call-request emails);
     server-side only, never `NEXT_PUBLIC_`
3. Every push to `main` deploys. Apply new migrations to the hosted project **before** pushing
   code that needs them (`pnpm exec supabase db push`), otherwise the new pages fail.
4. `vercel.json` schedules `/api/cron/keepalive` once a day so the free Supabase project is
   not paused for inactivity.

The Supabase secret key (formerly `service_role`) is not used and must never be added with a
`NEXT_PUBLIC_` prefix.

## License

[Apache License 2.0](LICENSE). Copyright 2026 Ulises Calderon.
