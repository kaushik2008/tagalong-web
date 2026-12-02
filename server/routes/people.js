import { Router } from 'express';
import { q, tx } from '../db.js';
import { fail } from '../http.js';
import { searchLocalPlaces, BERKELEY } from '../../shared/places.js';
import {
  blockedEitherWay, canSee, cardSelect, coords, friendRequestId, friendStatus, mutualCount, sharedGroupName,
} from '../sql.js';

export const usersRouter = Router();
export const friendsRouter = Router();
export const safetyRouter = Router();
export const placesRouter = Router();

const MAX_PENDING_SENT = 20;

// ---------- Users ----------

// GET /api/users/search?q= — find students by name (F10)
usersRouter.get('/search', async (req, res) => {
  const term = String(req.query.q || '').trim().slice(0, 60);
  if (term.length < 2) return res.json({ users: [] });
  const pattern = `%${term.replace(/[\\%_]/g, '\\$&')}%`;
  const users = await q(
    `select u.id, u.name, u.year, u.major,
       ${friendStatus('u.id')} as friend_status, ${friendRequestId('u.id')} as friend_request_id,
       ${mutualCount('u.id')} as mutual_count, ${sharedGroupName('u.id')} as shared_group
     from users u
     where u.id <> $1 and u.name ilike $2 and not ${blockedEitherWay('u.id')}
     order by u.name limit 20`,
    [req.userId, pattern],
  );
  res.json({ users });
});

// GET /api/users/:id — profile, hosted + joined outings the viewer may see, friend status, mutuals
usersRouter.get('/:id', async (req, res) => {
  const [user] = await q(
    `select u.id, u.name, u.year, u.major, u.avatar_url,
       ${friendStatus('u.id')} as friend_status, ${friendRequestId('u.id')} as friend_request_id,
       ${mutualCount('u.id')} as mutual_count,
       exists (select 1 from blocks b where b.blocker_id = $1 and b.blocked_id = u.id) as blocked_by_me,
       exists (select 1 from blocks b where b.blocker_id = u.id and b.blocked_id = $1) as blocked_me,
       (select count(*)::int from outings ho where ho.host_id = u.id and ho.status = 'active') as hosted_count,
       (select count(*)::int from outing_members m join outings jo on jo.id = m.outing_id
          where m.user_id = u.id and m.status = 'joined' and jo.host_id <> u.id and jo.status = 'active') as joined_count,
       (select count(*)::int from friendships f where f.status = 'accepted'
          and (f.requester_id = u.id or f.addressee_id = u.id)) as friend_count
     from users u where u.id = $2`,
    [req.userId, req.params.id],
  );
  if (!user || user.blocked_me) fail(404, 'Profile not found');
  const isSelf = user.id === req.userId;

  // Your own profile lists all your groups; someone else's only the ones you share.
  const groups = await q(
    `select g.id, g.name from groups g
       join group_members theirs on theirs.group_id = g.id and theirs.user_id = $2
     where exists (select 1 from group_members mine where mine.group_id = g.id and mine.user_id = $1)
     order by g.name`,
    [req.userId, req.params.id],
  );

  let hosted = [];
  let joined = [];
  if (!user.blocked_by_me) {
    const [lat, lng] = coords(req.query);
    const params = [req.userId, lat, lng, req.params.id];
    // Upcoming first (soonest at the top), then past ones (most recent first).
    const order = `order by (o.starts_at < now() - interval '2 hours'),
      case when o.starts_at < now() - interval '2 hours' then -extract(epoch from o.starts_at)
           else extract(epoch from o.starts_at) end limit 30`;
    hosted = await q(
      `${cardSelect} where o.host_id = $4 and o.status = 'active' and ${canSee} ${order}`,
      params,
    );
    joined = await q(
      `${cardSelect} where o.host_id <> $4 and o.status = 'active' and ${canSee}
         and exists (select 1 from outing_members jm
                     where jm.outing_id = o.id and jm.user_id = $4 and jm.status = 'joined') ${order}`,
      params,
    );
  }

  const { blocked_me: _hidden, ...profile } = user;
  res.json({ user: { ...profile, is_self: isSelf, groups }, hosted, joined });
});

// ---------- Friends (F10) ----------

const personCols = (x) => `${x}.id, ${x}.name, ${x}.year,
  ${mutualCount(`${x}.id`)} as mutual_count, ${sharedGroupName(`${x}.id`)} as shared_group`;

// GET /api/friends — friends list + incoming and sent requests
friendsRouter.get('/', async (req, res) => {
  const friends = await q(
    `select ${personCols('u')},
       (select count(*)::int from outing_members m join outings o on o.id = m.outing_id
          where m.user_id = u.id and m.status = 'joined' and o.status = 'active'
            and o.starts_at between now() and now() + interval '7 days' and ${canSee}) as week_count
     from friendships fr
       join users u on u.id = case when fr.requester_id = $1 then fr.addressee_id else fr.requester_id end
     where fr.status = 'accepted' and (fr.requester_id = $1 or fr.addressee_id = $1)
     order by u.name`,
    [req.userId],
  );
  const incoming = await q(
    `select fr.id as request_id, ${personCols('u')}
     from friendships fr join users u on u.id = fr.requester_id
     where fr.status = 'pending' and fr.addressee_id = $1 order by fr.created_at desc`,
    [req.userId],
  );
  const sent = await q(
    `select fr.id as request_id, ${personCols('u')}
     from friendships fr join users u on u.id = fr.addressee_id
     where fr.status = 'pending' and fr.requester_id = $1 order by fr.created_at desc`,
    [req.userId],
  );
  res.json({ friends, incoming, sent });
});

// POST /api/friends/requests { userId }
friendsRouter.post('/requests', async (req, res) => {
  const other = req.body?.userId;
  if (typeof other !== 'string' || !other) fail(400, 'Missing userId');
  if (other === req.userId) fail(400, 'You cannot add yourself');

  const out = await tx(async (run) => {
    const [target] = await run(
      `select u.id, ${blockedEitherWay('u.id')} as blocked from users u where u.id = $2`,
      [req.userId, other],
    );
    if (!target || target.blocked) fail(404, 'Student not found');

    const [existing] = await run(
      `select id, requester_id, status from friendships
       where (requester_id = $1 and addressee_id = $2) or (requester_id = $2 and addressee_id = $1)`,
      [req.userId, other],
    );
    if (existing) {
      if (existing.status === 'accepted') return { status: 'friends', requestId: existing.id };
      if (existing.requester_id === req.userId) return { status: 'requested', requestId: existing.id };
      // They already asked you: sending a request back accepts theirs.
      await run(`update friendships set status = 'accepted', accepted_at = now() where id = $1`, [existing.id]);
      return { status: 'friends', requestId: existing.id };
    }

    const [{ n }] = await run(
      `select count(*)::int as n from friendships where requester_id = $1 and status = 'pending'`,
      [req.userId],
    );
    if (n >= MAX_PENDING_SENT) {
      fail(429, `You have ${MAX_PENDING_SENT} pending requests. Wait for some to be answered, or cancel a few.`);
    }
    const [row] = await run(
      `insert into friendships (requester_id, addressee_id) values ($1, $2) returning id`,
      [req.userId, other],
    );
    return { status: 'requested', requestId: row.id };
  });
  res.status(201).json(out);
});

// POST /api/friends/requests/:id/accept — recipient only
friendsRouter.post('/requests/:id/accept', async (req, res) => {
  const rows = await q(
    `update friendships set status = 'accepted', accepted_at = now()
     where id = $1 and addressee_id = $2 and status = 'pending' returning id`,
    [req.params.id, req.userId],
  );
  if (rows.length === 0) fail(404, 'Request not found');
  res.json({ status: 'friends' });
});

// DELETE /api/friends/requests/:id — decline (recipient) or cancel (sender)
friendsRouter.delete('/requests/:id', async (req, res) => {
  const rows = await q(
    `delete from friendships
     where id = $1 and status = 'pending' and (addressee_id = $2 or requester_id = $2) returning id`,
    [req.params.id, req.userId],
  );
  if (rows.length === 0) fail(404, 'Request not found');
  res.json({ status: null });
});

// DELETE /api/friends/:userId — either person can remove the friendship
friendsRouter.delete('/:userId', async (req, res) => {
  await q(
    `delete from friendships where status = 'accepted'
       and ((requester_id = $1 and addressee_id = $2) or (requester_id = $2 and addressee_id = $1))`,
    [req.userId, req.params.userId],
  );
  res.json({ status: null });
});

// ---------- Safety (F9) ----------

// POST /api/reports { outingId | userId, reason }
safetyRouter.post('/reports', async (req, res) => {
  const reason = String(req.body?.reason ?? '').trim();
  if (!reason) fail(400, 'Tell us what is wrong');
  if (reason.length > 500) fail(400, 'Keep the reason under 500 characters');
  const outingId = typeof req.body?.outingId === 'string' ? req.body.outingId : null;
  const userId = typeof req.body?.userId === 'string' ? req.body.userId : null;
  if (!outingId && !userId) fail(400, 'Say which outing or person you are reporting');
  await q(
    `insert into reports (reporter_id, outing_id, user_id, reason) values ($1, $2, $3, $4)`,
    [req.userId, outingId, userId, reason],
  );
  res.status(201).json({ ok: true });
});

// POST /api/blocks { userId } — also removes the friendship and any pending requests between you
safetyRouter.post('/blocks', async (req, res) => {
  const other = req.body?.userId;
  if (typeof other !== 'string' || !other) fail(400, 'Missing userId');
  if (other === req.userId) fail(400, 'You cannot block yourself');
  await tx(async (run) => {
    await run(
      `insert into blocks (blocker_id, blocked_id) values ($1, $2) on conflict do nothing`,
      [req.userId, other],
    );
    await run(
      `delete from friendships
       where (requester_id = $1 and addressee_id = $2) or (requester_id = $2 and addressee_id = $1)`,
      [req.userId, other],
    );
  });
  res.status(201).json({ ok: true });
});

safetyRouter.delete('/blocks/:userId', async (req, res) => {
  await q(`delete from blocks where blocker_id = $1 and blocked_id = $2`, [req.userId, req.params.userId]);
  res.json({ ok: true });
});

// ---------- Places ----------

const placeCache = new Map();

async function googlePlaces(term, key) {
  const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.location',
    },
    body: JSON.stringify({
      textQuery: term,
      pageSize: 6,
      locationBias: { circle: { center: { latitude: BERKELEY.lat, longitude: BERKELEY.lng }, radius: 15000 } },
    }),
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw new Error(`Places API ${response.status}`);
  const data = await response.json();
  return (data.places || []).map((p) => ({
    name: p.displayName?.text || p.formattedAddress,
    address: p.formattedAddress || '',
    lat: p.location?.latitude ?? null,
    lng: p.location?.longitude ?? null,
  }));
}

// GET /api/places?q= — proxy to Google Places so the API key stays on the server.
// Results are cached; without a key (or if Google fails) it falls back to a built-in Berkeley list.
placesRouter.get('/', async (req, res) => {
  const term = String(req.query.q || '').trim().slice(0, 80);
  if (term.length < 2) return res.json({ places: [], source: 'none' });
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (key) {
    const cacheKey = term.toLowerCase();
    try {
      if (!placeCache.has(cacheKey)) {
        if (placeCache.size > 500) placeCache.clear();
        placeCache.set(cacheKey, await googlePlaces(term, key));
      }
      return res.json({ places: placeCache.get(cacheKey), source: 'google' });
    } catch (err) {
      console.warn('[places]', err.message);
    }
  }
  res.json({ places: searchLocalPlaces(term), source: 'local' });
});
