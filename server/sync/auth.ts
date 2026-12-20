import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { num, type Db } from './db.js';

const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const SESSION_DAYS = 90;
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60_000;
export const COOKIE = 'kim_session';

function scryptAsync(pw: string, salt: Buffer): Promise<Buffer> {
  return new Promise((res, rej) => scrypt(pw.normalize('NFKC'), salt, 32, SCRYPT, (e, k) => (e ? rej(e) : res(k))));
}
export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${SCRYPT.N}$${salt.toString('base64')}$${(await scryptAsync(pw, salt)).toString('base64')}`;
}
export async function checkPassword(pw: string, stored: string): Promise<boolean> {
  const [alg, , salt, hash] = stored.split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const want = Buffer.from(hash, 'base64');
  const got = await scryptAsync(pw, Buffer.from(salt, 'base64'));
  return got.length === want.length && timingSafeEqual(got, want);
}

export const sha256 = (s: string) => createHash('sha256').update(s).digest('base64url');
export const newToken = () => randomBytes(32).toString('base64url');
export const newId = () => randomUUID();

export const normEmail = (e: unknown) => (typeof e === 'string' ? e.trim().toLowerCase() : '');
export const validEmail = (e: string) => e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export interface User {
  id: string;
  email: string;
}

export async function createSession(db: Db, userId: string): Promise<string> {
  const token = newToken();
  const now = Date.now();
  await db.query(`insert into kim_sessions (token, user_id, created_at, expires_at) values ($1, $2, $3, $4)`, [sha256(token), userId, now, now + SESSION_DAYS * 864e5]);
  return token;
}

export function readCookie(req: Request, name = COOKIE): string | null {
  const raw = req.headers.get('cookie') ?? '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function sessionCookie(token: string | null, secure: boolean): string {
  const attrs = [`${COOKIE}=${token ?? ''}`, 'Path=/api', 'HttpOnly', 'SameSite=Lax', `Max-Age=${token ? SESSION_DAYS * 86400 : 0}`];
  if (secure) attrs.push('Secure');
  return attrs.join('; ');
}

export async function userFromRequest(db: Db, req: Request): Promise<User | null> {
  const token = readCookie(req);
  if (!token) return null;
  const rows = await db.query<{ id: string; email: string; expires_at: unknown }>(
    `select u.id, u.email, s.expires_at from kim_sessions s join kim_users u on u.id = s.user_id where s.token = $1`,
    [sha256(token)],
  );
  const r = rows[0];
  if (!r || num(r.expires_at) < Date.now()) return null;
  return { id: r.id, email: r.email };
}

export type LoginResult = { ok: true; user: User } | { ok: false; reason: 'bad' | 'locked'; retryAfter?: number };

/** Password check with a per-account lockout after repeated failures. */
export async function login(db: Db, email: string, password: string): Promise<LoginResult> {
  const rows = await db.query<{ id: string; email: string; pw: string; fails: number; locked_until: unknown }>(`select id, email, pw, fails, locked_until from kim_users where email = $1`, [email]);
  const u = rows[0];
  if (!u) {
    // spend the same time as a real check so existence isn't revealed by timing
    await checkPassword(password, 'scrypt$0$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=');
    return { ok: false, reason: 'bad' };
  }
  const until = num(u.locked_until);
  if (until > Date.now()) return { ok: false, reason: 'locked', retryAfter: Math.ceil((until - Date.now()) / 1000) };
  if (await checkPassword(password, u.pw)) {
    if (u.fails) await db.query(`update kim_users set fails = 0, locked_until = 0 where id = $1`, [u.id]);
    return { ok: true, user: { id: u.id, email: u.email } };
  }
  const fails = num(u.fails) + 1;
  await db.query(`update kim_users set fails = $2, locked_until = $3 where id = $1`, [u.id, fails >= MAX_FAILS ? 0 : fails, fails >= MAX_FAILS ? Date.now() + LOCK_MS : 0]);
  return fails >= MAX_FAILS ? { ok: false, reason: 'locked', retryAfter: LOCK_MS / 1000 } : { ok: false, reason: 'bad' };
}
