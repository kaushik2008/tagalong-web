-- Live updates for the attendee list and spot count through Supabase Realtime (PRD F5).
-- Optional. Without it the app polls (feed every 10 s, outing page every 5 s).
--
-- Run once in the Supabase SQL editor, after `npm run db:setup`.
-- Also needed for Realtime to work:
--   * SUPABASE_URL and SUPABASE_ANON_KEY set on the server (they are public values)
--   * JWT_SECRET set to the project's JWT secret, so the session token this app issues
--     is accepted by Supabase and auth.uid() returns the signed-in user's id
--
-- The server stays the only writer. This file only lets a signed-in student *read* the
-- outing_members rows of outings they are allowed to see, using the same rule as
-- `canSee` in server/sql.js. Keep the two in step if the rule ever changes.

create or replace function public.can_see_outing(p_outing uuid, p_viewer uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from outings o
    where o.id = p_outing
      and not exists (
        select 1 from blocks b
        where (b.blocker_id = p_viewer and b.blocked_id = o.host_id)
           or (b.blocker_id = o.host_id and b.blocked_id = p_viewer))
      and (
        o.host_id = p_viewer
        or o.is_public
        or (o.share_with_friends and exists (
              select 1 from friendships f
              where f.status = 'accepted'
                and ((f.requester_id = p_viewer and f.addressee_id = o.host_id)
                  or (f.addressee_id = p_viewer and f.requester_id = o.host_id))))
        or exists (
              select 1 from outing_groups og
                join group_members gm on gm.group_id = og.group_id
              where og.outing_id = o.id and gm.user_id = p_viewer)
        or exists (
              select 1 from outing_members mm
              where mm.outing_id = o.id and mm.user_id = p_viewer and mm.status = 'joined')
      )
  );
$$;

revoke all on function public.can_see_outing(uuid, uuid) from public;
grant execute on function public.can_see_outing(uuid, uuid) to authenticated;

alter table public.outing_members enable row level security;

drop policy if exists "read attendees of outings you can see" on public.outing_members;
create policy "read attendees of outings you can see"
  on public.outing_members
  for select
  to authenticated
  using (public.can_see_outing(outing_id, (select auth.uid())));

grant select on public.outing_members to authenticated;

-- Leave events must carry outing_id so the per-outing filter matches deletes too.
alter table public.outing_members replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'outing_members'
  ) then
    alter publication supabase_realtime add table public.outing_members;
  end if;
end $$;
