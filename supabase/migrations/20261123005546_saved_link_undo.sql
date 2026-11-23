create policy "Owners remove links" on public.saved_links for delete to authenticated
  using ((select auth.uid()) = user_id);

grant delete, insert (id, position) on public.saved_links to authenticated;

create function public.remove_saved_link(p_id uuid)
returns table (id uuid, name text, url text, sort_position bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then
    raise exception 'Sign in to remove links' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 67192));
  return query delete from public.saved_links l where l.user_id = owner_id and l.id = p_id
    returning l.id, l.name, l.url, l.position;
end;
$$;

create function public.restore_saved_link(p_id uuid, p_name text, p_url text, p_position bigint)
returns table (id uuid, name text, url text)
language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then
    raise exception 'Sign in to restore links' using errcode = '42501';
  end if;
  if p_id is null or p_position is null or p_position < 1 then
    raise exception 'Link unavailable' using errcode = '22023';
  end if;

  -- Use the same lock as reordering so Undo can reclaim the original position.
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 67192));
  if exists (select 1 from public.saved_links l where l.user_id = owner_id and l.position = p_position) then
    insert into public.saved_links (id, name, url) values (p_id, p_name, p_url)
      on conflict on constraint saved_links_pkey do nothing;
  else
    insert into public.saved_links (id, name, url, position) values (p_id, p_name, p_url, p_position)
      on conflict on constraint saved_links_pkey do nothing;
  end if;

  if not exists (select 1 from public.saved_links l where l.user_id = owner_id and l.id = p_id) then
    raise exception 'Link unavailable' using errcode = '22023';
  end if;
  return query select l.id, l.name, l.url
    from public.saved_links l where l.user_id = owner_id order by l.position;
end;
$$;

revoke all on function public.remove_saved_link(uuid) from public, anon, authenticated;
revoke all on function public.restore_saved_link(uuid, text, text, bigint) from public, anon, authenticated;
grant execute on function public.remove_saved_link(uuid) to authenticated;
grant execute on function public.restore_saved_link(uuid, text, text, bigint) to authenticated;
