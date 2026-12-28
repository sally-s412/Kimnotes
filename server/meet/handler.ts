/**
 * Calendar + meeting bot: /api/calendar?op=…
 *
 * Google Calendar (read-only): the account owner connects once with Google OAuth; the refresh
 * token is kept encrypted in Postgres next to the KimNotes account and never reaches the browser.
 *
 * Meeting bot: KimNotes asks the Adolf KimKim meeting worker (a separate server running the AI
 * engineer's Google Meet bot, Gipformer transcription and Groq summary) to join a Meet, follows
 * the job, and hands the finished transcript + summary to the app once, to become a document.
 * The worker is called server-to-server with a shared token; the browser never sees it.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { newToken, userFromRequest, type User } from '../sync/auth.js';
import { ensureSchema, num, type Db } from '../sync/db.js';

export interface MeetEnv {
  google?: { clientId: string; clientSecret: string; redirectUri?: string };
  worker?: { url: string; token: string };
  fetch?: typeof fetch;
  now?: () => number;
}

export const SCOPE = 'openid email https://www.googleapis.com/auth/calendar.events.readonly';
const MAX_ACTIVE_JOBS = 3;
const FINAL = new Set(['done', 'error', 'gone']);

export const MEET_SCHEMA = [
  `create table if not exists kim_google (
     user_id text primary key references kim_users(id) on delete cascade,
     email text,
     refresh text not null,
     created_at bigint not null
   )`,
  `create table if not exists kim_oauth_states (
     state text primary key,
     user_id text not null references kim_users(id) on delete cascade,
     expires_at bigint not null
   )`,
  `create table if not exists kim_meetings (
     job_id text primary key,
     user_id text not null references kim_users(id) on delete cascade,
     event_id text,
     title text not null,
     meet_url text not null,
     starts_at bigint,
     status text not null,
     message text,
     result jsonb,
     imported boolean not null default false,
     created_at bigint not null,
     updated_at bigint not null
   )`,
  `create index if not exists kim_meetings_user on kim_meetings (user_id, created_at)`,
  // live progress from the worker's status endpoint (added in 1.6; older rows get defaults)
  `alter table kim_meetings add column if not exists elapsed_sec integer`,
  `alter table kim_meetings add column if not exists participants jsonb`,
  // "remove from list" only hides: the row keeps proving which account owns the job
  `alter table kim_meetings add column if not exists hidden boolean not null default false`,
];
/** Ids this long are random (uuid hex) and can't be guessed: knowing one is enough to recover a job nobody owns yet. */
const RECOVERABLE_RE = /^[a-f0-9]{32}$/i;
/** job ids go into worker URL paths: accept only plain ids */
const JOB_RE = /^[A-Za-z0-9_-]{1,100}$/;
/** HTTP status from the worker → the code the app shows */
function workerError(status: number): HttpError {
  if (status === 409 || status === 429) return new HttpError(409, 'bot_busy');
  if (status === 503 || status === 507) return new HttpError(503, 'bot_no_space');
  if (status === 401 || status === 403) return new HttpError(502, 'bot_auth');
  if (status === 400 || status === 422) return new HttpError(400, 'bot_bad_input');
  return new HttpError(502, 'bot_error');
}

class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}
const json = (status: number, data: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

/* ───────── token encryption: a database dump alone does not expose Google access ───────── */
function key(secret: string) {
  return createHash('sha256').update(`kimnotes-google-token:${secret}`).digest();
}
export function seal(plain: string, secret: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(secret), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64url')).join('.');
}
export function unseal(sealed: string, secret: string): string | null {
  try {
    const [iv, tag, enc] = sealed.split('.').map((s) => Buffer.from(s, 'base64url'));
    const d = createDecipheriv('aes-256-gcm', key(secret), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/* ───────── calendar events → what the app shows ───────── */
interface GEvent {
  id?: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  hangoutLink?: string;
  colorId?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: { email?: string; self?: boolean; responseStatus?: string }[];
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
}
export interface CalEvent {
  id: string;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  meetUrl: string | null;
  link: string | null;
  location: string | null;
  attendees: number;
  declined: boolean;
  /** Google's event colour ("1"…"11"), null for the calendar's default */
  color: string | null;
}
const MEET_RE = /https:\/\/meet\.google\.com\/[a-z]{3,4}-[a-z]{4}-[a-z]{3,4}/i;
export function meetUrlOf(e: GEvent): string | null {
  const v = e.hangoutLink || e.conferenceData?.entryPoints?.find((p) => p.entryPointType === 'video' && p.uri && MEET_RE.test(p.uri))?.uri;
  if (v && MEET_RE.test(v)) return v.match(MEET_RE)![0];
  const m = `${e.location ?? ''} ${e.description ?? ''}`.match(MEET_RE);
  return m ? m[0] : null;
}
export function toCalEvent(e: GEvent): CalEvent | null {
  if (!e.id || e.status === 'cancelled') return null;
  const allDay = !e.start?.dateTime;
  const start = Date.parse(e.start?.dateTime ?? `${e.start?.date}T00:00:00`);
  const end = Date.parse(e.end?.dateTime ?? `${e.end?.date}T00:00:00`);
  if (!Number.isFinite(start)) return null;
  return {
    id: e.id,
    title: (e.summary ?? '').slice(0, 300),
    start,
    end: Number.isFinite(end) ? end : start,
    allDay,
    meetUrl: meetUrlOf(e),
    link: e.htmlLink ?? null,
    location: e.location?.slice(0, 300) ?? null,
    attendees: e.attendees?.length ?? 0,
    declined: !!e.attendees?.find((a) => a.self)?.responseStatus?.startsWith('declined'),
    color: typeof e.colorId === 'string' && /^\d{1,2}$/.test(e.colorId) ? e.colorId : null,
  };
}

/* ───────── handler ───────── */
export async function handleMeet(req: Request, db: Db, env: MeetEnv): Promise<Response> {
  const now = (env.now ?? Date.now)();
  const f = env.fetch ?? fetch;
  const url = new URL(req.url);
  const op = url.searchParams.get('op') ?? '';
  const redirectUri = env.google?.redirectUri || `${url.origin}/api/calendar?op=callback`;
  try {
    if (req.method === 'POST' && req.headers.get('x-kim-sync') !== '1') throw new HttpError(403, 'csrf');
    await ensureSchema(db);
    await ensureMeetSchema(db);
    const user = await userFromRequest(db, req);
    const needUser = () => {
      if (!user) throw new HttpError(401, 'signed_out');
      return user;
    };
    const google = () => {
      if (!env.google) throw new HttpError(503, 'calendar_not_configured');
      return env.google;
    };
    const worker = () => {
      if (!env.worker) throw new HttpError(503, 'bot_not_configured');
      return env.worker;
    };

    switch (`${req.method} ${op}`) {
      case 'GET status': {
        const row = user ? (await db.query<{ email: string | null }>(`select email from kim_google where user_id = $1`, [user.id]))[0] : undefined;
        return json(200, { calendar: !!env.google, bot: !!env.worker, connected: !!row, googleEmail: row?.email ?? null });
      }

      case 'GET connect': {
        const g = google();
        const u = needUser();
        const state = newToken();
        await db.query(`delete from kim_oauth_states where expires_at < $1`, [now]);
        await db.query(`insert into kim_oauth_states (state, user_id, expires_at) values ($1, $2, $3)`, [state, u.id, now + 10 * 60_000]);
        const q = new URLSearchParams({
          client_id: g.clientId,
          redirect_uri: redirectUri,
          response_type: 'code',
          scope: SCOPE,
          access_type: 'offline',
          prompt: 'consent',
          include_granted_scopes: 'true',
          state,
        });
        return new Response(null, { status: 302, headers: { location: `https://accounts.google.com/o/oauth2/v2/auth?${q}`, 'cache-control': 'no-store' } });
      }

      case 'GET callback': {
        const g = google();
        const back = (r: string) => new Response(null, { status: 302, headers: { location: `/#/calendar?google=${r}`, 'cache-control': 'no-store' } });
        const state = url.searchParams.get('state') ?? '';
        const rows = await db.query<{ user_id: string; expires_at: unknown }>(`delete from kim_oauth_states where state = $1 returning user_id, expires_at`, [state]);
        // the state must have been issued to the account that is signed in now, and be fresh
        if (!rows[0] || num(rows[0].expires_at) < now || !user || rows[0].user_id !== user.id) return back('expired');
        if (url.searchParams.get('error')) return back('denied');
        const code = url.searchParams.get('code');
        if (!code) return back('denied');
        const tr = await f('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ code, client_id: g.clientId, client_secret: g.clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
        });
        const tok = (await tr.json().catch(() => ({}))) as { refresh_token?: string; id_token?: string; scope?: string };
        if (!tr.ok || !tok.refresh_token) return back('failed');
        if (!tok.scope?.includes('calendar')) return back('scope');
        const email = emailFromIdToken(tok.id_token);
        await db.query(
          `insert into kim_google (user_id, email, refresh, created_at) values ($1, $2, $3, $4)
           on conflict (user_id) do update set email = excluded.email, refresh = excluded.refresh, created_at = excluded.created_at`,
          [user.id, email, seal(tok.refresh_token, g.clientSecret), now],
        );
        return back('connected');
      }

      case 'POST disconnect': {
        const g = google();
        const u = needUser();
        const rows = await db.query<{ refresh: string }>(`delete from kim_google where user_id = $1 returning refresh`, [u.id]);
        const rt = rows[0] && unseal(rows[0].refresh, g.clientSecret);
        if (rt) await f(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(rt)}`, { method: 'POST' }).catch(() => null);
        return json(200, { ok: true });
      }

      case 'GET events': {
        const g = google();
        const u = needUser();
        const from = Number(url.searchParams.get('from')) || now - 86400_000;
        const to = Math.min(Number(url.searchParams.get('to')) || from + 14 * 86400_000, from + 62 * 86400_000);
        const access = await accessToken(db, f, g, u);
        const q = new URLSearchParams({ timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250' });
        const r = await f(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`, { headers: { authorization: `Bearer ${access}` } });
        if (r.status === 401 || r.status === 403) throw new HttpError(409, 'google_reconnect');
        if (!r.ok) throw new HttpError(502, 'google_error');
        const data = (await r.json()) as { items?: GEvent[] };
        return json(200, { events: (data.items ?? []).map(toCalEvent).filter(Boolean) });
      }

      /* ───────── meeting bot ───────── */
      case 'POST bot-join': {
        const w = worker();
        const u = needUser();
        const b = (await req.json().catch(() => ({}))) as { meetUrl?: unknown; title?: unknown; eventId?: unknown; startsAt?: unknown; consent?: unknown };
        const m = typeof b.meetUrl === 'string' ? b.meetUrl.match(MEET_RE) : null;
        if (!m) throw new HttpError(400, 'bad_meet_url');
        // the worker records, keeps the data indefinitely and sends the named transcript to Groq:
        // it is only asked to when the person confirmed that everyone in the meeting agreed
        if (b.consent !== true) throw new HttpError(400, 'consent_required');
        const title = (typeof b.title === 'string' ? b.title.trim() : '').slice(0, 200);
        const active = await db.query<{ n: unknown }>(`select count(*) as n from kim_meetings where user_id = $1 and status not in ('done','error','gone')`, [u.id]);
        if (num(active[0]?.n) >= MAX_ACTIVE_JOBS) throw new HttpError(429, 'bot_too_many');
        const r = await callWorker(f, w, 'POST', '/api/meet-bot/join', { meet_url: m[0], ...(title ? { title } : {}), recording_consent: true });
        if (!r.ok) {
          logWorker('join', r);
          throw workerError(r.status);
        }
        const jb = (await r.json().catch(() => ({}))) as { job_id?: unknown };
        if (typeof jb.job_id !== 'string' || !JOB_RE.test(jb.job_id)) throw new HttpError(502, 'bot_error');
        await db.query(
          `insert into kim_meetings (job_id, user_id, event_id, title, meet_url, starts_at, status, message, created_at, updated_at) values ($1,$2,$3,$4,$5,$6,'joining','',$7,$7)`,
          [jb.job_id, u.id, typeof b.eventId === 'string' ? b.eventId.slice(0, 200) : null, title, m[0], Number(b.startsAt) || null, now],
        );
        return json(200, { jobId: jb.job_id });
      }

      case 'GET bot-health': {
        // /health needs no token; it tells the app whether the worker is up before sending
        needUser();
        const w = worker();
        const r = await f(`${w.url.replace(/\/+$/, '')}/health`, { signal: AbortSignal.timeout(8_000) }).catch(() => null);
        const j = r?.ok ? ((await r.json().catch(() => ({}))) as { status?: string }) : {};
        return json(200, { ok: j.status === 'ok' });
      }

      case 'GET bot-list': {
        const u = needUser();
        const rows = await db.query<MeetingRow>(`select * from kim_meetings where user_id = $1 and not hidden and created_at > $2 order by created_at desc limit 50`, [u.id, now - 30 * 86400_000]);
        if (env.worker) {
          for (const r of rows.filter((x) => !FINAL.has(x.status))) await refreshJob(db, f, env.worker, r, now);
        }
        return json(200, { meetings: rows.map(publicRow) });
      }

      case 'POST bot-stop': {
        const w = worker();
        const u = needUser();
        const row = await ownRow(db, u, req);
        const r = await callWorker(f, w, 'POST', `/api/meet-bot/stop/${encodeURIComponent(row.job_id)}`);
        if (r.status === 404) {
          await db.query(`update kim_meetings set status = 'gone', message = '', updated_at = $2 where job_id = $1`, [row.job_id, now]);
        } else if (!r.ok) {
          logWorker('stop', r);
          throw workerError(r.status);
        }
        return json(200, { ok: true });
      }

      case 'POST bot-refresh': {
        // fetch a failed job's result again from the worker; the meeting is never rejoined
        const w = worker();
        const u = needUser();
        const row = await ownRow(db, u, req);
        if (!['error', 'gone'].includes(row.status)) throw new HttpError(409, 'bot_not_failed');
        await pullStatus(db, f, w, row, now, { reopen: true });
        return json(200, { meeting: publicRow(row) });
      }

      case 'POST bot-claim': {
        // hand the result to exactly one device, which turns it into a document
        const u = needUser();
        const b = (await req.json().catch(() => ({}))) as { jobId?: unknown };
        const rows = await db.query<MeetingRow>(
          `update kim_meetings set imported = true, updated_at = $3 where job_id = $1 and user_id = $2 and status in ('done','error') and result is not null and result <> 'null'::jsonb and not imported returning *`,
          [String(b.jobId ?? ''), u.id, now],
        );
        if (!rows[0]) throw new HttpError(409, 'already_claimed');
        return json(200, { meeting: publicRow(rows[0]), result: rows[0].result });
      }

      case 'POST bot-dismiss': {
        const u = needUser();
        const row = await ownRow(db, u, req);
        await db.query(`update kim_meetings set hidden = true, updated_at = $2 where job_id = $1`, [row.job_id, now]);
        return json(200, { ok: true });
      }

      case 'POST bot-recover': {
        // bring back a job by its id (removed from the list, or sent before it was tracked);
        // the meeting is never rejoined: only its status is read again
        const w = worker();
        const u = needUser();
        const b = (await req.json().catch(() => ({}))) as { jobId?: unknown };
        const id = String(b.jobId ?? '').trim();
        if (!JOB_RE.test(id)) throw new HttpError(400, 'bad_job_id');
        let row = (await db.query<MeetingRow>(`select * from kim_meetings where job_id = $1`, [id]))[0];
        if (row && row.user_id !== u.id) throw new HttpError(404, 'not_found'); // another account's job: say nothing
        if (!row) {
          if (!RECOVERABLE_RE.test(id)) throw new HttpError(404, 'not_found');
          row = { job_id: id, user_id: u.id, event_id: null, title: '', meet_url: '', starts_at: null, status: 'error', message: '', result: null, imported: false, created_at: now, updated_at: now };
          const probe = await callWorker(f, w, 'GET', `/api/meet-bot/status/${encodeURIComponent(id)}`);
          if (probe.status === 404) throw new HttpError(404, 'not_found');
          if (!probe.ok) throw workerError(probe.status);
          const st = (await probe.json().catch(() => ({}))) as { result?: { title?: unknown } };
          row.title = typeof st.result?.title === 'string' ? st.result.title.slice(0, 200) : '';
          const ins = await db.query<MeetingRow>(
            `insert into kim_meetings (job_id, user_id, title, meet_url, status, message, created_at, updated_at) values ($1,$2,$3,'','error','',$4,$4) on conflict (job_id) do nothing returning *`,
            [id, u.id, row.title, now],
          );
          if (!ins[0]) throw new HttpError(404, 'not_found');
          row = ins[0];
        } else {
          await db.query(`update kim_meetings set hidden = false where job_id = $1`, [id]);
        }
        await pullStatus(db, f, w, row, now, { reopen: true });
        return json(200, { meeting: publicRow(row) });
      }

      default:
        throw new HttpError(404, 'unknown_op');
    }
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { code: e.code });
    console.error('calendar', e instanceof Error ? e.message : e);
    return json(500, { code: 'internal' });
  }
}

const schemaReady = new WeakMap<Db, Promise<void>>();
function ensureMeetSchema(db: Db) {
  let p = schemaReady.get(db);
  if (!p) {
    p = (async () => {
      for (const s of MEET_SCHEMA) await db.query(s);
    })();
    p.catch(() => schemaReady.delete(db));
    schemaReady.set(db, p);
  }
  return p;
}

function emailFromIdToken(t?: string): string | null {
  try {
    const p = JSON.parse(Buffer.from((t ?? '').split('.')[1] ?? '', 'base64url').toString('utf8')) as { email?: string };
    return typeof p.email === 'string' ? p.email.slice(0, 254) : null;
  } catch {
    return null;
  }
}

async function accessToken(db: Db, f: typeof fetch, g: NonNullable<MeetEnv['google']>, u: User) {
  const row = (await db.query<{ refresh: string }>(`select refresh from kim_google where user_id = $1`, [u.id]))[0];
  if (!row) throw new HttpError(409, 'google_not_connected');
  const rt = unseal(row.refresh, g.clientSecret);
  if (!rt) throw new HttpError(409, 'google_reconnect');
  const r = await f('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: g.clientId, client_secret: g.clientSecret, refresh_token: rt, grant_type: 'refresh_token' }),
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (j.error === 'invalid_grant') {
    // revoked or expired at Google: forget it so the app offers to reconnect
    await db.query(`delete from kim_google where user_id = $1`, [u.id]);
    throw new HttpError(409, 'google_reconnect');
  }
  if (!r.ok || !j.access_token) throw new HttpError(502, 'google_error');
  return j.access_token;
}

function callWorker(f: typeof fetch, w: NonNullable<MeetEnv['worker']>, method: string, path: string, body?: unknown) {
  return f(`${w.url.replace(/\/+$/, '')}${path}`, {
    method,
    headers: { authorization: `Bearer ${w.token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  }).catch(() => {
    throw new HttpError(502, 'bot_unreachable');
  });
}

interface MeetingRow {
  job_id: string;
  user_id: string;
  event_id: string | null;
  title: string;
  meet_url: string;
  starts_at: unknown;
  status: string;
  message: string | null;
  result: unknown;
  imported: boolean;
  elapsed_sec?: unknown;
  participants?: unknown;
  created_at: unknown;
  updated_at: unknown;
}
function publicRow(r: MeetingRow) {
  return {
    jobId: r.job_id,
    eventId: r.event_id,
    title: r.title,
    meetUrl: r.meet_url,
    startsAt: r.starts_at == null ? null : num(r.starts_at),
    status: r.status,
    message: r.message ?? '',
    // a failed job can still carry what was done before the failure (e.g. the transcript)
    ready: (r.status === 'done' || (r.status === 'error' && hasResult(r.result))) && !r.imported,
    imported: r.imported,
    elapsedSec: r.elapsed_sec == null ? null : num(r.elapsed_sec),
    participants: Array.isArray(r.participants) ? (r.participants as string[]) : [],
    createdAt: num(r.created_at),
  };
}

async function ownRow(db: Db, u: User, req: Request) {
  const b = (await req.json().catch(() => ({}))) as { jobId?: unknown };
  const row = (await db.query<MeetingRow>(`select * from kim_meetings where job_id = $1 and user_id = $2`, [String(b.jobId ?? ''), u.id]))[0];
  if (!row) throw new HttpError(404, 'not_found');
  return row;
}

/** A result worth turning into minutes: at least some transcript or summary. */
function hasResult(r: unknown): boolean {
  if (!r || typeof r !== 'object') return false;
  const o = r as { transcript?: unknown; summary?: unknown };
  return (Array.isArray(o.transcript) && o.transcript.length > 0) || (typeof o.summary === 'string' && o.summary.trim().length > 0);
}

function logWorker(what: string, r: Response) {
  // the worker's {"detail": …} goes to the server log only; it may echo input
  void r
    .clone()
    .json()
    .then((j: { detail?: unknown }) => console.error('meet worker', what, r.status, String(j?.detail ?? '').slice(0, 200)))
    .catch(() => console.error('meet worker', what, r.status));
}

type WorkerStatus = { status?: string; message?: string; result?: unknown; elapsed_sec?: unknown; participants?: unknown };

/** Ask the worker for a job's state and copy it onto the row (and the database). Throws when the worker can't answer. */
async function pullStatus(db: Db, f: typeof fetch, w: NonNullable<MeetEnv['worker']>, row: MeetingRow, now: number, opts: { reopen?: boolean } = {}) {
  const r = await callWorker(f, w, 'GET', `/api/meet-bot/status/${encodeURIComponent(row.job_id)}`);
  let fresh = false;
  if (r.status === 404) {
    row.status = 'gone';
    row.message = '';
  } else if (r.ok) {
    const s = (await r.json()) as WorkerStatus;
    const was = row.status;
    row.status = String(s.status ?? row.status).slice(0, 40);
    row.message = String(s.message ?? '').slice(0, 300);
    if (typeof s.elapsed_sec === 'number' && Number.isFinite(s.elapsed_sec)) row.elapsed_sec = Math.max(0, Math.round(s.elapsed_sec));
    if (Array.isArray(s.participants)) row.participants = s.participants.filter((x) => typeof x === 'string').slice(0, 100).map((x) => x.slice(0, 120));
    if (row.status === 'done') {
      row.result = s.result ?? null;
      // a failed job that the worker has since finished: its full minutes replace the error
      fresh = !!opts.reopen && was !== 'done';
    } else if (row.status === 'error' && hasResult(s.result)) row.result = s.result;
  } else {
    logWorker('status', r);
    throw workerError(r.status);
  }
  if (fresh) row.imported = false;
  await db.query(
    `update kim_meetings set status = $2, message = $3, result = coalesce($4::jsonb, result), elapsed_sec = coalesce($5, elapsed_sec), participants = coalesce($6::jsonb, participants), imported = case when $8 then false else imported end, updated_at = $7 where job_id = $1`,
    [row.job_id, row.status, row.message, row.status === 'done' || (row.status === 'error' && hasResult(row.result)) ? JSON.stringify(row.result ?? null) : null, row.elapsed_sec ?? null, row.participants ? JSON.stringify(row.participants) : null, now, fresh],
  );
}

async function refreshJob(db: Db, f: typeof fetch, w: NonNullable<MeetEnv['worker']>, row: MeetingRow, now: number) {
  try {
    await pullStatus(db, f, w, row, now);
  } catch {
    /* worker unreachable or erroring: keep the last known state */
  }
}
