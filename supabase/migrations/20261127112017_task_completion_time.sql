alter table public.tasks add column completed_at timestamptz;

-- Older tasks only have their last update time as a completion estimate.
update public.tasks set completed_at = updated_at where completed;

alter table public.tasks add constraint tasks_completion_time_check
  check (completed = (completed_at is not null));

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
