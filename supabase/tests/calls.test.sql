-- Calls RPCs and the calendar feed. Run with: pnpm db:test
-- Ana and Ben share couple 1; Cat is alone in couple 2; Dan has no couple.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(32);

insert into private.allowed_emails (email) values
  ('ana@example.test'), ('ben@example.test'), ('cat@example.test'), ('dan@example.test');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'ben@example.test'),
  ('00000000-0000-0000-0000-00000000000c', 'cat@example.test'),
  ('00000000-0000-0000-0000-00000000000d', 'dan@example.test');
insert into public.couples (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'Ana & Ben'),
  ('10000000-0000-0000-0000-000000000002', 'Cat');
update public.profiles set couple_id = '10000000-0000-0000-0000-000000000001', display_name = initcap(display_name)
  where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
update public.profiles set couple_id = '10000000-0000-0000-0000-000000000002'
  where id = '00000000-0000-0000-0000-00000000000c';
insert into public.calls (id, couple_id, starts_at, duration_min, created_by, time_zone) values
  ('20000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-000000000002', '2027-01-05T00:00:00Z', 30,
   '00000000-0000-0000-0000-00000000000c', 'UTC');

-- ─── Schema ──────────────────────────────────────────────────────────────────

select has_column('public', 'calls', 'time_zone', 'calls store the booker''s time zone');
select col_not_null('public', 'calls', 'time_zone', 'calls.time_zone is required');
select has_table('public', 'calendar_feeds', 'calendar_feeds exists');
select ok((select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'calendar_feeds'), 'calendar_feeds has RLS');
select throws_ok(
  $$ update public.calls set time_zone = 'Mars/Olympus' where id = '20000000-0000-0000-0000-00000000000c' $$,
  '23514', null, 'calls reject invalid time zones'
);
select ok(not has_function_privilege('anon', 'public.schedule_call(timestamptz, integer, public.call_recurrence, text, public.change_source, jsonb)', 'execute'),
  'anon cannot schedule calls');
select ok(not has_function_privilege('anon', 'public.regenerate_calendar_token(public.change_source)', 'execute'),
  'anon cannot create calendar links');
select ok(has_function_privilege('anon', 'public.calendar_feed(text)', 'execute'), 'anon can read a feed with its token');
select ok(not has_table_privilege('anon', 'public.calendar_feeds', 'select'), 'anon cannot read calendar_feeds');

-- ─── As Ana ──────────────────────────────────────────────────────────────────

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

create temp table booked on commit drop as
  select * from public.schedule_call('2027-03-21T19:00:00Z', 30, 'weekly', 'Europe/Amsterdam', 'ui', '{"time":"20:00"}');

select is((select couple_id from booked), '10000000-0000-0000-0000-000000000001'::uuid, 'schedule_call books for Ana''s couple');
select is((select created_by from booked), '00000000-0000-0000-0000-00000000000a'::uuid, 'schedule_call records the booker');
select is((select time_zone from booked), 'Europe/Amsterdam', 'schedule_call stores the zone');
select is(
  (select input ->> 'callId' from public.change_log where action = 'scheduleCall'),
  (select id::text from booked),
  'schedule_call logs the new call id'
);
select is((select count(*) from public.calls), 1::bigint, 'Ana sees only her couple''s calls');

select is(
  (select duration_min from public.update_call((select id from booked), 'rescheduleCall', 'assistant', '{}',
     new_starts_at => '2027-03-22T19:00:00Z', new_duration_min => 60)),
  60::smallint,
  'update_call reschedules'
);
select is((select recurrence::text from public.calls where id = (select id from booked)), 'weekly', 'fields not given stay as they are');
select is(
  (select source::text from public.change_log where action = 'rescheduleCall'),
  'assistant',
  'update_call logs the action and source'
);
select throws_ok(
  $$ select public.update_call('20000000-0000-0000-0000-00000000000c', 'cancelCall', 'ui', '{}', new_status => 'cancelled') $$,
  'P0002', null, 'Ana cannot cancel another couple''s call'
);
select throws_ok(
  $$ select public.update_call((select id from booked), 'deleteEverything', 'ui', '{}') $$,
  '22023', 'Unknown action.', 'update_call rejects unknown actions'
);

-- ─── Calendar feed ───────────────────────────────────────────────────────────

select set_config('test.token', public.regenerate_calendar_token('ui'), true);
select matches(current_setting('test.token'), '^[0-9a-f]{64}$', 'the token is 64 hex characters');
select is((select count(*) from public.change_log where action = 'regenerateCalendarFeed' and input = '{}'::jsonb), 1::bigint,
  'creating a link is logged without the token');
select is((select count(*) from public.calendar_feeds), 1::bigint, 'Ana sees her own link row');

reset role;
set local role anon;
select is(
  (select count(*) from public.calendar_feed(current_setting('test.token'))),
  1::bigint,
  'the feed returns the couple''s calls to anyone with the token'
);
select is((select partner_name from public.calendar_feed(current_setting('test.token'))), 'Ben', 'the feed knows the partner''s name');
select is_empty($$ select * from public.calendar_feed(repeat('0', 64)) $$, 'a wrong token returns nothing');
select is_empty($$ select * from public.calendar_feed('not-a-token') $$, 'a malformed token returns nothing');

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('test.token2', public.regenerate_calendar_token('ui'), true);
reset role;
set local role anon;
select is_empty($$ select * from public.calendar_feed(current_setting('test.token')) $$, 'regenerating revokes the old link');
select is((select count(*) from public.calendar_feed(current_setting('test.token2'))), 1::bigint, 'the new link works');

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is(
  (select status::text from public.update_call((select id from booked), 'cancelCall', 'ui', '{}', new_status => 'cancelled')),
  'cancelled',
  'update_call cancels'
);

-- ─── Others ──────────────────────────────────────────────────────────────────

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select throws_ok(
  $$ select public.schedule_call('2027-03-21T19:00:00Z', 30, 'none', 'UTC', 'ui', '{}') $$,
  '42501', 'Pair up with your partner first.', 'a couple of one cannot book calls'
);
select is_empty($$ select 1 from public.calendar_feeds $$, 'Cat cannot see Ana''s link');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select throws_ok(
  $$ select public.schedule_call('2027-03-21T19:00:00Z', 30, 'none', 'UTC', 'ui', '{}') $$,
  '42501', 'Pair up with your partner first.', 'someone without a couple cannot book calls'
);

select * from finish();
rollback;
