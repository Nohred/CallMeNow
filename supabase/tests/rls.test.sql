-- RLS and integrity tests. Run with: pnpm db:test
-- Ana and Ben share couple 1; Cat is in couple 2. Everything rolls back at the end.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(31);

-- ─── Fixtures (as the postgres superuser, bypassing RLS) ──────────────────────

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

update public.profiles set couple_id = '10000000-0000-0000-0000-000000000001'
  where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
update public.profiles set couple_id = '10000000-0000-0000-0000-000000000002'
  where id = '00000000-0000-0000-0000-00000000000c';

insert into public.availability_rules (user_id, weekday, start_min, end_min, status) values
  ('00000000-0000-0000-0000-00000000000a', 0, 540, 1080, 'busy'),
  ('00000000-0000-0000-0000-00000000000b', 0, 1080, 1320, 'free'),
  ('00000000-0000-0000-0000-00000000000c', 0, 0, 1440, 'free');

insert into public.calls (couple_id, starts_at, duration_min, created_by, time_zone) values
  ('10000000-0000-0000-0000-000000000001', '2027-01-05T00:00:00Z', 60, '00000000-0000-0000-0000-00000000000a', 'UTC');

insert into public.invites (couple_id, code_hash, created_by) values
  ('10000000-0000-0000-0000-000000000002', sha256('cat-invite'::bytea), '00000000-0000-0000-0000-00000000000c');

-- ─── Schema-wide guarantees ──────────────────────────────────────────────────

select is(
  (select count(*) from pg_tables where schemaname = 'public' and not rowsecurity),
  0::bigint,
  'RLS is enabled on every table in public'
);

select ok(
  (select bool_and(display_name is not null) from public.profiles),
  'a profile is created for every new auth user'
);

select throws_ok(
  $$ update public.profiles set couple_id = '10000000-0000-0000-0000-000000000001'
     where id = '00000000-0000-0000-0000-00000000000d' $$,
  '23514',
  'A couple can have at most 2 members.',
  'a third member cannot join a couple'
);

select throws_ok(
  $$ update public.profiles set timezone = 'UTC+3' where id = '00000000-0000-0000-0000-00000000000a' $$,
  '23514',
  null,
  'profiles reject non-IANA time zones'
);

select throws_ok(
  $$ insert into public.availability_rules (user_id, weekday, start_min, end_min, status)
     values ('00000000-0000-0000-0000-00000000000a', 0, 600, 700, 'free') $$,
  '23P01',
  null,
  'overlapping weekly rules are rejected'
);

select throws_ok(
  $$ insert into public.availability_rules (user_id, weekday, start_min, end_min, status)
     values ('00000000-0000-0000-0000-00000000000a', 1, 600, 1500, 'free') $$,
  '23514',
  null,
  'rule minutes must stay within 0–1440'
);

-- ─── As Ana (couple 1) ───────────────────────────────────────────────────────

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select results_eq(
  $$ select display_name from public.profiles order by display_name $$,
  array['ana', 'ben'],
  'Ana sees her own and her partner''s profile only'
);

select results_eq(
  $$ select name from public.couples $$,
  array['Ana & Ben'],
  'Ana sees only her couple'
);

select is(
  (select count(*) from public.availability_rules),
  2::bigint,
  'Ana sees her own and Ben''s rules, not Cat''s'
);

select is(
  (select count(*) from public.calls),
  1::bigint,
  'Ana sees her couple''s call'
);

select is_empty(
  $$ select 1 from public.invites $$,
  'Ana cannot see another couple''s invites'
);

select is_empty(
  $$ update public.availability_rules set status = 'busy'
     where user_id = '00000000-0000-0000-0000-00000000000b' returning 1 $$,
  'Ana cannot change Ben''s rules'
);

select is_empty(
  $$ delete from public.availability_rules
     where user_id = '00000000-0000-0000-0000-00000000000b' returning 1 $$,
  'Ana cannot delete Ben''s rules'
);

select throws_ok(
  $$ insert into public.availability_rules (user_id, weekday, start_min, end_min, status)
     values ('00000000-0000-0000-0000-00000000000b', 2, 0, 60, 'free') $$,
  '42501',
  null,
  'Ana cannot add rules for Ben'
);

select lives_ok(
  $$ insert into public.availability_rules (weekday, start_min, end_min, status)
     values (2, 0, 60, 'free') $$,
  'Ana can add her own rule (user_id defaults to her)'
);

select lives_ok(
  $$ update public.profiles set timezone = 'Europe/Amsterdam'
     where id = '00000000-0000-0000-0000-00000000000a' $$,
  'Ana can change her own time zone'
);

select throws_ok(
  $$ update public.profiles set couple_id = '10000000-0000-0000-0000-000000000002'
     where id = '00000000-0000-0000-0000-00000000000a' $$,
  '42501',
  null,
  'Ana cannot move herself to another couple directly'
);

select throws_ok(
  $$ insert into public.couples (name) values ('New') $$,
  '42501',
  null,
  'couples cannot be created directly (phase 2 RPC only)'
);

select lives_ok(
  $$ insert into public.calls (couple_id, starts_at, duration_min, time_zone)
     values ('10000000-0000-0000-0000-000000000001', '2027-01-12T00:00:00Z', 30, 'UTC') $$,
  'Ana can schedule a call for her couple'
);

select lives_ok(
  $$ insert into public.change_log (action, input, source)
     values ('setWeeklyAvailability', '{}', 'ui') $$,
  'Ana can append to her change log'
);

select throws_ok(
  $$ delete from public.change_log $$,
  '42501',
  null,
  'the change log is append-only'
);

-- ─── As Cat (couple 2) ───────────────────────────────────────────────────────

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);

select results_eq(
  $$ select display_name from public.profiles $$,
  array['cat'],
  'Cat sees only her own profile'
);

select results_eq(
  $$ select user_id from public.availability_rules $$,
  array['00000000-0000-0000-0000-00000000000c'::uuid],
  'Cat cannot read couple 1''s rules'
);

select is_empty($$ select 1 from public.calls $$, 'Cat cannot read couple 1''s calls');
select is_empty($$ select 1 from public.change_log $$, 'Cat cannot read Ana''s change log');

select throws_ok(
  $$ insert into public.calls (couple_id, starts_at, duration_min, time_zone)
     values ('10000000-0000-0000-0000-000000000001', '2027-01-05T00:00:00Z', 30, 'UTC') $$,
  '42501',
  null,
  'Cat cannot schedule a call for couple 1'
);

select throws_ok(
  $$ insert into public.invites (couple_id, code_hash)
     values ('10000000-0000-0000-0000-000000000001', sha256('x'::bytea)) $$,
  '42501',
  null,
  'Cat cannot create an invite for couple 1'
);

select throws_ok(
  $$ insert into public.invites (couple_id, code_hash)
     values ('10000000-0000-0000-0000-000000000002', sha256('x'::bytea)) $$,
  '42501',
  null,
  'invites cannot be inserted directly, even for your own couple (create_invite() only)'
);

-- ─── As Dan (no couple yet) ──────────────────────────────────────────────────

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);

select results_eq(
  $$ select display_name from public.profiles $$,
  array['dan'],
  'a user without a couple sees only their own profile'
);

-- ─── As anon ─────────────────────────────────────────────────────────────────

select set_config('request.jwt.claims', '', true);
set local role anon;

select throws_ok(
  $$ select * from public.profiles $$,
  '42501',
  null,
  'anon cannot read profiles'
);

select lives_ok(
  $$ select public.keepalive() $$,
  'anon can call keepalive()'
);

select * from finish();
rollback;
