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
- **Domain API shape:** `expandWeeklyAvailability` and `findCommonFreeSlots` take `schedule` / `viewer` / `partner` objects (`timeZone`, `weeklyRules`, `overrides`) and return UTC plus each person's local span. They are called through `runDomainFunction()`, which validates input and output. Write functions are not implemented yet.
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
