import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { q, tx } from '../db.js';
import { fail } from '../http.js';
import { CATEGORIES } from '../../shared/categories.js';
import { TZ, addDays, pacificDate, weekdayOf, zonedToUtc } from '../../shared/time.js';
import { canSee, cardSelect, coords, friendRequestId, friendStatus, isFriend, upcoming } from '../sql.js';

const router = Router();

const LOCAL_START = `(o.starts_at at time zone '${TZ}')`;
const LOCAL_NOW = `(now() at time zone '${TZ}')`;
const TODAY = `date_trunc('day', ${LOCAL_NOW})`;
// Saturday 00:00 of this weekend (on a Sunday, that is yesterday).
const WEEKEND_START = `(${TODAY} + (case when extract(dow from ${LOCAL_NOW}) = 0 then -1
  else 6 - extract(dow from ${LOCAL_NOW})::int end) * interval '1 day')`;

const TIME_FILTERS = {
  now: `o.starts_at <= now() + interval '1 hour'`,
  tonight: `${LOCAL_START} >= ${TODAY} + interval '17 hours' and ${LOCAL_START} < ${TODAY} + interval '28 hours'`,
  tomorrow: `${LOCAL_START} >= ${TODAY} + interval '1 day' and ${LOCAL_START} < ${TODAY} + interval '2 days'`,
  weekend: `${LOCAL_START} >= ${WEEKEND_START} and ${LOCAL_START} < ${WEEKEND_START} + interval '2 days'`,
};

// GET /api/outings?tab=&time=&category=&friendsGoing=&sort=&lat=&lng=
// Filters, sort and the visibility check all run in this one query.
router.get('/', async (req, res) => {
  const [lat, lng] = coords(req.query);
  const params = [req.userId, lat, lng];
  const where = [upcoming, canSee];

  // Explore: every upcoming outing the viewer may see (open to everyone, shared by friends, or
  // shared with one of their groups). Joined: only the ones they are going to, as a guest or as the host.
  if (req.query.tab === 'joined') {
    where.push(`(o.host_id = $1 or exists (select 1 from outing_members jm
      where jm.outing_id = o.id and jm.user_id = $1 and jm.status = 'joined'))`);
  }
  if (TIME_FILTERS[req.query.time]) where.push(`(${TIME_FILTERS[req.query.time]})`);
  if (CATEGORIES.includes(req.query.category)) {
    params.push(req.query.category);
    where.push(`o.category = $${params.length}`);
  }
  if (req.query.friendsGoing === '1' || req.query.friendsGoing === 'true') {
    where.push(`exists (select 1 from outing_members m where m.outing_id = o.id and m.status = 'joined'
      and m.user_id <> $1 and ${isFriend('m.user_id')})`);
  }
  const byDistance = req.query.sort === 'distance' && lat !== null;
  const order = byDistance ? 'distance_mi asc nulls last, o.starts_at asc' : 'o.starts_at asc';

  const outings = await q(
    `${cardSelect} where ${where.join(' and ')} order by ${order} limit 100`,
    params,
  );
  res.json({ outings });
});

function parseVisibility(v) {
  const everyone = Boolean(v?.everyone);
  const friends = !everyone && Boolean(v?.friends);
  const groupIds = everyone || !Array.isArray(v?.groupIds)
    ? []
    : [...new Set(v.groupIds.filter((g) => typeof g === 'string'))].slice(0, 20);
  if (!everyone && !friends && groupIds.length === 0) fail(400, 'Choose who can see this outing');
  return { everyone, friends, groupIds };
}

function parseOuting(body, { create }) {
  const b = body || {};
  const what = String(b.what ?? '').trim();
  if (!what) fail(400, 'Say what you are doing');
  if (what.length > 100) fail(400, '"What" must be 100 characters or fewer');
  if (!CATEGORIES.includes(b.category)) fail(400, 'Pick a category');

  const placeName = String(b.placeName ?? '').trim();
  if (!placeName) fail(400, 'Say where it is');
  if (placeName.length > 200) fail(400, 'Place name is too long');
  const lat = Number.isFinite(b.lat) && Math.abs(b.lat) <= 90 ? b.lat : null;
  const lng = Number.isFinite(b.lng) && Math.abs(b.lng) <= 180 ? b.lng : null;

  const startsAt = zonedToUtc(b.date, b.time);
  if (Number.isNaN(startsAt.getTime())) fail(400, 'Pick a date and time');

  const expectedSize = Number(b.expectedSize);
  if (!Number.isInteger(expectedSize) || expectedSize < 2 || expectedSize > 20) {
    fail(400, 'Expected group size must be between 2 and 20');
  }

  let estimatedCost = null;
  if (b.estimatedCost !== null && b.estimatedCost !== undefined && b.estimatedCost !== '') {
    estimatedCost = Math.round(Number(b.estimatedCost) * 100) / 100;
    if (!Number.isFinite(estimatedCost) || estimatedCost < 0 || estimatedCost > 999.99) {
      fail(400, 'Estimated cost must be Free or between $0.01 and $999.99');
    }
  }

  let repeatDays = [];
  if (create && Array.isArray(b.repeatDays)) {
    repeatDays = [...new Set(b.repeatDays)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
  }

  return {
    what, category: b.category, placeName, lat: lat !== null && lng !== null ? lat : null,
    lng: lat !== null && lng !== null ? lng : null, date: b.date, time: b.time, startsAt, expectedSize,
    hardLimit: Boolean(b.hardLimit), requiresApproval: Boolean(b.requiresApproval), estimatedCost,
    repeatDays, visibility: parseVisibility(b.visibility),
  };
}

async function assertMemberOfGroups(run, userId, groupIds) {
  if (groupIds.length === 0) return;
  const rows = await run(
    `select group_id from group_members
     where user_id = $1 and group_id in (select jsonb_array_elements_text($2::jsonb)::uuid)`,
    [userId, JSON.stringify(groupIds)],
  );
  if (rows.length !== groupIds.length) fail(403, 'You can only share with groups you belong to');
}

async function setOutingGroups(run, outingId, groupIds) {
  await run(`delete from outing_groups where outing_id = $1`, [outingId]);
  if (groupIds.length === 0) return;
  await run(
    `insert into outing_groups (outing_id, group_id)
     select $1::uuid, x::uuid from jsonb_array_elements_text($2::jsonb) x`,
    [outingId, JSON.stringify(groupIds)],
  );
}

// POST /api/outings — one outing, or one per matching date over the next 4 weeks if it repeats.
router.post('/', async (req, res) => {
  const d = parseOuting(req.body, { create: true });
  const now = Date.now();

  let starts;
  if (d.repeatDays.length > 0) {
    starts = [];
    for (let i = 0; i < 28; i += 1) {
      const day = addDays(d.date, i);
      if (!d.repeatDays.includes(weekdayOf(day))) continue;
      const at = zonedToUtc(day, d.time);
      if (at.getTime() > now) starts.push(at);
    }
    if (starts.length === 0) fail(400, 'No upcoming dates match those repeat days');
  } else {
    if (d.startsAt.getTime() <= now) fail(400, 'The outing must be in the future');
    starts = [d.startsAt];
  }
  const seriesId = d.repeatDays.length > 0 ? randomUUID() : null;

  const ids = await tx(async (run) => {
    await assertMemberOfGroups(run, req.userId, d.visibility.groupIds);
    const created = [];
    for (const at of starts) {
      const [row] = await run(
        `insert into outings (host_id, what, category, place_name, lat, lng, starts_at, expected_size,
           hard_limit, is_public, share_with_friends, estimated_cost, repeat_days, series_id, requires_approval)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::int[], $14, $15)
         returning id`,
        [req.userId, d.what, d.category, d.placeName, d.lat, d.lng, at.toISOString(), d.expectedSize,
          d.hardLimit, d.visibility.everyone, d.visibility.friends, d.estimatedCost,
          `{${d.repeatDays.join(',')}}`, seriesId, d.requiresApproval],
      );
      await setOutingGroups(run, row.id, d.visibility.groupIds);
      // The host is always the first person in the attendee list.
      await run(`insert into outing_members (outing_id, user_id, status) values ($1, $2, 'joined')`, [row.id, req.userId]);
      created.push(row.id);
    }
    await run(`update users set last_visibility = $2::jsonb where id = $1`, [req.userId, JSON.stringify(d.visibility)]);
    return created;
  });

  res.status(201).json({ id: ids[0], count: ids.length, seriesId });
});

// GET /api/outings/:id — 404 when the viewer is not allowed to see it.
router.get('/:id', async (req, res) => {
  const [lat, lng] = coords(req.query);
  const [outing] = await q(`${cardSelect} where o.id = $4 and ${canSee}`, [req.userId, lat, lng, req.params.id]);
  if (!outing) fail(404, 'Outing not found');

  const people = await q(
    `select u.id, u.name, u.year, m.status, (u.id = o.host_id) as is_host,
       (select count(*)::int from outings ho where ho.host_id = u.id and ho.status = 'active') as hosted_count,
       ${friendStatus('u.id')} as friend_status,
       ${friendRequestId('u.id')} as friend_request_id
     from outing_members m
       join users u on u.id = m.user_id
       join outings o on o.id = m.outing_id
     where m.outing_id = $2
     order by (u.id = o.host_id) desc, m.joined_at`,
    [req.userId, req.params.id],
  );
  // Only name the groups the viewer is in (the host sees all of them).
  const groups = await q(
    `select g.id, g.name from outing_groups og join groups g on g.id = og.group_id
     where og.outing_id = $2
       and ($1 = (select host_id from outings where id = $2)
            or exists (select 1 from group_members gm where gm.group_id = g.id and gm.user_id = $1))
     order by g.name`,
    [req.userId, req.params.id],
  );

  const isHost = outing.host_id === req.userId;
  res.json({
    outing: { ...outing, groups },
    attendees: people.filter((p) => p.status === 'joined'),
    requests: isHost ? people.filter((p) => p.status === 'requested') : [],
  });
});

function dateLabel(at) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(new Date(at));
}

// PATCH /api/outings/:id — edit or cancel one date, or the whole series with ?scope=series. Host only.
router.patch('/:id', async (req, res) => {
  const [current] = await q(
    `select id, host_id, what, series_id, starts_at, status from outings where id = $1`,
    [req.params.id],
  );
  if (!current || current.host_id !== req.userId) fail(404, 'Outing not found');
  if (current.status === 'cancelled') fail(409, 'This outing was already cancelled');

  const series = req.query.scope === 'series' && current.series_id;
  const targets = series
    ? await q(
      `select id, what, starts_at from outings
       where series_id = $1 and status = 'active' and (starts_at > now() or id = $2)`,
      [current.series_id, current.id],
    )
    : [current];

  if (req.body?.status === 'cancelled') {
    await tx(async (run) => {
      for (const t of targets) {
        await run(`update outings set status = 'cancelled' where id = $1`, [t.id]);
        // Tell everyone who joined (in the app).
        await run(
          `insert into notifications (user_id, outing_id, message)
           select m.user_id, $1::uuid, $3::text from outing_members m where m.outing_id = $1 and m.user_id <> $2`,
          [t.id, req.userId, `"${t.what}" on ${dateLabel(t.starts_at)} was cancelled by the host.`],
        );
      }
    });
    return res.json({ ok: true, cancelled: targets.length });
  }

  const d = parseOuting(req.body, { create: false });
  if (!series && d.startsAt.getTime() <= Date.now()) fail(400, 'The outing must be in the future');

  await tx(async (run) => {
    await assertMemberOfGroups(run, req.userId, d.visibility.groupIds);
    for (const t of targets) {
      // A series edit keeps each date and applies the new time of day to all of them.
      const at = series ? zonedToUtc(pacificDate(t.starts_at), d.time) : d.startsAt;
      await run(
        `update outings set what = $2, category = $3, place_name = $4, lat = $5, lng = $6, starts_at = $7,
           expected_size = $8, hard_limit = $9, is_public = $10, share_with_friends = $11,
           estimated_cost = $12, requires_approval = $13
         where id = $1`,
        [t.id, d.what, d.category, d.placeName, d.lat, d.lng, at.toISOString(), d.expectedSize, d.hardLimit,
          d.visibility.everyone, d.visibility.friends, d.estimatedCost, d.requiresApproval],
      );
      await setOutingGroups(run, t.id, d.visibility.groupIds);
    }
    await run(`update users set last_visibility = $2::jsonb where id = $1`, [req.userId, JSON.stringify(d.visibility)]);
  });
  res.json({ ok: true, updated: targets.length });
});

// Locks the outing row so the spot count check and the insert/update happen together:
// two people cannot take the last spot.
async function lockOuting(run, userId, outingId) {
  const [o] = await run(
    `select o.id, o.host_id, o.what, o.status, o.starts_at, o.expected_size, o.hard_limit, o.requires_approval,
       ${canSee} as visible,
       (o.starts_at < now() - interval '2 hours') as over
     from outings o where o.id = $2 for update`,
    [userId, outingId],
  );
  if (!o || !o.visible) fail(404, 'Outing not found');
  if (o.status === 'cancelled') fail(409, 'This outing was cancelled');
  if (o.over) fail(409, 'This outing already happened');
  return o;
}

async function assertSpotLeft(run, o) {
  if (!o.hard_limit) return;
  const [{ n }] = await run(
    `select count(*)::int as n from outing_members where outing_id = $1 and status = 'joined'`,
    [o.id],
  );
  if (n >= o.expected_size) fail(409, 'This outing is full');
}

// POST /api/outings/:id/join
router.post('/:id/join', async (req, res) => {
  const status = await tx(async (run) => {
    const o = await lockOuting(run, req.userId, req.params.id);
    const [mine] = await run(
      `select status from outing_members where outing_id = $1 and user_id = $2`,
      [o.id, req.userId],
    );
    if (mine) return mine.status;
    await assertSpotLeft(run, o);
    const next = o.requires_approval ? 'requested' : 'joined';
    await run(`insert into outing_members (outing_id, user_id, status) values ($1, $2, $3)`, [o.id, req.userId, next]);
    return next;
  });
  res.json({ status });
});

// DELETE /api/outings/:id/join — leave (or withdraw a request). The host cancels instead.
router.delete('/:id/join', async (req, res) => {
  const [o] = await q(`select host_id from outings where id = $1`, [req.params.id]);
  if (!o) fail(404, 'Outing not found');
  if (o.host_id === req.userId) fail(400, 'Hosts cannot leave their own outing. Cancel it instead.');
  await q(`delete from outing_members where outing_id = $1 and user_id = $2`, [req.params.id, req.userId]);
  res.json({ status: null });
});

// POST /api/outings/:id/requests/:userId/approve — host approves a join request (F9).
router.post('/:id/requests/:userId/approve', async (req, res) => {
  await tx(async (run) => {
    const o = await lockOuting(run, req.userId, req.params.id);
    if (o.host_id !== req.userId) fail(403, 'Only the host can approve requests');
    await assertSpotLeft(run, o);
    const rows = await run(
      `update outing_members set status = 'joined', joined_at = now()
       where outing_id = $1 and user_id = $2 and status = 'requested' returning user_id`,
      [o.id, req.params.userId],
    );
    if (rows.length === 0) fail(404, 'Request not found');
    await run(
      `insert into notifications (user_id, outing_id, message) values ($1, $2, $3)`,
      [req.params.userId, o.id, `You're in: the host approved your request to join "${o.what}".`],
    );
  });
  res.json({ ok: true });
});

// DELETE /api/outings/:id/requests/:userId — host declines a join request.
router.delete('/:id/requests/:userId', async (req, res) => {
  const [o] = await q(`select host_id from outings where id = $1`, [req.params.id]);
  if (!o || o.host_id !== req.userId) fail(404, 'Outing not found');
  await q(
    `delete from outing_members where outing_id = $1 and user_id = $2 and status = 'requested'`,
    [req.params.id, req.params.userId],
  );
  res.json({ ok: true });
});

export default router;
