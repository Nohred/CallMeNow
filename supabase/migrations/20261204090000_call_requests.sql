-- CallMeNow · call requests (v1.1)
--
-- One partner asks the other for a call at a given time; the other accepts
-- (which books the call) or declines. The app emails the partner, so
-- request_call / respond_call_request return the recipient's email: only ever
-- the caller's own current partner's address (deliberate: it avoids the
-- service-role key; partners can already see each other's names and zones).
--
-- All writes go through the RPCs below (security definer: they read
-- auth.users for the email and insert calls on behalf of the requester).
-- Each one writes change_log in the same transaction.

create type public.call_request_status as enum ('pending', 'accepted', 'declined', 'cancelled');

create table public.call_requests (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  requested_by uuid not null references auth.users (id) on delete cascade,
  -- The partner who was asked. Pinned at request time, so if the couple ever
  -- changes members, a new partner never sees or answers someone else's request.
  requested_to uuid not null references auth.users (id) on delete cascade,
  starts_at timestamptz not null check (isfinite(starts_at)),
  duration_min smallint not null check (duration_min in (15, 30, 45, 60)),
  recurrence public.call_recurrence not null default 'none',
  time_zone text not null check (private.is_valid_timezone(time_zone)),
  note text check (char_length(note) <= 200 and note !~ '[[:cntrl:]]'),
  status public.call_request_status not null default 'pending',
  call_id uuid references public.calls (id) on delete set null,
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create index call_requests_couple_created_idx on public.call_requests (couple_id, created_at desc);
comment on table public.call_requests is
  'A partner asking the other for a call. Written only through request_call / respond_call_request / cancel_call_request.';

alter table public.call_requests enable row level security;
revoke all on public.call_requests from anon, authenticated;
grant select on public.call_requests to authenticated;

create policy "The asker and the asked can read a request" on public.call_requests
  for select to authenticated
  using ((select auth.uid()) in (requested_by, requested_to));

-- ─── request_call ────────────────────────────────────────────────────────────

create function public.request_call(
  starts_at timestamptz,
  duration_min integer,
  recurrence public.call_recurrence,
  time_zone text,
  note text,
  change_source public.change_source,
  change_input jsonb
)
returns table (request_id uuid, recipient_email text, recipient_name text, requester_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  couple uuid;
  partner_id uuid;
  new_id uuid;
begin
  if uid is null then
    raise exception 'You are not signed in.' using errcode = '42501', hint = 'not_signed_in';
  end if;
  select p.couple_id into couple from public.profiles p where p.id = uid;
  select p.id into partner_id from public.profiles p where p.couple_id = couple and p.id <> uid;
  if couple is null or partner_id is null then
    raise exception 'Pair up with your partner first.' using errcode = '42501', hint = 'not_paired';
  end if;
  if request_call.starts_at <= now() then
    raise exception 'That time has already passed.' using errcode = '22023', hint = 'in_the_past';
  end if;
  if request_call.starts_at > now() + interval '1 year' then
    raise exception 'Pick a time within the next year.' using errcode = '22023', hint = 'invalid_input';
  end if;
  -- One request at a time per user, so concurrent calls can't slip past the limits.
  perform pg_advisory_xact_lock(hashtext('request_call:' || uid::text));
  if (select count(*) from public.call_requests r
      where r.requested_by = uid and r.status = 'pending' and r.starts_at > now()) >= 5
     or (select count(*) from public.call_requests r
      where r.requested_by = uid and r.created_at > now() - interval '1 day') >= 10 then
    raise exception 'You have asked for a lot of calls already. Wait for an answer first.'
      using errcode = '54000', hint = 'too_many_requests';
  end if;

  insert into public.call_requests (couple_id, requested_by, requested_to, starts_at, duration_min, recurrence, time_zone, note)
  values (couple, uid, partner_id, request_call.starts_at, request_call.duration_min, request_call.recurrence,
          request_call.time_zone, nullif(btrim(request_call.note), ''))
  returning id into new_id;

  insert into public.change_log (user_id, action, input, source)
  values (uid, 'requestCall', coalesce(change_input, '{}'::jsonb) || jsonb_build_object('requestId', new_id), change_source);

  return query
    select new_id, u.email::text, pp.display_name, me.display_name
    from auth.users u
    join public.profiles pp on pp.id = u.id
    join public.profiles me on me.id = uid
    where u.id = partner_id;
end;
$$;

-- ─── respond_call_request ────────────────────────────────────────────────────

-- The partner who was asked accepts (books the call, on the requester's clock)
-- or declines. Returns the requester's email so they can be told.
create function public.respond_call_request(
  request_id uuid,
  response text,
  change_source public.change_source,
  change_input jsonb
)
returns table (status public.call_request_status, call_id uuid, recipient_email text, recipient_name text, responder_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  req public.call_requests;
  new_call uuid;
begin
  if uid is null then
    raise exception 'You are not signed in.' using errcode = '42501', hint = 'not_signed_in';
  end if;
  if response not in ('accept', 'decline') then
    raise exception 'Unknown answer.' using errcode = '22023', hint = 'invalid_input';
  end if;

  select * into req from public.call_requests r
  where r.id = request_id and r.requested_to = uid and r.couple_id = private.my_couple_id()
  for update;
  if req.id is null then
    raise exception 'That request doesn''t exist any more.' using errcode = 'P0002', hint = 'request_not_found';
  end if;
  if req.status <> 'pending' or req.starts_at <= now() then
    raise exception 'That request has already been answered or has expired.' using errcode = '22023', hint = 'request_closed';
  end if;

  if response = 'accept' then
    insert into public.calls (couple_id, starts_at, duration_min, recurrence, time_zone, created_by)
    values (req.couple_id, req.starts_at, req.duration_min, req.recurrence, req.time_zone, req.requested_by)
    returning id into new_call;
  end if;

  update public.call_requests r
  set status = case when response = 'accept' then 'accepted'::public.call_request_status else 'declined'::public.call_request_status end,
      call_id = new_call,
      responded_at = now()
  where r.id = req.id;

  insert into public.change_log (user_id, action, input, source)
  values (uid, 'respondToCallRequest',
          coalesce(change_input, '{}'::jsonb) || jsonb_build_object('requestId', req.id, 'callId', new_call), change_source);

  return query
    select (select r.status from public.call_requests r where r.id = req.id), new_call, u.email::text, rp.display_name, me.display_name
    from auth.users u
    join public.profiles rp on rp.id = u.id
    join public.profiles me on me.id = uid
    where u.id = req.requested_by;
end;
$$;

-- ─── cancel_call_request ─────────────────────────────────────────────────────

create function public.cancel_call_request(
  request_id uuid,
  change_source public.change_source,
  change_input jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  found uuid;
begin
  if uid is null then
    raise exception 'You are not signed in.' using errcode = '42501', hint = 'not_signed_in';
  end if;
  update public.call_requests r
  set status = 'cancelled', responded_at = now()
  where r.id = request_id and r.requested_by = uid and r.status = 'pending'
  returning r.id into found;
  if found is null then
    raise exception 'That request doesn''t exist any more.' using errcode = 'P0002', hint = 'request_not_found';
  end if;

  insert into public.change_log (user_id, action, input, source)
  values (uid, 'cancelCallRequest', coalesce(change_input, '{}'::jsonb) || jsonb_build_object('requestId', found), change_source);
end;
$$;

revoke all on function public.request_call(timestamptz, integer, public.call_recurrence, text, text, public.change_source, jsonb) from public, anon;
revoke all on function public.respond_call_request(uuid, text, public.change_source, jsonb) from public, anon;
revoke all on function public.cancel_call_request(uuid, public.change_source, jsonb) from public, anon;
grant execute on function public.request_call(timestamptz, integer, public.call_recurrence, text, text, public.change_source, jsonb) to authenticated;
grant execute on function public.respond_call_request(uuid, text, public.change_source, jsonb) to authenticated;
grant execute on function public.cancel_call_request(uuid, public.change_source, jsonb) to authenticated;
