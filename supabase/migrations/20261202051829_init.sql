-- CallMeNow · initial schema (phase 1)
--
-- Every row hangs off a couple, so access control is one idea:
-- "you can see your own data and your partner's; you can only change your own".
-- RLS is enabled on every table. Helper functions live in the unexposed
-- `private` schema so PostgREST never serves them as RPCs.

create extension if not exists btree_gist with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ─── Types ───────────────────────────────────────────────────────────────────

create type public.availability_status as enum ('busy', 'sleep', 'free');
create type public.call_recurrence as enum ('none', 'weekly');
create type public.call_status as enum ('scheduled', 'cancelled');
create type public.change_source as enum ('ui', 'assistant');

-- ─── Generic helpers ─────────────────────────────────────────────────────────

-- True for real IANA zone names (e.g. 'Europe/Amsterdam'); rejects POSIX strings like 'UTC+3'.
create function private.is_valid_timezone(tz text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = tz)
$$;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ─── Tables ──────────────────────────────────────────────────────────────────

create table public.couples (
  id uuid primary key default gen_random_uuid(),
  name text check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);
comment on table public.couples is 'A pair of users. At most 2 members, enforced by trigger on profiles.';

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  timezone text not null default 'UTC' check (private.is_valid_timezone(timezone)),
  couple_id uuid references public.couples (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.profiles.timezone is 'IANA zone; editable when the person travels.';
create index profiles_couple_id_idx on public.profiles (couple_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  -- SHA-256 of the 128-bit random code. The plain code is shown once and never stored.
  code_hash bytea not null unique check (octet_length(code_hash) = 32),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  used_at timestamptz,
  used_by uuid references auth.users (id) on delete set null,
  check (expires_at <= created_at + interval '24 hours')
);
create index invites_couple_id_idx on public.invites (couple_id);

-- Typical week, in the owner's local wall-clock time (no dates, no UTC).
-- weekday: 0 = Monday … 6 = Sunday. Blocks crossing midnight are stored split in two.
create table public.availability_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_min smallint not null,
  end_min smallint not null,
  status public.availability_status not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (start_min >= 0 and start_min < end_min and end_min <= 1440),
  constraint availability_rules_no_overlap exclude using gist (
    user_id with =,
    weekday with =,
    int4range(start_min, end_min) with &&
  )
);

-- One-off exceptions on a concrete local date; they paint over the typical week.
create table public.availability_overrides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  start_min smallint not null,
  end_min smallint not null,
  status public.availability_status not null,
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (start_min >= 0 and start_min < end_min and end_min <= 1440),
  constraint availability_overrides_no_overlap exclude using gist (
    user_id with =,
    date with =,
    int4range(start_min, end_min) with &&
  )
);

-- Calls are real instants: stored in UTC (timestamptz).
create table public.calls (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  starts_at timestamptz not null,
  duration_min smallint not null check (duration_min between 15 and 480),
  recurrence public.call_recurrence not null default 'none',
  status public.call_status not null default 'scheduled',
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index calls_couple_starts_idx on public.calls (couple_id, starts_at);

-- Append-only audit of domain write functions, so assistant changes can be undone.
create table public.change_log (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  action text not null check (char_length(action) between 1 and 64),
  input jsonb not null default '{}'::jsonb check (pg_column_size(input) <= 16384),
  source public.change_source not null,
  created_at timestamptz not null default now()
);
create index change_log_user_created_idx on public.change_log (user_id, created_at desc);

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger availability_rules_set_updated_at before update on public.availability_rules
  for each row execute function private.set_updated_at();
create trigger availability_overrides_set_updated_at before update on public.availability_overrides
  for each row execute function private.set_updated_at();
create trigger calls_set_updated_at before update on public.calls
  for each row execute function private.set_updated_at();

-- ─── Access helpers (security definer: read profiles without recursing into RLS) ──

create function private.my_couple_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select couple_id from public.profiles where id = (select auth.uid())
$$;

-- True when `target_user` is the caller or the caller's partner.
create function private.is_me_or_partner(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target_user = (select auth.uid())
    or exists (
      select 1
      from public.profiles p
      where p.id = target_user
        and p.couple_id is not null
        and p.couple_id = (
          select me.couple_id from public.profiles me where me.id = (select auth.uid())
        )
    )
$$;

revoke all on function private.my_couple_id() from public;
revoke all on function private.is_me_or_partner(uuid) from public;
revoke all on function private.is_valid_timezone(text) from public;
grant execute on function private.my_couple_id() to authenticated;
grant execute on function private.is_me_or_partner(uuid) to authenticated;
grant execute on function private.is_valid_timezone(text) to authenticated;

-- ─── Couple size limit ───────────────────────────────────────────────────────

create function private.enforce_couple_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  other_members integer;
begin
  if new.couple_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.couple_id is not distinct from old.couple_id then
    return new;
  end if;

  -- Serialize concurrent joins to the same couple.
  perform 1 from public.couples where id = new.couple_id for update;

  select count(*) into other_members
  from public.profiles
  where couple_id = new.couple_id and id <> new.id;

  if other_members >= 2 then
    raise exception 'A couple can have at most 2 members.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger profiles_couple_limit
  before insert or update of couple_id on public.profiles
  for each row execute function private.enforce_couple_limit();

-- ─── Profile on sign-up ──────────────────────────────────────────────────────

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(left(trim(new.raw_user_meta_data ->> 'display_name'), 60), ''),
      nullif(left(split_part(new.email, '@', 1), 60), ''),
      'Me'
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ─── Privileges (defense in depth on top of RLS) ─────────────────────────────
-- anon gets nothing. authenticated only gets the verbs and columns it needs;
-- everything else (creating couples, redeeming invites) will go through
-- dedicated security-definer RPCs in phase 2.

revoke all on public.couples, public.profiles, public.invites, public.availability_rules,
  public.availability_overrides, public.calls, public.change_log from anon, authenticated;

grant select on public.couples to authenticated;
grant update (name) on public.couples to authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, timezone) on public.profiles to authenticated;

grant select, delete on public.invites to authenticated;
grant insert (couple_id, code_hash) on public.invites to authenticated;

grant select, insert, update, delete on public.availability_rules to authenticated;
grant select, insert, update, delete on public.availability_overrides to authenticated;

grant select, delete on public.calls to authenticated;
grant insert (couple_id, starts_at, duration_min, recurrence) on public.calls to authenticated;
grant update (starts_at, duration_min, recurrence, status) on public.calls to authenticated;

grant select, insert on public.change_log to authenticated;

-- ─── Row Level Security ──────────────────────────────────────────────────────

alter table public.couples enable row level security;
alter table public.profiles enable row level security;
alter table public.invites enable row level security;
alter table public.availability_rules enable row level security;
alter table public.availability_overrides enable row level security;
alter table public.calls enable row level security;
alter table public.change_log enable row level security;

-- couples
create policy "Members can read their couple" on public.couples
  for select to authenticated
  using (id = (select private.my_couple_id()));
create policy "Members can rename their couple" on public.couples
  for update to authenticated
  using (id = (select private.my_couple_id()))
  with check (id = (select private.my_couple_id()));

-- profiles
create policy "Users can read their own and their partner's profile" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or (couple_id is not null and couple_id = (select private.my_couple_id()))
  );
create policy "Users can update their own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- invites
create policy "Members can read their couple's invites" on public.invites
  for select to authenticated
  using (couple_id = (select private.my_couple_id()));
create policy "Members can create invites for their couple" on public.invites
  for insert to authenticated
  with check (
    couple_id = (select private.my_couple_id())
    and created_by = (select auth.uid())
  );
create policy "Members can revoke their couple's invites" on public.invites
  for delete to authenticated
  using (couple_id = (select private.my_couple_id()));

-- availability_rules
create policy "Users can read their own and their partner's rules" on public.availability_rules
  for select to authenticated
  using ((select private.is_me_or_partner(user_id)));
create policy "Users can add their own rules" on public.availability_rules
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Users can change their own rules" on public.availability_rules
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Users can delete their own rules" on public.availability_rules
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- availability_overrides
create policy "Users can read their own and their partner's exceptions" on public.availability_overrides
  for select to authenticated
  using ((select private.is_me_or_partner(user_id)));
create policy "Users can add their own exceptions" on public.availability_overrides
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Users can change their own exceptions" on public.availability_overrides
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Users can delete their own exceptions" on public.availability_overrides
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- calls
create policy "Members can read their couple's calls" on public.calls
  for select to authenticated
  using (couple_id = (select private.my_couple_id()));
create policy "Members can schedule calls for their couple" on public.calls
  for insert to authenticated
  with check (
    couple_id = (select private.my_couple_id())
    and created_by = (select auth.uid())
  );
create policy "Members can change their couple's calls" on public.calls
  for update to authenticated
  using (couple_id = (select private.my_couple_id()))
  with check (couple_id = (select private.my_couple_id()));
create policy "Members can delete their couple's calls" on public.calls
  for delete to authenticated
  using (couple_id = (select private.my_couple_id()));

-- change_log (append-only: no update or delete policies or grants)
create policy "Users can read their own change log" on public.change_log
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users can append to their own change log" on public.change_log
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- ─── Keep-alive for the free plan ────────────────────────────────────────────
-- Called daily by the Vercel cron so the project is not paused for inactivity.
-- Reads no table data.

create function public.keepalive()
returns timestamptz
language sql
stable
security invoker
set search_path = ''
as $$
  select now()
$$;

revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
