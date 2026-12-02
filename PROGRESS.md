# v1 progress

Plan: ~/.claude/plans/pasted-content-id-d68d-finish-curried-platypus-of-508328fd-c65a-466e-b917-379867e3db8f.md
(decided: stay on Vercel; weekly calls are edited/cancelled as a whole series; the calendar feed token is shown once and only its hash is stored)

## Done (local commit, not pushed)
- A/B domain: `src/domain/availability/` (grid helpers, getMyAvailability, setWeeklyAvailability,
  addAvailabilityOverride, clearAvailability) + unit tests; registered in registry.
- Migration `20261203090000_exceptions.sql` (replace_day_overrides, clear_availability) + pgTAP
  `supabase/tests/availability.test.sql`. NOT applied to the hosted project.
- Supabase store `src/lib/supabase/availability-store.ts`, wired in `src/lib/auth.ts`.
- UI: `/week` (painter with drag/tap/keyboard + autoscroll, shortcuts, dry-run confirm dialog,
  unsaved guard, exceptions, partner week on my clock). Nav now has Home / My week / Calls / Settings.
- E2E fixtures: `setupCouple`, `seedWeek`, `sql` in e2e/helpers.ts; seed.sql has per-spec emails.

- C: Home shows real data (both weeks + exceptions, 14 days, This week / Next week, Your time / partner's time),
  "Next shared time" (findCommonFreeSlots, ≥30 min, both clocks, Book), banner only when both free now,
  empty state names who still has to paint.
- D: migration `20261203120000_calls_and_calendar.sql` (calls.time_zone, schedule_call, update_call,
  calendar_feeds, regenerate_calendar_token, calendar_feed) + pgTAP `calls.test.sql`; domain
  `src/domain/calls/` (occurrences with DST, scheduleCall/rescheduleCall/cancelCall/listUpcomingCalls,
  getCalendarFeed/regenerateCalendarFeed, ics builder + validator); booking sheet; `/calls`;
  `/calls/[id]/ics`; `/api/calendar/<token>.ics`; Settings "Calendar subscription".
- E2E: week.spec.ts, couple.spec.ts (two users end to end) pass at 390 and 1280; full suite 29/29.

- E: manifest, next/og icons, iOS meta, app-shell service worker + /offline, install hint; pwa.spec.ts.
- Security review fix: .ics escaping (CR/LF, control chars, ';'), display names without control chars.
- Docs: CLAUDE.md (v1 decisions), SPEC.md (v1 done), README.

## Next (needs the user)
1. Apply the 2 new migrations to the hosted Supabase project, in order:
   20261203090000_exceptions, 20261203120000_calls_and_calendar (`pnpm exec supabase db push`).
   (`db push --dry-run` first to list them.)
2. Push main → watch the Vercel deployment → verify production at 390 px
   (sign-in needs the user's email code): My week, Home heatmap, Calls, .ics download, feed.
3. Test together on real phones (list in the final summary).

## Open questions / waiting for the user
- Approve applying the new migrations to the hosted Supabase project (`supabase db push`).
- Push to main only after the migrations are live (the new code needs them).
