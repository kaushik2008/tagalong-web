import { Router } from 'express';
import { randomInt } from 'node:crypto';
import { q, tx } from '../db.js';
import { fail } from '../http.js';
import { canSee, cardSelect, coords, friendRequestId, friendStatus, upcoming } from '../sql.js';

const router = Router();

// No 0/O or 1/I/L: codes get read out loud and typed on phones.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function newInviteCode() {
  let code = '';
  for (let i = 0; i < 6; i += 1) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

function cleanCode(raw) {
  return String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function withUniqueCode(fn) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await fn(newInviteCode());
    } catch (err) {
      if (err?.code !== '23505') throw err; // unique violation on invite_code: try another
    }
  }
  return fail(500, 'Could not generate an invite code, try again');
}

async function membership(userId, groupId) {
  const [row] = await q(`select role from group_members where group_id = $1 and user_id = $2`, [groupId, userId]);
  return row?.role || null;
}

// GET /api/groups — my groups with counts
router.get('/', async (req, res) => {
  const groups = await q(
    `select g.id, g.name, gm.role,
       (select count(*)::int from group_members x where x.group_id = g.id) as member_count,
       (select count(*)::int from outing_groups og join outings o on o.id = og.outing_id
          where og.group_id = g.id and ${upcoming}) as upcoming_count
     from groups g join group_members gm on gm.group_id = g.id and gm.user_id = $1
     order by gm.joined_at`,
    [req.userId],
  );
  res.json({ groups });
});

// POST /api/groups — creator becomes admin
router.post('/', async (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  if (!name) fail(400, 'Give the group a name');
  if (name.length > 60) fail(400, 'Group names are 60 characters max');
  const group = await withUniqueCode((code) => tx(async (run) => {
    const [g] = await run(
      `insert into groups (name, invite_code, created_by) values ($1, $2, $3) returning id, name, invite_code`,
      [name, code, req.userId],
    );
    await run(`insert into group_members (group_id, user_id, role) values ($1, $2, 'admin')`, [g.id, req.userId]);
    return g;
  }));
  res.status(201).json({ group });
});

// GET /api/groups/invite/:code — what an invite link points at, before joining
router.get('/invite/:code', async (req, res) => {
  const [group] = await q(
    `select g.id, g.name,
       (select count(*)::int from group_members x where x.group_id = g.id) as member_count,
       exists (select 1 from group_members x where x.group_id = g.id and x.user_id = $1) as is_member
     from groups g where g.invite_code = $2`,
    [req.userId, cleanCode(req.params.code)],
  );
  if (!group) fail(404, 'That invite code does not match a group');
  res.json({ group });
});

// POST /api/groups/join — by invite code
router.post('/join', async (req, res) => {
  const code = cleanCode(req.body?.code);
  if (code.length !== 6) fail(400, 'Invite codes are 6 characters');
  const [group] = await q(`select id, name from groups where invite_code = $1`, [code]);
  if (!group) fail(404, 'That invite code does not match a group');
  await q(
    `insert into group_members (group_id, user_id, role) values ($1, $2, 'member') on conflict do nothing`,
    [group.id, req.userId],
  );
  res.json({ group });
});

// GET /api/groups/:id — members only
router.get('/:id', async (req, res) => {
  const role = await membership(req.userId, req.params.id);
  if (!role) fail(404, 'Group not found');
  const [lat, lng] = coords(req.query);
  const [group] = await q(`select id, name, invite_code, created_at from groups where id = $1`, [req.params.id]);
  const members = await q(
    `select u.id, u.name, u.year, gm.role,
       ${friendStatus('u.id')} as friend_status, ${friendRequestId('u.id')} as friend_request_id
     from group_members gm join users u on u.id = gm.user_id
     where gm.group_id = $2
     order by (gm.role = 'admin') desc, gm.joined_at`,
    [req.userId, req.params.id],
  );
  const outings = await q(
    `${cardSelect}
     where ${upcoming} and ${canSee}
       and exists (select 1 from outing_groups g2 where g2.outing_id = o.id and g2.group_id = $4)
     order by o.starts_at limit 60`,
    [req.userId, lat, lng, req.params.id],
  );
  res.json({ group: { ...group, role }, members, outings });
});

// DELETE /api/groups/:id/members/:userId — admin removes someone, or anyone removes themself (leave)
router.delete('/:id/members/:userId', async (req, res) => {
  const role = await membership(req.userId, req.params.id);
  if (!role) fail(404, 'Group not found');
  const self = req.params.userId === req.userId;
  if (!self && role !== 'admin') fail(403, 'Only group admins can remove members');

  const result = await tx(async (run) => {
    const removed = await run(
      `delete from group_members where group_id = $1 and user_id = $2 returning role`,
      [req.params.id, req.params.userId],
    );
    if (removed.length === 0) fail(404, 'That person is not in this group');
    const left = await run(
      `select user_id, role from group_members where group_id = $1 order by joined_at`,
      [req.params.id],
    );
    if (left.length === 0) {
      await run(`delete from groups where id = $1`, [req.params.id]);
      return { deleted: true };
    }
    // Never leave a group without an admin: promote the longest-standing member.
    if (!left.some((m) => m.role === 'admin')) {
      await run(
        `update group_members set role = 'admin' where group_id = $1 and user_id = $2`,
        [req.params.id, left[0].user_id],
      );
    }
    return { deleted: false };
  });
  res.json({ ok: true, ...result });
});

// POST /api/groups/:id/invite-code — admin resets the code; the old link stops working
router.post('/:id/invite-code', async (req, res) => {
  const role = await membership(req.userId, req.params.id);
  if (!role) fail(404, 'Group not found');
  if (role !== 'admin') fail(403, 'Only group admins can reset the invite code');
  const [group] = await withUniqueCode((code) => q(
    `update groups set invite_code = $2 where id = $1 returning invite_code`,
    [req.params.id, code],
  ));
  res.json({ inviteCode: group.invite_code });
});

export default router;
