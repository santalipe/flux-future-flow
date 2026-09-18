-- 1) Remove permissive (tautology) policies that let anyone read/update every row
drop policy if exists "Anyone with the link id can update the workspace" on public.workspaces;
drop policy if exists "Anyone with the link id can read the workspace" on public.workspaces;
drop policy if exists "Anyone can create a workspace" on public.workspaces;

-- 2) Revoke direct table access from API roles; access goes through the RPC functions below
revoke select, insert, update, delete on public.workspaces from anon, authenticated;

-- 3) Read a single workspace by its secret link id (random, >=16 chars)
create or replace function public.get_workspace_state(p_id text)
returns table(state jsonb, updated_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select w.state, w.updated_at
  from public.workspaces w
  where w.id = p_id
    and char_length(p_id) >= 16
$$;

-- 4) Create/update a single workspace by its secret link id
create or replace function public.save_workspace_state(p_id text, p_state jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if p_id is null or char_length(p_id) < 16 then
    raise exception 'invalid workspace id';
  end if;
  insert into public.workspaces (id, state)
  values (p_id, coalesce(p_state, '{}'::jsonb))
  on conflict (id) do update
  set state = excluded.state,
      updated_at = now();
end;
$$;

revoke all on function public.get_workspace_state(text) from public;
revoke all on function public.save_workspace_state(text, jsonb) from public;
grant execute on function public.get_workspace_state(text) to anon, authenticated;
grant execute on function public.save_workspace_state(text, jsonb) to anon, authenticated;