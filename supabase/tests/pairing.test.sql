-- Phase 2: closed sign-up, pairing RPCs, account deletion, atomic weekly rules.
-- Run with: pnpm db:test. Everything rolls back at the end.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(39);

-- Ana starts a couple and invites Ben. Cat has her own couple. Dan stays single.
insert into private.allowed_emails (email) values
  ('ana@example.test'), ('ben@example.test'), ('cat@example.test'),
  ('dan@example.test'), ('eve@example.test');

-- ─── Closed sign-up ──────────────────────────────────────────────────────────

select throws_ok(
  $$ insert into auth.users (id, email)
     values ('00000000-0000-0000-0000-0000000000ff', 'stranger@example.test') $$,
  '42501',
  'Sign-up is closed for this email address.',
  'an email that is not allowlisted cannot sign up'
);

select throws_ok(
  $$ insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000fe') $$,
  '42501',
  'Sign-up is closed for this email address.',
  'a user without an email cannot sign up'
);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'ben@example.test'),
  ('00000000-0000-0000-0000-00000000000c', 'cat@example.test'),
  ('00000000-0000-0000-0000-00000000000d', 'dan@example.test');

select lives_ok(
  $$ insert into auth.users (id, email, encrypted_password)
     values ('00000000-0000-0000-0000-00000000000e', 'Eve@Example.TEST', 'attacker-known-hash') $$,
  'allowlist matching ignores case'
);

select ok(
  (select encrypted_password <> 'attacker-known-hash' and encrypted_password like '$2%'
   from auth.users where id = '00000000-0000-0000-0000-00000000000e'),
  'a password sent at sign-up is replaced with a random one right away'
);

update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-00000000000e';

select ok(
  (select encrypted_password <> 'attacker-known-hash' and encrypted_password like '$2%'
   from auth.users where id = '00000000-0000-0000-0000-00000000000e'),
  'confirming an email replaces any password set before confirmation with a random one'
);

select set_config('test.eve_hash',
  (select encrypted_password from auth.users where id = '00000000-0000-0000-0000-00000000000e'), true);
update auth.users set email_confirmed_at = now() + interval '1 second'
  where id = '00000000-0000-0000-0000-00000000000e';

select is(
  (select encrypted_password::text from auth.users where id = '00000000-0000-0000-0000-00000000000e'),
  current_setting('test.eve_hash'),
  'an already confirmed user keeps their password hash'
);

-- ─── As Ana: start a couple and invite ───────────────────────────────────────

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select throws_ok(
  $$ select * from public.create_invite() $$,
  'P0001',
  'Start a couple before inviting someone.',
  'a user without a couple cannot create an invite'
);

select lives_ok($$ select public.create_couple('  Ana & Ben  ') $$, 'Ana can start a couple');

select isnt(
  (select couple_id from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  null,
  'starting a couple makes Ana its first member'
);

select is((select name from public.couples), 'Ana & Ben', 'the couple name is trimmed');

select throws_ok(
  $$ select public.create_couple() $$,
  'P0001',
  'You are already part of a couple.',
  'Ana cannot start a second couple'
);

select set_config('test.ana_couple',
  (select couple_id::text from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), true);
select set_config('test.first_code', (select code from public.create_invite()), true);
select set_config('test.code', (select code from public.create_invite()), true);

select matches(
  current_setting('test.code'),
  '^[0-9ABCDEFGHJKMNPQRSTVWXYZ]{26}$',
  'invite codes are 26 Crockford base32 characters (130 random bits)'
);

select ok(
  (select expires_at between now() + interval '23 hours 59 minutes' and now() + interval '24 hours'
   from public.invites where used_at is null),
  'invites expire after 24 hours'
);

select is(
  (select code_hash from public.invites where used_at is null),
  sha256(convert_to(current_setting('test.code'), 'UTF8')),
  'only the SHA-256 of the code is stored'
);

select hasnt_column('public', 'invites', 'code', 'invites have no plain-text code column');

select is(
  (select count(*) from public.invites),
  1::bigint,
  'a new invite revokes the previous unused one'
);

-- ─── As Ben: redeem ──────────────────────────────────────────────────────────

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);

select is_empty($$ select 1 from public.invites $$, 'Ben cannot list Ana''s invites before joining');

select throws_ok(
  $$ select public.redeem_invite('NOT-A-REAL-CODE') $$,
  'P0001',
  'This invite code is not valid. It may have been used or expired.',
  'an unknown code is rejected'
);

select throws_ok(
  format($$ select public.redeem_invite(%L) $$, current_setting('test.first_code')),
  'P0001',
  'This invite code is not valid. It may have been used or expired.',
  'a revoked code is rejected'
);

select is(
  public.redeem_invite(
    lower(regexp_replace(current_setting('test.code'), '(.{4})', '\1-', 'g'))
  ),
  current_setting('test.ana_couple')::uuid,
  'Ben joins Ana''s couple with the code, typed in lower case with dashes'
);

select results_eq(
  $$ select display_name from public.profiles order by display_name $$,
  array['ana', 'ben'],
  'after joining, Ben sees Ana''s profile'
);

select throws_ok(
  format($$ select public.redeem_invite(%L) $$, current_setting('test.code')),
  'P0001',
  'You are already part of a couple.',
  'Ben cannot redeem again'
);

-- ─── Codes are single use, and couples stay at two ───────────────────────────

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);

select throws_ok(
  format($$ select public.redeem_invite(%L) $$, current_setting('test.code')),
  'P0001',
  'This invite code is not valid. It may have been used or expired.',
  'a used code cannot be redeemed by someone else'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select throws_ok(
  $$ select * from public.create_invite() $$,
  'P0001',
  'Your couple already has two members.',
  'a full couple cannot create invites'
);

-- An invite that slipped in before the couple filled up (inserted as postgres).
reset role;
insert into public.invites (couple_id, code_hash, created_by)
select couple_id, sha256(convert_to('XYZ123ABC', 'UTF8')), id
from public.profiles where id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);

select throws_ok(
  $$ select public.redeem_invite('xyz-123-abc') $$,
  'P0001',
  'This couple already has two members.',
  'a leftover invite cannot add a third member'
);

-- ─── Expiry ──────────────────────────────────────────────────────────────────

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select public.create_couple();
select set_config('test.cat_code', (select code from public.create_invite()), true);

reset role;
update public.invites
set created_at = now() - interval '25 hours', expires_at = now() - interval '1 hour'
where code_hash = sha256(convert_to(current_setting('test.cat_code'), 'UTF8'));
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);

select throws_ok(
  format($$ select public.redeem_invite(%L) $$, current_setting('test.cat_code')),
  'P0001',
  'This invite code is not valid. It may have been used or expired.',
  'an expired code is rejected'
);

select is(
  (select couple_id from public.profiles where id = '00000000-0000-0000-0000-00000000000d'),
  null,
  'failed redemptions leave Dan without a couple'
);

-- ─── replace_weekly_rules (as Ben) ───────────────────────────────────────────

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);

select is(
  public.replace_weekly_rules(
    '[{"weekday":0,"start_min":540,"end_min":1080,"status":"busy"},
      {"weekday":6,"start_min":1380,"end_min":1440,"status":"sleep"}]',
    'ui',
    '{"weeklyRules":[]}'
  ),
  2,
  'replace_weekly_rules inserts the new rules and returns how many'
);

select is(
  public.replace_weekly_rules('[{"weekday":2,"start_min":0,"end_min":60,"status":"free"}]', 'assistant', '{}'),
  1,
  'a second call replaces the week instead of adding to it'
);

select results_eq(
  $$ select weekday::int, start_min::int, status::text from public.availability_rules
     where user_id = '00000000-0000-0000-0000-00000000000b' $$,
  $$ values (2, 0, 'free') $$,
  'only the latest week remains'
);

select results_eq(
  $$ select action, source::text from public.change_log order by id $$,
  $$ values ('setWeeklyAvailability', 'ui'), ('setWeeklyAvailability', 'assistant') $$,
  'each replacement appends one change_log entry with its source'
);

select throws_ok(
  $$ select public.replace_weekly_rules(
       '[{"weekday":1,"start_min":0,"end_min":600,"status":"free"},
         {"weekday":1,"start_min":540,"end_min":700,"status":"busy"}]', 'ui', '{}') $$,
  '23P01',
  null,
  'overlapping rules are rejected'
);

select is(
  (select count(*) from public.availability_rules where user_id = '00000000-0000-0000-0000-00000000000b'),
  1::bigint,
  'a rejected replacement leaves the previous week untouched'
);

-- ─── Delete my account ───────────────────────────────────────────────────────

select lives_ok($$ select public.delete_my_account() $$, 'Ben can delete his account');

reset role;

select is(
  (select count(*) from auth.users where id = '00000000-0000-0000-0000-00000000000b'),
  0::bigint,
  'Ben''s auth user is gone'
);

select is(
  (select count(*) from public.availability_rules where user_id = '00000000-0000-0000-0000-00000000000b')
  + (select count(*) from public.change_log where user_id = '00000000-0000-0000-0000-00000000000b')
  + (select count(*) from public.profiles where id = '00000000-0000-0000-0000-00000000000b'),
  0::bigint,
  'Ben''s profile, rules and change log are deleted with him'
);

select is(
  (select count(*) from public.couples c
   join public.profiles p on p.couple_id = c.id
   where p.id = '00000000-0000-0000-0000-00000000000a'),
  1::bigint,
  'Ana keeps her account and the couple'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select public.delete_my_account();
reset role;

select is(
  (select count(*) from public.couples where name = 'Ana & Ben'),
  0::bigint,
  'when the last member leaves, the couple is deleted too'
);

-- ─── Anonymous callers ───────────────────────────────────────────────────────

set local role anon;
select set_config('request.jwt.claims', '', true);

select throws_ok(
  $$ select public.redeem_invite('anything') $$,
  '42501',
  null,
  'anon cannot call the pairing functions'
);

select * from finish();
rollback;
