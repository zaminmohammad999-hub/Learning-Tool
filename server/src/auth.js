// Login for the online Learning Studio (Mohammad and Fariha). The local version on your PC has no login.
//
// AUTH_USERS lists who may log in, as "Name:salt:hash;Name:salt:hash" (passwords are never stored, only
// scrypt hashes). SESSION_SECRET signs the login cookie. Both are made by `npm run make-logins --prefix server`
// and set in Vercel's Environment Variables. Online, a missing AUTH_USERS means nobody can log in (fail closed).
import crypto from 'node:crypto';
import express from 'express';

const COOKIE = 'ls_session';
const DAYS = 30;

export const loginRequired = () => Boolean(process.env.VERCEL) || Boolean(process.env.AUTH_USERS);

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(password, salt, 32).toString('hex') };
}

function users() {
  // Forgiving about how the value was pasted: with or without "AUTH_USERS=", quotes or spaces.
  return (process.env.AUTH_USERS || '')
    .trim()
    .replace(/^AUTH_USERS\s*=\s*/, '')
    .replace(/^["']|["']$/g, '')
    .split(';')
    .map((u) => u.trim().split(':'))
    .filter((p) => p.length === 3 && p[0])
    .map(([name, salt, hash]) => ({ name, salt, hash }));
}

function secret() {
  const s = (process.env.SESSION_SECRET || '').trim().replace(/^SESSION_SECRET\s*=\s*/, '').replace(/^["']|["']$/g, '');
  if (s.length < 32) throw Object.assign(new Error('Login is not set up yet (SESSION_SECRET is missing).'), { status: 503 });
  return s;
}

const sign = (data) => crypto.createHmac('sha256', secret()).update(data).digest('base64url');

function makeToken(name) {
  const data = `${Buffer.from(name).toString('base64url')}.${Date.now() + DAYS * 86400000}`;
  return `${data}.${sign(data)}`;
}

/** The logged-in name from the request's cookie, or null. */
export function sessionUser(req) {
  const raw = (req.headers.cookie || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  if (!raw) return null;
  const [name64, exp, sig] = raw.slice(COOKIE.length + 1).split('.');
  if (!name64 || !exp || !sig) return null;
  const expected = sign(`${name64}.${exp}`);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (Number(exp) < Date.now()) return null;
  const name = Buffer.from(name64, 'base64url').toString();
  return users().some((u) => u.name === name) ? name : null; // removing someone from AUTH_USERS logs them out
}

function setCookie(res, value, maxAge) {
  const secure = process.env.VERCEL ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
}

export const authRouter = express.Router();

authRouter.post('/login', (req, res) => {
  const { name = '', password = '' } = req.body || {};
  const user = users().find((u) => u.name.toLowerCase() === String(name).trim().toLowerCase());
  // Hash even for an unknown name, so the answer takes the same time either way.
  const { hash } = hashPassword(String(password), user?.salt || 'no-such-user');
  const ok = user && crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.hash, 'hex'));
  if (!ok) return res.status(401).json({ error: 'Wrong name or password.' });
  setCookie(res, makeToken(user.name), DAYS * 86400);
  res.json({ name: user.name });
});

authRouter.post('/logout', (req, res) => {
  setCookie(res, '', 0);
  res.json({ ok: true });
});

authRouter.get('/me', (req, res) => {
  if (!loginRequired()) return res.json({ name: null, login_required: false });
  const name = sessionUser(req);
  if (!name) return res.status(401).json({ error: 'Please log in.', login_required: true });
  res.json({ name, login_required: true });
});

/** Every other /api request needs a login when the app runs online. */
export function requireLogin(req, res, next) {
  if (!loginRequired()) return next();
  const name = sessionUser(req);
  if (!name) return res.status(401).json({ error: 'Please log in.', login_required: true });
  req.user = name;
  next();
}
