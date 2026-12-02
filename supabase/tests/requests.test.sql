-- Call requests: request_call, respond_call_request, cancel_call_request and RLS.
-- Ana and Ben share couple 1; Cat is alone in couple 2. Run with: pnpm db:test
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(30);

insert into private.allowed_emails (email) values
  ('ana@example.test'), ('ben@example.test'), ('cat@example.test');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'ben@example.test'),
  ('00000000-0000-0000-0000-00000000000c', 'cat@example.test');
insert into public.couples (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'Ana & Ben'),
  ('10000000-0000-0000-0000-000000000002', 'Cat');
update public.profiles set couple_id = '10000000-0000-0000-0000-000000000001', display_name = initcap(display_name)
  where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
update public.profiles set couple_id = '10000000-0000-0000-0000-000000000002'
  where id = '00000000-0000-0000-0000-00000000000c';

-- ─── Schema ──────────────────────────────────────────────────────────────────

select has_table('public', 'call_requests', 'call_requests exists');
select ok((select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'call_requests'), 'call_requests has RLS');
select ok(not has_table_privilege('anon', 'public.call_requests', 'select'), 'anon cannot read requests');
select ok(not has_table_privilege('authenticated', 'public.call_requests', 'insert'), 'requests cannot be inserted directly');
select ok(not has_table_privilege('authenticated', 'public.call_requests', 'update'), 'requests cannot be updated directly');
select ok(not has_function_privilege('anon', 'public.request_call(timestamptz, integer, public.call_recurrence, text, text, public.change_source, jsonb)', 'execute'),
  'anon cannot request calls');

-- ─── Ana asks Ben ────────────────────────────────────────────────────────────

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select set_config('test.request', (
  select request_id::text || '|' || recipient_email || '|' || recipient_name || '|' || requester_name
  from public.request_call(now() + interval '2 days', 30, 'weekly', 'America/Mexico_City', '  Movie night?  ', 'ui', '{"time":"20:00"}')
), true);

select is(split_part(current_setting('test.request'), '|', 2), 'ben@example.test', 'request_call returns the partner''s email');
select is(split_part(current_setting('test.request'), '|', 3), 'Ben', 'request_call returns the partner''s name');
select is(split_part(current_setting('test.request'), '|', 4), 'Ana', 'request_call returns the requester''s name');
select is((select note from public.call_requests), 'Movie night?', 'the note is trimmed');
select is((select status::text from public.call_requests), 'pending', 'a new request is pending');
select is(
  (select input ->> 'requestId' from public.change_log where action = 'requestCall'),
  split_part(current_setting('test.request'), '|', 1),
  'request_call writes change_log'
);
select throws_ok(
  $$ select * from public.request_call(now() - interval '1 hour', 30, 'none', 'UTC', null, 'ui', '{}') $$,
  '22023', null, 'requests in the past are rejected'
);
select throws_ok(
  $$ select * from public.request_call(now() + interval '1 day', 20, 'none', 'UTC', null, 'ui', '{}') $$,
  '23514', null, 'only 15/30/45/60-minute requests'
);
select throws_ok(
  $$ select * from public.request_call('infinity', 30, 'none', 'UTC', null, 'ui', '{}') $$,
  '22023', null, 'requests more than a year ahead (or at infinity) are rejected'
);
select is((select requested_to::text from public.call_requests limit 1), '00000000-0000-0000-0000-00000000000b', 'a request records who was asked');
select throws_ok(
  format('select * from public.respond_call_request(%L, %L, %L, %L)', split_part(current_setting('test.request'), '|', 1), 'accept', 'ui', '{}'),
  'P0002', null, 'Ana cannot accept her own request'
);

-- Rate limit: at most 5 pending.
select public.request_call(now() + (n || ' days')::interval, 15, 'none', 'UTC', null, 'ui', '{}') from generate_series(3, 6) n;
select throws_ok(
  $$ select * from public.request_call(now() + interval '9 days', 15, 'none', 'UTC', null, 'ui', '{}') $$,
  '54000', null, 'no more than 5 pending requests'
);

-- ─── Cat sees nothing ────────────────────────────────────────────────────────

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is_empty($$ select 1 from public.call_requests $$, 'Cat cannot read couple 1''s requests');
select throws_ok(
  format('select * from public.respond_call_request(%L, %L, %L, %L)', split_part(current_setting('test.request'), '|', 1), 'accept', 'ui', '{}'),
  'P0002', null, 'Cat cannot answer couple 1''s request'
);
select throws_ok(
  $$ select * from public.request_call(now() + interval '1 day', 30, 'none', 'UTC', null, 'ui', '{}') $$,
  '42501', null, 'someone without a partner cannot request calls'
);

-- ─── Ben accepts ─────────────────────────────────────────────────────────────

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*) from public.call_requests), 5::bigint, 'Ben sees the requests made to him');

select set_config('test.answer', (
  select status::text || '|' || call_id::text || '|' || recipient_email || '|' || responder_name
  from public.respond_call_request(split_part(current_setting('test.request'), '|', 1)::uuid, 'accept', 'ui', '{}')
), true);

select is(split_part(current_setting('test.answer'), '|', 1), 'accepted', 'accepting marks the request');
select is(split_part(current_setting('test.answer'), '|', 3), 'ana@example.test', 'the answer goes back to Ana');
select results_eq(
  format($$ select recurrence::text, time_zone, created_by::text from public.calls where id = %L $$, split_part(current_setting('test.answer'), '|', 2)),
  $$ values ('weekly', 'America/Mexico_City', '00000000-0000-0000-0000-00000000000a') $$,
  'accepting books the call on Ana''s clock, as Ana''s call'
);
select is(
  (select call_id::text from public.call_requests where id = split_part(current_setting('test.request'), '|', 1)::uuid),
  split_part(current_setting('test.answer'), '|', 2),
  'the request links to the new call'
);
select throws_ok(
  format('select * from public.respond_call_request(%L, %L, %L, %L)', split_part(current_setting('test.request'), '|', 1), 'decline', 'ui', '{}'),
  '22023', null, 'an answered request cannot be answered again'
);
select throws_ok(
  format('select public.cancel_call_request(%L, %L, %L)',
    (select id from public.call_requests where status = 'pending' limit 1), 'ui', '{}'),
  'P0002', null, 'Ben cannot cancel Ana''s request'
);

-- ─── A new member of the couple can't see or answer old requests ───────────

reset role;
insert into private.allowed_emails (email) values ('eve@example.test');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000e', 'eve@example.test');
-- Simulate Ben leaving and Eve joining (bypassing the 2-member trigger is not needed: Ben leaves first).
update public.profiles set couple_id = null where id = '00000000-0000-0000-0000-00000000000b';
update public.profiles set couple_id = '10000000-0000-0000-0000-000000000001' where id = '00000000-0000-0000-0000-00000000000e';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', true);
select is_empty($$ select 1 from public.call_requests $$, 'a new partner cannot read requests made to the old one');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

-- ─── Ana cancels one ─────────────────────────────────────────────────────────

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok(
  format('select public.cancel_call_request(%L, %L, %L)',
    (select id from public.call_requests where status = 'pending' order by starts_at limit 1), 'ui', '{}'),
  'Ana can cancel her pending request'
);

select * from finish();
rollback;
