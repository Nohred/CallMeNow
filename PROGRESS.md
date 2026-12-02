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

## v1.1 (2 Dec 2026)
- Dated, rolling 7-day windows with month headers; clearer "My clock / Ben's clock" switch (remembered).
- Call requests by email: ask from the heatmap, "Next shared time" or Calls; partner accepts/declines on Home.
- Richer Home: couple name, greeting, day part, at-a-glance tiles, coming up, requests panel + nav badge.
- Migration `20261204090000_call_requests.sql` + pgTAP `requests.test.sql`; e2e `request.spec.ts`.

## Deployed (2 Dec 2026)
- RESEND_API_KEY (send-only, mail.nohred.com) set on Vercel; migration 20261204090000_call_requests applied;
  commit 8acd220 live on callmenow.nohred.com.

## Next (needs the user)
1. Try a real request between both phones: the email arrives, Accept books the call, the asker gets the answer email.
2. Optional: set a couple name in Settings.
