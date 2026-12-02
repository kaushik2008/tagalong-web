import jwt from 'jsonwebtoken';
import { fail } from './http.js';

const DEV_SECRET = 'tagalong-local-dev-secret';

function secret() {
  const s = process.env.JWT_SECRET || process.env.SUPABASE_JWT_SECRET;
  if (s) return s;
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET is not set');
  }
  return DEV_SECRET;
}

export function devLoginEnabled() {
  if (process.env.ALLOW_DEV_LOGIN === 'true') return true;
  if (process.env.ALLOW_DEV_LOGIN === 'false') return false;
  return !(process.env.VERCEL || process.env.NODE_ENV === 'production');
}

export function isBerkeleyEmail(email) {
  return typeof email === 'string' && /^[^@\s]+@berkeley\.edu$/i.test(email.trim());
}

// `role` and `aud` make the same token usable by Supabase Realtime when JWT_SECRET is the
// project's JWT secret: row-level security policies then see the user id as auth.uid().
export function signToken(userId) {
  return jwt.sign({ sub: userId, role: 'authenticated', aud: 'authenticated' }, secret(), { expiresIn: '30d' });
}

export function requireAuth(req, res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) fail(401, 'Sign in required');
  try {
    req.userId = jwt.verify(token, secret()).sub;
  } catch {
    fail(401, 'Session expired, sign in again');
  }
  next();
}

let googleClient;
export async function verifyGoogleCredential(credential) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) fail(503, 'Google sign-in is not configured on this server');
  if (!googleClient) {
    const { OAuth2Client } = await import('google-auth-library');
    googleClient = new OAuth2Client(clientId);
  }
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: clientId });
    payload = ticket.getPayload();
  } catch {
    fail(401, 'Google sign-in could not be verified');
  }
  if (!payload?.email || !payload.email_verified) fail(401, 'Google account email is not verified');
  if (!isBerkeleyEmail(payload.email)) fail(403, 'Only @berkeley.edu accounts can sign in');
  return { email: payload.email.toLowerCase(), name: payload.name || payload.email.split('@')[0], avatarUrl: payload.picture || null };
}
