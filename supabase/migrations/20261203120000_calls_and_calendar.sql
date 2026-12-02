-- CallMeNow · calls and the calendar feed (v1 milestone D)
--
-- 1. calls.time_zone: the zone of whoever booked (or last moved) the call.
--    Weekly calls repeat at the same local time on that clock, so the other
--    person's local time shifts when only one of the two zones changes clocks.
-- 2. schedule_call / update_call: atomic write + change_log (security invoker).
-- 3. calendar_feeds: one subscription token per user. Only its SHA-256 is
--    stored; the plain token is returned once by regenerate_calendar_token().
--    calendar_feed(token) is the only anonymous entry point and returns just
--    that user's couple's calls.

-- ─── 1. Booker's time zone ───────────────────────────────────────────────────

alter table public.calls add column time_zone text not null default 'UTC'
  check (private.is_valid_timezone(time_zone));
alter table public.calls alter column time_zone drop default;
comment on column public.calls.time_zone is
  'IANA zone of the person who booked or last moved the call; weekly calls keep its local time.';

grant insert (time_zone) on public.calls to authenticated;
grant update (time_zone) on public.calls to authenticated;

-- Display names end up in calendar files: no control characters (line breaks
-- could inject calendar properties). NOT VALID: checks new writes only.
alter table public.profiles add constraint profiles_display_name_printable
  check (display_name !~ '[[:cntrl:]]') not valid;

-- ─── 2. Calls RPCs ───────────────────────────────────────────────────────────

create function public.schedule_call(
  starts_at timestamptz,
  duration_min integer,
  recurrence public.call_recurrence,
  time_zone text,
  change_source public.change_source,
  change_input jsonb
)
returns public.calls
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  couple uuid := private.my_couple_id();
  members integer;
  result public.calls;
begin
  if uid is null then
    raise exception 'You are not signed in.' using errcode = '42501', hint = 'not_signed_in';
  end if;
  if couple is null then
    raise exception 'Pair up with your partner first.' using errcode = '42501', hint = 'not_paired';
  end if;
  select count(*) into members from public.profiles where couple_id = couple;
  if members < 2 then
    raise exception 'Pair up with your partner first.' using errcode = '42501', hint = 'not_paired';
  end if;

  -- created_by defaults to auth.uid() (no column grant for it).
  insert into public.calls (couple_id, starts_at, duration_min, recurrence, time_zone)
  values (couple, schedule_call.starts_at, schedule_call.duration_min, schedule_call.recurrence,
          schedule_call.time_zone)
  returning * into result;

  insert into public.change_log (user_id, action, input, source)
  values (uid, 'scheduleCall', coalesce(change_input, '{}'::jsonb) || jsonb_build_object('callId', result.id), change_source);

  return result;
end;
$$;

-- Reschedules (any non-null field) or cancels (new_status = 'cancelled') a
-- scheduled call of the caller's couple. The whole series changes.
create function public.update_call(
  call_id uuid,
  action text,
  change_source public.change_source,
  change_input jsonb,
  new_starts_at timestamptz default null,
  new_duration_min integer default null,
  new_recurrence public.call_recurrence default null,
  new_time_zone text default null,
  new_status public.call_status default null
)
returns public.calls
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  result public.calls;
begin
  if uid is null then
    raise exception 'You are not signed in.' using errcode = '42501', hint = 'not_signed_in';
  end if;
  if action not in ('rescheduleCall', 'cancelCall') then
    raise exception 'Unknown action.' using errcode = '22023', hint = 'invalid_input';
  end if;

  update public.calls c
  set starts_at = coalesce(new_starts_at, c.starts_at),
      duration_min = coalesce(new_duration_min, c.duration_min),
      recurrence = coalesce(new_recurrence, c.recurrence),
      time_zone = coalesce(new_time_zone, c.time_zone),
      status = coalesce(new_status, c.status)
  where c.id = call_id and c.status = 'scheduled'
  returning c.* into result;

  if result.id is null then
    raise exception 'That call doesn''t exist any more.' using errcode = 'P0002', hint = 'call_not_found';
  end if;

  insert into public.change_log (user_id, action, input, source)
  values (uid, update_call.action, coalesce(change_input, '{}'::jsonb), change_source);

  return result;
end;
$$;

revoke all on function public.schedule_call(timestamptz, integer, public.call_recurrence, text, public.change_source, jsonb) from public, anon;
revoke all on function public.update_call(uuid, text, public.change_source, jsonb, timestamptz, integer, public.call_recurrence, text, public.call_status) from public, anon;
grant execute on function public.schedule_call(timestamptz, integer, public.call_recurrence, text, public.change_source, jsonb) to authenticated;
grant execute on function public.update_call(uuid, text, public.change_source, jsonb, timestamptz, integer, public.call_recurrence, text, public.call_status) to authenticated;

-- ─── 3. Calendar feed ────────────────────────────────────────────────────────

create table public.calendar_feeds (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  created_at timestamptz not null default now()
);
comment on table public.calendar_feeds is
  'Calendar subscription token per user. Only the SHA-256 is stored; the link is shown once.';

alter table public.calendar_feeds enable row level security;
revoke all on public.calendar_feeds from anon, authenticated;
grant select (user_id, created_at) on public.calendar_feeds to authenticated;

create policy "Users can see whether they have a calendar link" on public.calendar_feeds
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Creates (or replaces) the caller's token and returns it once: 64 hex chars (256 bits).
create function public.regenerate_calendar_token(change_source public.change_source)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  token text;
begin
  if uid is null then
    raise exception 'You are not signed in.' using errcode = '42501', hint = 'not_signed_in';
  end if;
  token := encode(extensions.gen_random_bytes(32), 'hex');

  insert into public.calendar_feeds (user_id, token_hash)
  values (uid, sha256(convert_to(token, 'UTF8')))
  on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = now();

  -- Never log the token itself.
  insert into public.change_log (user_id, action, input, source)
  values (uid, 'regenerateCalendarFeed', '{}'::jsonb, change_source);

  return token;
end;
$$;

-- The calls a subscription link may see: its owner's couple's scheduled calls,
-- plus calls cancelled in the last 30 days (so calendars remove them).
create function public.calendar_feed(feed_token text)
returns table (
  id uuid,
  starts_at timestamptz,
  duration_min smallint,
  recurrence public.call_recurrence,
  status public.call_status,
  time_zone text,
  created_at timestamptz,
  updated_at timestamptz,
  owner_name text,
  partner_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  with owner as (
    select p.id, p.display_name, p.couple_id
    from public.calendar_feeds f
    join public.profiles p on p.id = f.user_id
    where feed_token ~ '^[0-9a-f]{64}$'
      and f.token_hash = sha256(convert_to(feed_token, 'UTF8'))
      and p.couple_id is not null
  )
  select c.id, c.starts_at, c.duration_min, c.recurrence, c.status, c.time_zone, c.created_at, c.updated_at,
         o.display_name,
         (select q.display_name from public.profiles q where q.couple_id = o.couple_id and q.id <> o.id limit 1)
  from owner o
  join public.calls c on c.couple_id = o.couple_id
  where c.status = 'scheduled' or c.updated_at > now() - interval '30 days'
  order by c.starts_at
$$;

revoke all on function public.regenerate_calendar_token(public.change_source) from public, anon;
revoke all on function public.calendar_feed(text) from public;
grant execute on function public.regenerate_calendar_token(public.change_source) to authenticated;
grant execute on function public.calendar_feed(text) to anon, authenticated;
