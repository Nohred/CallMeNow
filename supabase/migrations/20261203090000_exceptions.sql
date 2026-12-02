-- CallMeNow · date exceptions (v1 milestone B)
--
-- Two atomic RPCs for availability_overrides, each appending one change_log
-- row in the same transaction. Security invoker: RLS and grants apply, so a
-- caller can only touch their own rows.

-- Replaces all of the caller's exceptions on one local date.
-- overrides: [{ "start_min": 0-1439, "end_min": 1-1440, "status": "busy", "note": "Exam" | null }, …]
create function public.replace_day_overrides(
  day date,
  overrides jsonb,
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
  if day is null or jsonb_typeof(overrides) is distinct from 'array' then
    raise exception 'A date and a JSON array of blocks are required.' using errcode = '22023', hint = 'invalid_input';
  end if;

  delete from public.availability_overrides where user_id = uid and date = day;

  insert into public.availability_overrides (user_id, date, start_min, end_min, status, note)
  select uid,
         day,
         (o ->> 'start_min')::smallint,
         (o ->> 'end_min')::smallint,
         (o ->> 'status')::public.availability_status,
         nullif(o ->> 'note', '')
  from jsonb_array_elements(overrides) as o;
  get diagnostics inserted = row_count;

  insert into public.change_log (user_id, action, input, source)
  values (uid, 'addAvailabilityOverride', coalesce(change_input, '{}'::jsonb), change_source);

  return inserted;
end;
$$;

-- Removes the caller's exceptions in [from_date, to_date] (scope 'exceptions')
-- or their whole typical week (scope 'typicalWeek'). Returns the rows removed.
-- A no-op (nothing removed) is not logged.
create function public.clear_availability(
  scope text,
  from_date date,
  to_date date,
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
  removed integer;
begin
  if uid is null then
    raise exception 'You are not signed in.' using errcode = '42501', hint = 'not_signed_in';
  end if;

  if scope = 'exceptions' then
    if from_date is null or to_date is null or to_date < from_date then
      raise exception 'Give a valid date range.' using errcode = '22023', hint = 'invalid_input';
    end if;
    delete from public.availability_overrides
    where user_id = uid and date between from_date and to_date;
  elsif scope = 'typicalWeek' then
    delete from public.availability_rules where user_id = uid;
  else
    raise exception 'Unknown scope.' using errcode = '22023', hint = 'invalid_input';
  end if;
  get diagnostics removed = row_count;

  if removed > 0 then
    insert into public.change_log (user_id, action, input, source)
    values (uid, 'clearAvailability', coalesce(change_input, '{}'::jsonb), change_source);
  end if;

  return removed;
end;
$$;

revoke all on function public.replace_day_overrides(date, jsonb, public.change_source, jsonb) from public, anon;
revoke all on function public.clear_availability(text, date, date, public.change_source, jsonb) from public, anon;
grant execute on function public.replace_day_overrides(date, jsonb, public.change_source, jsonb) to authenticated;
grant execute on function public.clear_availability(text, date, date, public.change_source, jsonb) to authenticated;
