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

## Next
1. `e2e/week.spec.ts`: last runs failed only on console errors = 404 from the nav prefetching `/calls`
   (doesn't exist yet). Goes away once milestone D adds `/calls`. Re-run both projects.
2. Milestone C (Home with real data), D (calls, ics, feed), E (PWA), docs, push + deploy.

## Open questions / waiting for the user
- Approve applying the new migrations to the hosted Supabase project (`supabase db push`).
- Push to main only after the migrations are live (the new code needs them).
