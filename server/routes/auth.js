import { Router } from 'express';
import { q } from '../db.js';
import { fail } from '../http.js';
import { devLoginEnabled, isBerkeleyEmail, requireAuth, signToken, verifyGoogleCredential } from '../auth.js';

export const YEARS = ['1st year', '2nd year', '3rd year', '4th year', '5th year+', 'Grad student'];

const publicRouter = Router();
const privateRouter = Router();

const USER_COLS = 'id, email, name, year, major, avatar_url, last_visibility, created_at';

async function upsertUser({ email, name, avatarUrl }) {
  const [user] = await q(
    `insert into users (email, name, avatar_url) values ($1, $2, $3)
     on conflict (email) do update set avatar_url = coalesce(excluded.avatar_url, users.avatar_url)
     returning ${USER_COLS}`,
    [email, name, avatarUrl],
  );
  return user;
}

// Public values the login page needs. Nothing secret here.
publicRouter.get('/config', (req, res) => {
  res.json({
    googleClientId: process.env.GOOGLE_CLIENT_ID || null,
    devLogin: devLoginEnabled(),
    demoData: !process.env.DATABASE_URL, // the in-memory dev database comes with demo accounts
    supabaseUrl: process.env.SUPABASE_URL || null,
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || null,
  });
});

publicRouter.post('/google', async (req, res) => {
  const credential = req.body?.credential;
  if (typeof credential !== 'string' || !credential) fail(400, 'Missing Google credential');
  const profile = await verifyGoogleCredential(credential);
  const user = await upsertUser(profile);
  res.json({ token: signToken(user.id), user });
});

// Email-only login for local testing (PRD risk table). Off in production unless ALLOW_DEV_LOGIN=true.
publicRouter.post('/dev', async (req, res) => {
  if (!devLoginEnabled()) fail(404, 'Not found');
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!isBerkeleyEmail(email)) fail(403, 'Only @berkeley.edu accounts can sign in');
  const fallback = email.split('@')[0].split(/[._-]+/).filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  const name = String(req.body?.name || '').trim().slice(0, 80) || fallback;
  const user = await upsertUser({ email, name, avatarUrl: null });
  res.json({ token: signToken(user.id), user });
});

privateRouter.get('/me', requireAuth, async (req, res) => {
  const [user] = await q(`select ${USER_COLS} from users where id = $1`, [req.userId]);
  if (!user) fail(401, 'Account not found, sign in again');
  const groups = await q(
    `select g.id, g.name, gm.role from groups g
       join group_members gm on gm.group_id = g.id and gm.user_id = $1
     order by gm.joined_at`,
    [req.userId],
  );
  const notifications = await q(
    `select id, outing_id, message, created_at from notifications
     where user_id = $1 and read_at is null order by created_at desc limit 10`,
    [req.userId],
  );
  res.json({ user, groups, notifications });
});

privateRouter.patch('/me', requireAuth, async (req, res) => {
  const body = req.body || {};
  const name = String(body.name ?? '').trim();
  if (!name || name.length > 80) fail(400, 'Name is required (80 characters max)');
  const year = body.year ? String(body.year) : null;
  if (year && !YEARS.includes(year)) fail(400, 'Pick a year from the list');
  const major = String(body.major ?? '').trim().slice(0, 80) || null;
  const [user] = await q(
    `update users set name = $2, year = $3, major = $4 where id = $1 returning ${USER_COLS}`,
    [req.userId, name, year, major],
  );
  if (!user) fail(401, 'Account not found, sign in again');
  res.json({ user });
});

privateRouter.post('/notifications/read', requireAuth, async (req, res) => {
  await q(`update notifications set read_at = now() where user_id = $1 and read_at is null`, [req.userId]);
  res.json({ ok: true });
});

export { publicRouter as authRouter, privateRouter as meRouter };
