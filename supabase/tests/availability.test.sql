-- Availability RPCs (weekly rules and date exceptions). Run with: pnpm db:test
-- Ana and Ben share couple 1; Cat is in couple 2. Everything rolls back at the end.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(20);

insert into private.allowed_emails (email) values
  ('ana@example.test'), ('ben@example.test'), ('cat@example.test');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'ben@example.test'),
  ('00000000-0000-0000-0000-00000000000c', 'cat@example.test');
insert into public.couples (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'Ana & Ben'),
  ('10000000-0000-0000-0000-000000000002', 'Cat');
update public.profiles set couple_id = '10000000-0000-0000-0000-000000000001'
  where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
update public.profiles set couple_id = '10000000-0000-0000-0000-000000000002'
  where id = '00000000-0000-0000-0000-00000000000c';

insert into public.availability_rules (user_id, weekday, start_min, end_min, status) values
  ('00000000-0000-0000-0000-00000000000b', 0, 0, 1440, 'free');
insert into public.availability_overrides (user_id, date, start_min, end_min, status) values
  ('00000000-0000-0000-0000-00000000000b', '2027-03-28', 0, 1440, 'busy'),
  ('00000000-0000-0000-0000-00000000000c', '2027-03-28', 0, 1440, 'busy');

select has_function('public', 'replace_day_overrides', array['date', 'jsonb', 'change_source', 'jsonb']);
select has_function('public', 'clear_availability', array['text', 'date', 'date', 'change_source', 'jsonb']);
select ok(
  not has_function_privilege('anon', 'public.replace_day_overrides(date, jsonb, public.change_source, jsonb)', 'execute'),
  'anon cannot call replace_day_overrides'
);
select ok(
  not has_function_privilege('anon', 'public.clear_availability(text, date, date, public.change_source, jsonb)', 'execute'),
  'anon cannot call clear_availability'
);

-- ─── As Ana ──────────────────────────────────────────────────────────────────

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select is(
  public.replace_weekly_rules(
    '[{"weekday":0,"start_min":0,"end_min":540,"status":"free"},{"weekday":0,"start_min":540,"end_min":1440,"status":"busy"}]',
    'ui', '{"rules":[]}'),
  2,
  'replace_weekly_rules inserts Ana''s rules'
);
select is(
  (select count(*) from public.change_log where action = 'setWeeklyAvailability'),
  1::bigint,
  'replace_weekly_rules appends one change_log row'
);
select is(
  (select count(*) from public.availability_rules where user_id = '00000000-0000-0000-0000-00000000000b'),
  1::bigint,
  'replace_weekly_rules leaves Ben''s rules alone'
);

select is(
  public.replace_day_overrides('2027-03-28',
    '[{"start_min":0,"end_min":600,"status":"sleep","note":"Trip"},{"start_min":600,"end_min":1440,"status":"busy","note":"Trip"}]',
    'assistant', '{"date":"2027-03-28"}'),
  2,
  'replace_day_overrides inserts Ana''s blocks'
);
select is(
  public.replace_day_overrides('2027-03-28', '[{"start_min":0,"end_min":1440,"status":"busy","note":null}]', 'ui', '{}'),
  1,
  'replace_day_overrides replaces the earlier blocks on that date'
);
select is(
  (select count(*) from public.availability_overrides
    where user_id = '00000000-0000-0000-0000-00000000000a' and date = '2027-03-28'),
  1::bigint,
  'only the new block remains on that date'
);
select is(
  (select source::text from public.change_log where action = 'addAvailabilityOverride' order by id limit 1),
  'assistant',
  'replace_day_overrides logs the source'
);
select is(
  (select count(*) from public.availability_overrides where date = '2027-03-28'),
  2::bigint,
  'Ana sees her own and Ben''s exception, not Cat''s'
);
select throws_ok(
  $$ select public.replace_day_overrides('2027-03-29',
       '[{"start_min":0,"end_min":600,"status":"busy"},{"start_min":500,"end_min":700,"status":"free"}]', 'ui', '{}') $$,
  '23P01',
  null,
  'overlapping exception blocks are rejected'
);

select is(
  public.clear_availability('exceptions', '2027-03-01', '2027-03-31', 'ui', '{}'),
  1,
  'clear_availability removes Ana''s exceptions in range'
);
select is(
  (select count(*) from public.availability_overrides where user_id = '00000000-0000-0000-0000-00000000000b'),
  1::bigint,
  'clear_availability leaves Ben''s exceptions alone'
);
select is(
  public.clear_availability('exceptions', '2027-03-01', '2027-03-31', 'ui', '{}'),
  0,
  'clearing again removes nothing'
);
select is(
  (select count(*) from public.change_log where action = 'clearAvailability'),
  1::bigint,
  'a no-op clear is not logged'
);
select is(
  public.clear_availability('typicalWeek', null, null, 'ui', '{}'),
  2,
  'clear_availability erases Ana''s typical week'
);
select throws_ok(
  $$ select public.clear_availability('everything', null, null, 'ui', '{}') $$,
  '22023',
  'Unknown scope.',
  'unknown scopes are rejected'
);

-- ─── Signed out ──────────────────────────────────────────────────────────────

select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok(
  $$ select public.replace_day_overrides('2027-03-28', '[]', 'ui', '{}') $$,
  '42501',
  'You are not signed in.',
  'replace_day_overrides needs a user'
);

select * from finish();
rollback;
