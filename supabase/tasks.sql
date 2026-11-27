-- Private tasks, using the same ownership model as notes and events.
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 500),
  description text not null default '' constraint tasks_description_length check (char_length(description) <= 5000),
  due_date date constraint tasks_due_date_range check (due_date between date '0001-01-01' and date '9999-12-31'),
  completed boolean not null default false,
  completed_at timestamptz,
  constraint tasks_completion_time_check check (completed = (completed_at is not null)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_user_created_idx on public.tasks(user_id, created_at desc);
alter table public.tasks enable row level security;
create policy "Users can read own tasks" on public.tasks for select to authenticated using ((select auth.uid())=user_id);
create policy "Users can insert own tasks" on public.tasks for insert to authenticated with check ((select auth.uid())=user_id);
create policy "Users can update own tasks" on public.tasks for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "Users can delete own tasks" on public.tasks for delete to authenticated using ((select auth.uid())=user_id);
revoke all on public.tasks from anon, authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
alter publication supabase_realtime add table public.tasks;

-- Weekly task refreshes retain the same row, description and due date.
alter table public.tasks
  add column refresh_weekday smallint,
  add column refresh_interval_days integer,
  add column refresh_time time without time zone,
  add column refresh_timezone text not null default 'Europe/Helsinki',
  add column next_refresh_at timestamptz,
  add constraint tasks_refresh_timezone_check check (refresh_timezone = 'Europe/Helsinki'),
  add constraint tasks_refresh_schedule_check check (
    (refresh_weekday is null and refresh_interval_days is null and refresh_time is null and next_refresh_at is null)
    or (refresh_time is not null and refresh_time < time '24:00'
      and extract(second from refresh_time) = 0 and next_refresh_at is not null
      and (
        (refresh_weekday is not null and refresh_interval_days is null and refresh_weekday between 1 and 7)
        or (refresh_weekday is null and refresh_interval_days is not null and refresh_interval_days between 1 and 365000)
      ))
  );
create index tasks_next_refresh_idx on public.tasks(next_refresh_at) where next_refresh_at is not null;

create or replace function public.next_weekly_task_refresh(
  p_weekday integer, p_time time, p_timezone text, p_after timestamptz default now()
) returns timestamptz language plpgsql stable strict security invoker set search_path = '' as $$
declare local_now timestamp; target_date date; result timestamptz;
begin
  if p_weekday < 1 or p_weekday > 7 or p_time >= time '24:00'
    or extract(second from p_time) <> 0 or p_timezone <> 'Europe/Helsinki' then
    raise exception 'Choose a valid refresh day and time' using errcode = '22023';
  end if;
  local_now := p_after at time zone p_timezone;
  target_date := local_now::date + ((p_weekday - extract(isodow from local_now)::integer + 7) % 7);
  result := (target_date + p_time) at time zone p_timezone;
  if result <= p_after then result := (target_date + 7 + p_time) at time zone p_timezone; end if;
  return result;
end;
$$;
revoke all on function public.next_weekly_task_refresh(integer,time,text,timestamptz) from public, anon;
grant execute on function public.next_weekly_task_refresh(integer,time,text,timestamptz) to authenticated;

create or replace function public.next_interval_task_refresh(
  p_days integer, p_time time, p_after timestamptz, p_previous timestamptz
) returns timestamptz language plpgsql stable security invoker set search_path = '' as $$
declare
  today date := (p_after at time zone 'Europe/Helsinki')::date;
  target_date date;
  result timestamptz;
begin
  if p_days is null or p_days not between 1 and 365000 or p_time is null
    or p_time >= time '24:00' or extract(second from p_time) <> 0
    or p_after is null or not isfinite(p_after) or (p_previous is not null and not isfinite(p_previous)) then
    raise exception 'Choose a positive whole number of days and a valid refresh time' using errcode = '22023';
  end if;
  if p_previous is null then
    target_date := today + p_days;
  else
    target_date := (p_previous at time zone 'Europe/Helsinki')::date;
    -- Advance on the original calendar-day cadence, even if several cycles were missed.
    target_date := target_date + (greatest(0, today - target_date) / p_days) * p_days;
  end if;
  result := (target_date + p_time) at time zone 'Europe/Helsinki';
  if result <= p_after then result := (target_date + p_days + p_time) at time zone 'Europe/Helsinki'; end if;
  return result;
end;
$$;
revoke all on function public.next_interval_task_refresh(integer,time,timestamptz,timestamptz) from public, anon;
grant execute on function public.next_interval_task_refresh(integer,time,timestamptz,timestamptz) to authenticated;

create or replace function public.set_task_refresh_schedule()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare previous_deadline timestamptz;
begin
  if tg_op = 'UPDATE' and old.refresh_interval_days is not null
    and new.refresh_interval_days is not distinct from old.refresh_interval_days then
    -- A cached client can edit other task fields or explicitly choose a legacy weekday.
    if new.refresh_weekday is not null then new.refresh_interval_days := null;
    elsif new.refresh_time is null then new.refresh_time := old.refresh_time;
    end if;
  end if;
  if new.refresh_weekday is null and new.refresh_interval_days is null and new.refresh_time is null then
    new.next_refresh_at := null;
    return new;
  end if;
  if new.refresh_time is null or (new.refresh_weekday is null) = (new.refresh_interval_days is null) then
    raise exception 'Choose a refresh schedule and time' using errcode = '22023';
  end if;

  if tg_op = 'INSERT' then
    -- Undo keeps an upcoming deadline or restores the task open if its deadline passed.
    previous_deadline := new.next_refresh_at;
    if previous_deadline <= now() then new.completed := false; end if;
  elsif new.refresh_interval_days is distinct from old.refresh_interval_days
    or new.refresh_weekday is distinct from old.refresh_weekday
    or new.refresh_time is distinct from old.refresh_time
    or new.refresh_timezone is distinct from old.refresh_timezone then
    previous_deadline := null;
  elsif old.next_refresh_at <= now() and (not new.completed or not old.completed) then
    previous_deadline := old.next_refresh_at;
  else
    new.next_refresh_at := old.next_refresh_at;
    return new;
  end if;

  if new.refresh_interval_days is not null then
    new.next_refresh_at := public.next_interval_task_refresh(new.refresh_interval_days, new.refresh_time, now(), previous_deadline);
  else
    new.next_refresh_at := public.next_weekly_task_refresh(new.refresh_weekday, new.refresh_time, new.refresh_timezone);
  end if;
  return new;
end;
$$;
revoke all on function public.set_task_refresh_schedule() from public, anon, authenticated;
create trigger set_task_refresh_schedule before insert or update on public.tasks
for each row execute function public.set_task_refresh_schedule();

create function public.stamp_task_completion()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if not new.completed then
    new.completed_at := null;
  elsif tg_op = 'INSERT' then
    -- Undo can supply the original completion time.
    new.completed_at := coalesce(new.completed_at, clock_timestamp());
  elsif not old.completed then
    new.completed_at := clock_timestamp();
  else
    new.completed_at := old.completed_at;
  end if;
  return new;
end;
$$;
revoke all on function public.stamp_task_completion() from public, anon, authenticated;
-- Trigger names determine order. The refresh trigger may reopen an Undo insert first.
create trigger stamp_task_completion before insert or update on public.tasks
for each row execute function public.stamp_task_completion();

-- Catch up immediately when the owner opens the app, without bypassing RLS.
create or replace function public.refresh_weekly_tasks()
returns integer language plpgsql security invoker set search_path = '' as $$
declare affected integer;
begin
  if auth.uid() is null then raise exception 'Sign in to refresh tasks' using errcode = '42501'; end if;
  update public.tasks set completed = false, updated_at = now()
    where user_id = (select auth.uid()) and next_refresh_at <= now();
  get diagnostics affected = row_count;
  return affected;
end;
$$;
revoke all on function public.refresh_weekly_tasks() from public, anon;
grant execute on function public.refresh_weekly_tasks() to authenticated;

-- Only the database job can execute the cross-account worker. No SECURITY DEFINER API.
create schema if not exists daymark_private authorization postgres;
revoke all on schema daymark_private from public, anon, authenticated;
create or replace function daymark_private.refresh_weekly_tasks()
returns integer language plpgsql security invoker set search_path = '' as $$
declare affected integer;
begin
  update public.tasks set completed = false, updated_at = now() where next_refresh_at <= now();
  get diagnostics affected = row_count;
  return affected;
end;
$$;
revoke all on function daymark_private.refresh_weekly_tasks() from public, anon, authenticated;
grant execute on function daymark_private.refresh_weekly_tasks() to postgres;

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
select cron.schedule('daymark-weekly-task-refresh', '* * * * *', 'select daymark_private.refresh_weekly_tasks();');
