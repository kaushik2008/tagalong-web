// SQL fragments shared by the feed, detail, group and profile queries.
// Convention for any query that uses them: $1 = viewer id, $2 = viewer lat, $3 = viewer lng
// (lat/lng may be null), and the outing row is aliased `o`.

export const isFriend = (x) => `exists (
  select 1 from friendships f where f.status = 'accepted'
    and ((f.requester_id = $1 and f.addressee_id = ${x}) or (f.addressee_id = $1 and f.requester_id = ${x})))`;

/** null | 'friends' | 'requested' (I asked) | 'incoming' (they asked) */
export const friendStatus = (x) => `(
  select case when f.status = 'accepted' then 'friends' when f.requester_id = $1 then 'requested' else 'incoming' end
  from friendships f
  where (f.requester_id = $1 and f.addressee_id = ${x}) or (f.addressee_id = $1 and f.requester_id = ${x}))`;

export const friendRequestId = (x) => `(
  select f.id from friendships f
  where (f.requester_id = $1 and f.addressee_id = ${x}) or (f.addressee_id = $1 and f.requester_id = ${x}))`;

export const mutualCount = (x) => `(
  select count(*)::int from users mu
  where mu.id <> $1 and mu.id <> ${x} and ${isFriend('mu.id')}
    and exists (select 1 from friendships f2 where f2.status = 'accepted'
      and ((f2.requester_id = ${x} and f2.addressee_id = mu.id) or (f2.addressee_id = ${x} and f2.requester_id = mu.id))))`;

export const sharedGroupName = (x) => `(
  select g.name from groups g
    join group_members a on a.group_id = g.id and a.user_id = $1
    join group_members b on b.group_id = g.id and b.user_id = ${x}
  order by g.created_at limit 1)`;

export const blockedEitherWay = (x) => `exists (
  select 1 from blocks b
  where (b.blocker_id = $1 and b.blocked_id = ${x}) or (b.blocker_id = ${x} and b.blocked_id = $1))`;

// THE visibility rule. An outing is returned only if the viewer hosts it, it is public, it is
// shared with friends and the viewer is an accepted friend of the host, or the viewer belongs to
// one of its groups. Someone who already joined keeps access after leaving the group.
// Blocked users never see each other's outings.
export const canSee = `(
  not ${blockedEitherWay('o.host_id')}
  and (
    o.host_id = $1
    or o.is_public
    or (o.share_with_friends and ${isFriend('o.host_id')})
    or exists (select 1 from outing_groups og join group_members gm on gm.group_id = og.group_id
               where og.outing_id = o.id and gm.user_id = $1)
    or exists (select 1 from outing_members mm
               where mm.outing_id = o.id and mm.user_id = $1 and mm.status = 'joined')
  ))`;

export const upcoming = `(o.status = 'active' and o.starts_at > now() - interval '2 hours')`;

const distance = `case when $2::float8 is null or $3::float8 is null or o.lat is null or o.lng is null then null else
  3958.8 * 2 * asin(least(1, sqrt(
    power(sin(radians(o.lat - $2::float8) / 2), 2)
    + cos(radians($2::float8)) * cos(radians(o.lat)) * power(sin(radians(o.lng - $3::float8) / 2), 2)))) end`;

export const cardSelect = `
  select o.id, o.what, o.category, o.place_name, o.lat, o.lng, o.starts_at, o.expected_size,
    o.hard_limit, o.is_public, o.share_with_friends, o.estimated_cost::float8 as estimated_cost,
    o.repeat_days, o.series_id, o.requires_approval, o.status, o.host_id,
    h.name as host_name,
    (select count(*)::int from outings ho where ho.host_id = o.host_id and ho.status = 'active') as host_hosted_count,
    (select count(*)::int from outing_members m where m.outing_id = o.id and m.status = 'joined') as going_count,
    (select coalesce(json_agg(x.name), '[]'::json) from (
       select u.name from outing_members m join users u on u.id = m.user_id
       where m.outing_id = o.id and m.status = 'joined'
       order by (m.user_id = o.host_id) desc, m.joined_at limit 3) x) as going_names,
    (select count(*)::int from outing_members m
       where m.outing_id = o.id and m.status = 'joined' and m.user_id <> $1 and ${isFriend('m.user_id')}) as friends_going,
    (select m.status from outing_members m where m.outing_id = o.id and m.user_id = $1) as my_status,
    ${distance} as distance_mi
  from outings o join users h on h.id = o.host_id`;

export function coords(query) {
  const lat = Number.parseFloat(query.lat);
  const lng = Number.parseFloat(query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return [null, null];
  return [lat, lng];
}
