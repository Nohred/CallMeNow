-- CallMeNow · phase 2: accounts and pairing
--
-- 1. Closed sign-up: only allowlisted emails can create an account, and a
--    password set before the owner confirms their email stops working.
-- 2. Pairing RPCs: create_couple, create_invite, redeem_invite.
-- 3. delete_my_account: removes the caller and everything they own.
-- 4. replace_weekly_rules: atomic "set my typical week" + change_log entry.
--
-- RPC errors carry a stable machine code in HINT (e.g. 'invite_invalid') so the
-- app can show a friendly message without parsing English text.

-- ─── 1. Closed sign-up ───────────────────────────────────────────────────────

-- The two people allowed to have an account. Not exposed through the API
-- (private schema, no grants); managed with SQL by the project owner:
--   insert into private.allowed_emails (email) values ('someone@example.com');
create table private.allowed_emails (
  email text primary key check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+$'),
  created_at timestamptz not null default now()
);
comment on table private.allowed_emails is
  'Emails allowed to create an account. Everyone else is rejected at sign-up.';
alter table private.allowed_emails enable row level security;
revoke all on private.allowed_emails from public, anon, authenticated;

-- Runs inside GoTrue's insert into auth.users (as supabase_auth_admin). A raised
-- exception aborts the sign-up; existing users are unaffected.
create function private.guard_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null
    or not exists (select 1 from private.allowed_emails where email = lower(new.email)) then
    raise exception 'Sign-up is closed for this email address.'
      using errcode = '42501', hint = 'signup_closed';
  end if;
  return new;
end;
$$;

-- Passwordless by design. GoTrue gives every OTP sign-up a random password, so
-- passwords cannot simply be forbidden. The risk is pre-registration: someone
-- signs up with a password for an allowlisted email before its owner does.
-- With email confirmation on, that account cannot sign in until the email is
-- confirmed, which only the owner can do (by typing the emailed code). At that
-- moment the password is replaced by a random one that nobody knows.
create function private.rotate_password_on_confirm()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    new.encrypted_password := extensions.crypt(
      encode(extensions.gen_random_bytes(32), 'hex'),
      extensions.gen_salt('bf')
    );
  end if;
  return new;
end;
$$;

revoke all on function private.guard_new_auth_user() from public;
revoke all on function private.rotate_password_on_confirm() from public;

create trigger guard_new_auth_user
  before insert on auth.users
  for each row execute function private.guard_new_auth_user();

create trigger rotate_password_on_confirm
  before update of email_confirmed_at on auth.users
  for each row execute function private.rotate_password_on_confirm();

-- ─── 2. Pairing ──────────────────────────────────────────────────────────────

-- Invites are only created through create_invite(), so every code is random.
revoke insert on public.invites from authenticated;

-- Invite codes: 26 Crockford base32 characters = 130 random bits. The user types
-- or pastes them; separators, case and the look-alikes O/I/L are forgiven.
create function private.normalize_invite_code(raw text)
returns text
language sql
immutable
set search_path = ''
as $$
  select translate(upper(regexp_replace(coalesce(raw, ''), '[^0-9A-Za-z]', '', 'g')), 'OIL', '011')
$$;

create function private.hash_invite_code(code text)
returns bytea
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.sha256(convert_to(private.normalize_invite_code(code), 'UTF8'))
$$;

create function private.random_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  bytes bytea := extensions.gen_random_bytes(17);  -- 136 bits; 130 are used
  code text := '';
  idx integer;
begin
  for i in 0..25 loop
    idx := 0;
    for j in 0..4 loop
      idx := idx * 2 + get_bit(bytes, i * 5 + j);
    end loop;
    code := code || substr(alphabet, idx + 1, 1);
  end loop;
  return code;
end;
$$;

revoke all on function private.normalize_invite_code(text) from public;
revoke all on function private.hash_invite_code(text) from public;
revoke all on function private.random_invite_code() from public;

-- The caller starts a new couple and becomes its first member.
create function public.create_couple(couple_name text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  current_couple uuid;
  new_couple uuid;
begin
  if uid is null then
    raise exception 'You are not signed in.' using errcode = '42501', hint = 'not_signed_in';
  end if;

  select couple_id into current_couple from public.profiles where id = uid for update;
  if not found then
    raise exception 'Your profile is missing.' using errcode = 'P0002', hint = 'no_profile';
  end if;
  if current_couple is not null then
    raise exception 'You are already part of a couple.' using errcode = 'P0001', hint = 'already_paired';
  end if;

  insert into public.couples (name)
  values (nullif(left(trim(couple_name), 80), ''))
  returning id into new_couple;

  update public.profiles set couple_id = new_couple where id = uid;
  return new_couple;
end;
$$;

-- A fresh single-use code for the caller's couple, valid for 24 hours.
-- Any earlier unused code of the couple is revoked, so at most one is live.
-- The plain code is returned exactly once; only its hash is stored.
create function public.create_invite()
returns table (code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  my_couple uuid;
  members integer;
  new_code text;
  new_expiry timestamptz;
begin
  if uid is null then
    raise exception 'You are not signed in.' using errcode = '42501', hint = 'not_signed_in';
  end if;

  select p.couple_id into my_couple from public.profiles p where p.id = uid;
  if my_couple is null then
    raise exception 'Start a couple before inviting someone.' using errcode = 'P0001', hint = 'no_couple';
  end if;

  perform 1 from public.couples c where c.id = my_couple for update;
  select count(*) into members from public.profiles p where p.couple_id = my_couple;
  if members >= 2 then
    raise exception 'Your couple already has two members.' using errcode = 'P0001', hint = 'couple_full';
  end if;

  delete from public.invites i where i.couple_id = my_couple and i.used_at is null;

  new_code := private.random_invite_code();
  insert into public.invites (couple_id, code_hash, created_by)
  values (my_couple, private.hash_invite_code(new_code), uid)
  returning invites.expires_at into new_expiry;

  return query select new_code, new_expiry;
end;
$$;

-- The caller joins the couple behind a valid, unused, unexpired code.
create function public.redeem_invite(invite_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  current_couple uuid;
  invite record;
begin
  if uid is null then
    raise exception 'You are not signed in.' using errcode = '42501', hint = 'not_signed_in';
  end if;

  select couple_id into current_couple from public.profiles where id = uid for update;
  if not found then
    raise exception 'Your profile is missing.' using errcode = 'P0002', hint = 'no_profile';
  end if;
  if current_couple is not null then
    raise exception 'You are already part of a couple.' using errcode = 'P0001', hint = 'already_paired';
  end if;

  select i.id, i.couple_id, i.used_at, i.expires_at into invite
  from public.invites i
  where i.code_hash = private.hash_invite_code(invite_code)
  for update;

  -- One message for unknown, used and expired codes: no oracle for guessing.
  if not found or invite.used_at is not null or invite.expires_at <= now() then
    raise exception 'This invite code is not valid. It may have been used or expired.'
      using errcode = 'P0001', hint = 'invite_invalid';
  end if;

  begin
    update public.profiles set couple_id = invite.couple_id where id = uid;
  exception when check_violation then
    raise exception 'This couple already has two members.' using errcode = 'P0001', hint = 'couple_full';
  end;

  update public.invites set used_at = now(), used_by = uid where id = invite.id;
  return invite.couple_id;
end;
$$;

-- ─── 3. Delete my account ────────────────────────────────────────────────────

-- Deletes the caller's auth user; foreign keys cascade to their profile, rules,
-- exceptions, invites, calls they created and change log. The partner keeps
-- their own data. A couple left with no members is removed too.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  my_couple uuid;
begin
  if uid is null then
    raise exception 'You are not signed in.' using errcode = '42501', hint = 'not_signed_in';
  end if;

  select couple_id into my_couple from public.profiles where id = uid;
  delete from auth.users where id = uid;

  if my_couple is not null
    and not exists (select 1 from public.profiles where couple_id = my_couple) then
    delete from public.couples where id = my_couple;
  end if;
end;
$$;

-- ─── 4. Set my typical week (atomic) ─────────────────────────────────────────

-- Replaces all of the caller's weekly rules and appends one change_log row, in
-- one transaction. Security invoker: RLS and column grants apply as usual.
-- rules: [{ "weekday": 0-6, "start_min": 0-1439, "end_min": 1-1440, "status": "free" }, …]
create function public.replace_weekly_rules(
  rules jsonb,
  change_source public.change_source,
  change_input jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  inserted integer;
begin
  if uid is null then
    raise exception 'You are not signed in.' using errcode = '42501', hint = 'not_signed_in';
  end if;
  if jsonb_typeof(rules) is distinct from 'array' then
    raise exception 'rules must be a JSON array.' using errcode = '22023', hint = 'invalid_input';
  end if;

  delete from public.availability_rules where user_id = uid;

  insert into public.availability_rules (user_id, weekday, start_min, end_min, status)
  select uid,
         (r ->> 'weekday')::smallint,
         (r ->> 'start_min')::smallint,
         (r ->> 'end_min')::smallint,
         (r ->> 'status')::public.availability_status
  from jsonb_array_elements(rules) as r;
  get diagnostics inserted = row_count;

  insert into public.change_log (user_id, action, input, source)
  values (uid, 'setWeeklyAvailability', coalesce(change_input, '{}'::jsonb), change_source);

  return inserted;
end;
$$;

-- ─── RPC privileges ──────────────────────────────────────────────────────────

revoke all on function public.create_couple(text) from public, anon;
revoke all on function public.create_invite() from public, anon;
revoke all on function public.redeem_invite(text) from public, anon;
revoke all on function public.delete_my_account() from public, anon;
revoke all on function public.replace_weekly_rules(jsonb, public.change_source, jsonb) from public, anon;

grant execute on function public.create_couple(text) to authenticated;
grant execute on function public.create_invite() to authenticated;
grant execute on function public.redeem_invite(text) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.replace_weekly_rules(jsonb, public.change_source, jsonb) to authenticated;
