# CallMeNow
Private app for 2 users (Mexico and the Netherlands). Full spec in SPEC.md.

## Stack
Next.js App Router + strict TypeScript + Tailwind + shadcn/ui, Supabase (Postgres, Auth, RLS), Vercel. Dates with Luxon. Validation with Zod. Tests: Vitest + Playwright.

## Rules
- All UI text in English.
- Availability = local wall-clock time + owner's IANA zone. Calls = timestamptz in UTC. Never add hour offsets by hand.
- All business logic lives in src/domain/ as pure functions with Zod input/output schemas (.describe() on every field). UI and server actions only call domain functions. These will later become LLM tools.
- Every write function supports dryRun and returns a structured result + a human-readable summary.
- Every table has RLS and a test for it. The service_role key never reaches the client.
- Mobile first: verify at 390 px width with Playwright.
- DST edge cases for Europe/Amsterdam are mandatory tests.

## Commands
pnpm dev | pnpm test | pnpm lint | pnpm typecheck | pnpm e2e | pnpm db:start | pnpm db:reset | pnpm db:test

## Notes
- Next.js 16 ships its own docs in node_modules/next/dist/docs/ — see @AGENTS.md.
- Supabase CLI is a dev dependency: use `pnpm exec supabase …`.

## Decisions & deviations (phase 1)
Changes from the original plan, so later phases don't re-litigate them.
- **Repo:** `Nohred/CallMeNow` is PUBLIC (Apache-2.0, © 2026 Ulises Calderon; decided in phase 2.5, SPEC.md updated). Secret scanning and push protection are on. Never commit secrets or real email addresses: `supabase/seed.sql` holds only local test emails; the real allowlist lives only in the hosted database.
- **Invites store `code_hash`** (SHA-256 of the 128-bit code), not the plain `code` from SPEC.md, so a leaked row can't be redeemed. The code is shown once.
- **Writes are locked down by column grants + RLS.** Creating couples, redeeming invites and changing `profiles.couple_id` are not allowed directly; phase 2 adds security-definer RPCs for them.
- **Extra DB constraints:** no-overlap exclusion constraints on rules and overrides (mirrors the Zod check); `change_log` is append-only.
- **Weekday numbering in the DB:** 0 = Monday … 6 = Sunday (the domain layer uses names like "monday").
- **DST fall-back:** an ambiguous local time resolves to its *first* occurrence (Luxon alone may pick either). Times inside the spring-forward gap collapse to nothing. Both are covered by tests.
- **Domain API shape:** `expandWeeklyAvailability` and `findCommonFreeSlots` take `schedule` / `viewer` / `partner` objects (`timeZone`, `weeklyRules`, `overrides`) and return UTC plus each person's local span. They are called through `runDomainFunction()`, which validates input and output. (Write functions arrived in phase 2 and v1.)
- **CSP uses `'unsafe-inline'`** for scripts and styles (Next hydration). A nonce-based CSP is a possible later hardening.
- **Next.js 16 specifics:** `src/proxy.ts` replaces `middleware.ts`; `cacheComponents` is on; docs live in `node_modules/next/dist/docs/` (see AGENTS.md). context7 was not authorized this session, so those bundled docs were used.
- **Tooling:** pnpm via corepack; Supabase CLI is a dev dependency (`pnpm exec supabase …`) and its config is `supabase/config.jsonc`. It is untouched so far; closing public signup (phase 2) will need an edit there. The shadcn `cn` helper comes from the official `cn` package.
- **Other:** `.env.local` points at the local Supabase stack; keep-alive cron runs daily at 12:00 UTC; an SVG icon replaced the default favicon; commands in this file gained `typecheck` and `db:start`.

## Decisions & deviations (phase 2)
- **Closed sign-up:** `enable_signup` stays on, but a trigger on `auth.users` rejects any email not in `private.allowed_emails` (managed with SQL; seed.sql adds local test emails). Before going live, insert the two real emails on the hosted project.
- **Sign-in = 6-digit email code typed in the app** (no magic links: they open the wrong browser in an installed iOS PWA). `enable_confirmations` must stay on; a trigger replaces any password with a random one when the email is confirmed. Codes expire in 15 min.
- **Invite codes:** 26 Crockford base32 chars (130 bits), only the SHA-256 is stored, one live code per couple (a new one revokes the old). Separators, case and O/I/L are forgiven, in SQL and in `src/domain/account/invite-code.ts`.
- **Domain account functions** (`src/domain/account/`): `getMyAccount`, `updateMyProfile`, `startCouple`, `createInviteCode`, `joinCouple`, `deleteMyAccount`. They talk to storage through the `AccountStore` interface on `DomainContext.accounts`; the app's implementation (`src/lib/supabase/account-store.ts`) uses the caller's own session. Expected failures are `DomainError` with codes that match the RPC `HINT`s. The plain invite code is never written to `change_log`.
- **Routing:** `src/proxy.ts` redirects optimistically (signed out → `/sign-in`; signed in on `/` or `/sign-in` → `/home`); pages re-check via `loadAccount()` (`src/app/_data/account.ts`), which calls `connection()` so account reads never run during a prerender. Private pages stream their account part behind `<Suspense>`.
- **Deleting an account** previews with `dryRun`, then requires typing "delete". A couple left empty is removed; the partner keeps their data and goes back to "waiting for partner".
- **E2E** signs in through Mailpit and cleans up test users with the local secret key (test process only). `pnpm db:types` regenerates `database.types.ts`.
- `replace_weekly_rules` RPC already exists (atomic replace + change_log) for phase 3's `setWeeklyAvailability`.

## Decisions & deviations (redesign: "Reef & Shore")
- **Tokens live in `src/app/globals.css`** (`@theme`): colors (`surface`, `ink`, `ink-muted`, `both-50/100/500/700`, `booked`, `busy`, `asleep`, decorative `coral`/`dino-*`/`sand`/`kelp`/`wave-*`), radii (`cell` 6, `control` 12, `surface` 20) and two shadows (`shadow-rest`, `shadow-float`). No hex values in components. Teal always means "both free"; coral (the clownfish) is decorative only.
- **Font:** Plus Jakarta Sans via `next/font/google` (self-hosted; CSP unchanged).
- **Places are countries, never cities:** `placeFor()` / `inPlace()` in `src/lib/place.ts` ("Mexico", "in the Netherlands").
- **Mascots by time zone** (`src/lib/mascot.ts`): `America/*` → dinosaur, others → clownfish; if both match, the partner gets the other one. Art is original inline SVG in `src/components/illustrations/`, always `aria-hidden`, outside data. Ambient motion is opt-in (`prefers-reduced-motion: no-preference`); under reduce, transitions are off too.
- **Heatmap** (`src/app/_components/heatmap/`): `model.ts` only buckets domain output (labeled UTC intervals) into local hours with `localToInstant`; spring-forward hours are `skipped`, fall-back hours `repeated`. Home passes real intervals since v1 (see below).
- **`/design-preview`** renders the heatmap with sample weeks (`heatmap/fixtures.ts`); it 404s unless `CALLMENOW_DESIGN_PREVIEW=1` (set in Playwright's webServer and `.env.local`, never on Vercel).
- **Layout:** pages use `PageShell` (wave header + optional hero) from `src/app/_components/shell.tsx`; the shore footer is in the root layout. Private pages pass `homeHref="/home"` and the logo link doesn't prefetch (a proxy redirect to `http://` trips `upgrade-insecure-requests` in the local prod build).
- **E2E:** projects `mobile-390` and `desktop-1280` (pairing spec runs in mobile only: shared test accounts). Review screenshots go to `e2e/screenshots/` (git-ignored).

## Decisions & deviations (v1, milestones A–E)
- **Hosting stays on Vercel** (the domain's DNS is on Cloudflare; the app is not on Cloudflare Workers).
- **Grid = 1-hour blocks; unpainted = free.** The domain rule "unmarked ≠ free" is kept: `setWeeklyAvailability` saves complete days (`unmarkedTime: "free"` fills gaps with explicit free rules). Someone who never saved has no rules and Home shows `HeatmapEmptyState` naming who still has to paint.
- **Domain stores on `DomainContext`:** `availability` (`src/domain/availability/store.ts`), `calls` and `calendar` (`src/domain/calls/store.ts`); Supabase implementations in `src/lib/supabase/{availability,call}-store.ts`; in-memory fakes (`fake-store.ts`) for unit tests. Every write goes through an RPC that writes change_log in the same transaction (`replace_weekly_rules`, `replace_day_overrides`, `clear_availability`, `schedule_call`, `update_call`, `regenerate_calendar_token`).
- **Exceptions** replace a whole date (`replace_day_overrides`); the UI paints the full day (`restOfDay: "free"`), the assistant can keep the rest of the day on the typical week (`restOfDay: "typicalWeek"`, the default).
- **Calls:** `calls.time_zone` = zone of whoever booked or last moved the call; weekly calls repeat at that local time (`src/domain/calls/occurrences.ts`, DST tests for both directions). Reschedule/cancel act on the whole series (skipping one week is v2). Booking outside shared free time returns `warnings: ["outside_shared_free_time"]` and still saves. A couple of one can't book (`not_paired`).
- **.ics** (`src/domain/calls/ics.ts`): one-time calls in UTC; weekly calls use `DTSTART;TZID=<booker zone>` + `RRULE:FREQ=WEEKLY` + a VTIMEZONE built from Luxon offsets (a UTC RRULE would drift off the booker's clock at DST). 15-min `VALARM`. TEXT values neutralise CR/LF/control chars; display names reject control chars (domain + `profiles_display_name_printable`). `validateIcs()` is used by unit and e2e tests.
- **Calendar feed:** `/api/calendar/<64-hex token>.ics`, excluded from the proxy. Only the SHA-256 is stored (`calendar_feeds`), the link is shown once; regenerating revokes the old one. Served through the anonymous security-definer `calendar_feed(token)` RPC with the publishable key (never the service role). Unknown tokens get an empty calendar. Cancelled calls stay in the feed for 30 days as `STATUS:CANCELLED`.
- **UI:** `/week` (painter: days as columns so it fits 390 px; rectangle drag with Pointer Events, autoscroll near the edges, keyboard Space/Shift+arrows; dry-run confirm via native `<dialog>`; `useUnsavedGuard`), `/calls`, booking sheet (`src/app/_components/booking-sheet.tsx`), Home `HomeBoard` (two weeks, "Next shared time", banner only when both are free now). Nav has four pills; on phones they take their own row.
- **PWA:** `src/app/manifest.ts`, icons rendered by `next/og` from the brand mark (`src/lib/brand-icon.tsx`, `/icons/*.png`, `apple-icon.tsx`), `public/sw.js` caches only static assets, icons and `/offline` (pages/APIs network-only), `InstallHint` remembers dismissal in localStorage. CSP unchanged (`manifest-src`/`worker-src 'self'` were already there).
- **E2E:** `setupCouple()` / `seedWeek()` / `sql()` in `e2e/helpers.ts` pair two users directly in the local DB (pairing itself is covered by `pairing.spec.ts`); seed.sql allowlists one pair per spec and project so specs run in parallel. `couple.spec.ts` is the two-user v1 story.

## Decisions & deviations (v1.1: dates, both clocks, call requests, richer Home)
- **Rolling windows:** the Home heatmap and the partner's week on /week show the 7 days starting *today* (pages "Next 7 days" / "7 days after"), with a month + range header (`windowLabel`) and a date on every row. `Heatmap` takes `weekStart` as one date (fixed weeks, /design-preview) or `{ viewer, partner }` (each person's today, computed on the server). The typical-week painter has no dates on purpose ("repeats every week").
- **Clock switch:** "My clock · Mexico" / "Ben's clock · Netherlands" with mascots; the choice is remembered in localStorage (`callmenow:clock`) by `HomeBoard`, which also orders the "Next shared time" rows by it.
- **Call requests** (`src/domain/requests/`, migration `20261204090000_call_requests.sql`): `requestCall`, `respondToCallRequest`, `cancelCallRequest`, `listCallRequests`. Security-definer RPCs because they return the *other partner's* email (only ever your own partner) and insert the call on the requester's behalf; change_log in the same transaction. Each request pins `requested_to` (RLS: only asker and asked can read; only `requested_to` can answer), so a later partner never sees old requests. Rate limit: 5 pending / 10 per day, serialized per user with an advisory lock; times must be finite and within a year. Expired = pending whose time passed (computed on read). Accepting books the call on the asker's clock as the asker's call.
- **Email:** `Mailer` port on `DomainContext`; `src/lib/mail` uses the Resend REST API when `RESEND_API_KEY` is set (send-only key, server-side only, idempotency key = request id), else Mailpit's send API (`MAILPIT_URL`, local + e2e). Email is best effort: the request is saved and shown in the app even when sending fails. Links use `https://callmenow.nohred.com` in production (never the Host header). HTML escapes every user value; notes and couple names reject control characters.
- **Home extras:** couple name (`renameCouple`, Settings) or "Ana & Ben" as the title, "together since" from `couples.created_at`, a greeting and day-part per clock, the "At a glance" tiles (next call countdown, shared hours in 7 days, calls in 7 days, next clock change via `nextClockChange` in `src/domain/time/clock-changes.ts`), "Coming up" (both people's exceptions), and the requests panel (also on /calls). The Home nav pill shows a badge with requests waiting (`RequestsBadge`, streamed).
- **E2E:** `request.spec.ts` (ask → Mailpit email → accept → both see the call → answer email). Playwright runs 4 workers and a 10 s expect timeout: two-person specs open two browsers each.
