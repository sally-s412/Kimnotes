/**
 * KimNotes sync API: accounts, change sync, assets, sharing, version history.
 * One function (api/sync.ts) routes by `?op=`; Vercel's Hobby plan caps the number of functions.
 *
 * Model: every synced record is a row in kim_items (kind: folder | notebook | page | recording | pref).
 * Each write gets a new value from one global sequence, so a device pulls "everything after seq N".
 * Writes use optimistic concurrency: the client sends the server rev it last saw; a mismatch is a
 * conflict and the client keeps both versions (pages) or merges (notebook page order).
 */
import { createSession, hashPassword, login, newId, newToken, normEmail, readCookie, sessionCookie, sha256, userFromRequest, validEmail, type User } from './auth.js';
import { ensureSchema, num, type Db } from './db.js';

export interface SyncEnv {
  /** optional: require this code to create an account */
  signupCode?: string;
  /** set cookies with the Secure flag (true on https) */
  secure: boolean;
  now?: () => number;
}

export const LIMITS = {
  body: 4_300_000,
  item: 3_500_000,
  pullBytes: 3_000_000,
  pullRows: 200,
  pushItems: 200,
  chunk: 1_400_000, // base64 chars per asset chunk
  assetSize: 200 * 1024 * 1024,
  versionGapMs: 10 * 60_000,
  versionsPerPage: 100,
};

type Kind = 'folder' | 'notebook' | 'page' | 'recording' | 'pref';
const KINDS: Kind[] = ['folder', 'notebook', 'page', 'recording', 'pref'];
type Role = 'owner' | 'editor' | 'viewer';
/** Notebook fields an editor (not the owner) may change. The rest are the owner's. */
const EDITOR_FIELDS = ['title', 'pageOrder', 'paper', 'updatedAt'];

interface ItemRow {
  kind: Kind;
  id: string;
  owner_id: string;
  notebook_id: string | null;
  data: Record<string, unknown> | null;
  rev: number;
  seq: unknown;
  deleted: boolean;
}
export interface PushItem {
  kind: Kind;
  id: string;
  baseRev: number;
  deleted?: boolean;
  data?: Record<string, unknown> | null;
}
export type PushResult =
  | { kind: Kind; id: string; ok: true; rev: number; seq: number }
  | { kind: Kind; id: string; conflict: true; server: { rev: number; deleted: boolean; data: unknown } }
  | { kind: Kind; id: string; error: 'forbidden' | 'missing_notebook' | 'too_large' | 'invalid' };

class HttpError extends Error {
  status: number;
  code: string;
  extra?: Record<string, unknown>;
  constructor(status: number, code: string, extra?: Record<string, unknown>) {
    super(code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

/* ───────── access ───────── */
async function notebookRow(db: Db, id: string) {
  return (await db.query<ItemRow>(`select * from kim_items where kind = 'notebook' and id = $1`, [id]))[0] ?? null;
}
export async function roleFor(db: Db, user: User | null, notebookId: string): Promise<Role | null> {
  if (!user) return null;
  const nb = await notebookRow(db, notebookId);
  if (!nb || nb.deleted) return null;
  if (nb.owner_id === user.id) return 'owner';
  const s = (await db.query<{ role: Role }>(`select role from kim_shares where notebook_id = $1 and email = $2 and not deleted`, [notebookId, user.email]))[0];
  return s ? s.role : null;
}
const canEdit = (r: Role | null) => r === 'owner' || r === 'editor';

/* ───────── push ───────── */
async function pushOne(db: Db, user: User, it: PushItem, now: number): Promise<PushResult> {
  const base = { kind: it.kind, id: it.id };
  if (!KINDS.includes(it.kind) || typeof it.id !== 'string' || !it.id || it.id.length > 100 || !Number.isInteger(it.baseRev)) return { ...base, error: 'invalid' };
  const deleted = !!it.deleted;
  if (!deleted && (!it.data || typeof it.data !== 'object')) return { ...base, error: 'invalid' };
  let data = deleted ? null : it.data!;
  if (data && JSON.stringify(data).length > LIMITS.item) return { ...base, error: 'too_large' };
  const cur = (await db.query<ItemRow>(`select * from kim_items where kind = $1 and id = $2`, [it.kind, it.id]))[0] ?? null;

  let owner = user.id;
  let notebookId: string | null = null;
  if (it.kind === 'folder' || it.kind === 'pref') {
    if (cur && cur.owner_id !== user.id) return { ...base, error: 'forbidden' };
  } else if (it.kind === 'notebook') {
    notebookId = it.id;
    if (cur && !(cur.deleted && cur.owner_id === user.id)) {
      const role = cur.deleted ? null : await roleFor(db, user, it.id);
      if (!canEdit(role)) return { ...base, error: 'forbidden' };
      owner = cur.owner_id;
      if (role === 'editor') {
        if (deleted) return { ...base, error: 'forbidden' };
        const keep = { ...(cur.data ?? {}) };
        for (const k of EDITOR_FIELDS) if (k in data!) keep[k] = data![k];
        data = keep;
      }
    }
  } else {
    // page / recording: belongs to a notebook the user can edit
    notebookId = (data?.notebookId as string | undefined) ?? cur?.notebook_id ?? null;
    if (!notebookId) return { ...base, error: 'invalid' };
    const nb = await notebookRow(db, notebookId);
    if (!nb || nb.deleted) return { ...base, error: 'missing_notebook' };
    if (!canEdit(await roleFor(db, user, notebookId))) return { ...base, error: 'forbidden' };
    if (cur && cur.notebook_id && cur.notebook_id !== notebookId && !canEdit(await roleFor(db, user, cur.notebook_id))) return { ...base, error: 'forbidden' };
    owner = nb.owner_id;
  }

  const dataJson = data ? JSON.stringify(data) : null;
  let rows: { rev: number; seq: unknown }[];
  if (!cur) {
    if (deleted) return { ...base, ok: true, rev: 0, seq: 0 };
    rows = await db.query(
      `insert into kim_items (kind, id, owner_id, notebook_id, data, rev, seq, deleted, updated_at, updated_by)
       values ($1, $2, $3, $4, $5::jsonb, 1, nextval('kim_seq'), false, $6, $7)
       on conflict (kind, id) do nothing returning rev, seq`,
      [it.kind, it.id, owner, notebookId, dataJson, now, user.id],
    );
  } else {
    if (cur.rev !== it.baseRev) {
      if (cur.deleted && deleted) return { ...base, ok: true, rev: cur.rev, seq: num(cur.seq) };
      return { ...base, conflict: true, server: { rev: cur.rev, deleted: cur.deleted, data: cur.data } };
    }
    if (it.kind === 'page' && !cur.deleted && cur.data) {
      // version history: keep the state being replaced, at most one snapshot per gap
      await db.query(
        `insert into kim_versions (page_id, notebook_id, rev, data, created_at, author_id)
         select id, notebook_id, rev, data, $3, updated_by from kim_items
         where kind = 'page' and id = $1 and rev = $2
           and not exists (select 1 from kim_versions where page_id = $1 and created_at > $4)`,
        [it.id, it.baseRev, now, now - LIMITS.versionGapMs],
      );
    }
    rows = await db.query(
      `update kim_items set data = $4::jsonb, rev = rev + 1, seq = nextval('kim_seq'), deleted = $5, updated_at = $6, updated_by = $7, owner_id = $8, notebook_id = $9
       where kind = $1 and id = $2 and rev = $3 returning rev, seq`,
      [it.kind, it.id, it.baseRev, dataJson, deleted, now, user.id, owner, notebookId],
    );
  }
  if (!rows.length) {
    const s = (await db.query<ItemRow>(`select * from kim_items where kind = $1 and id = $2`, [it.kind, it.id]))[0];
    return { ...base, conflict: true, server: { rev: s?.rev ?? 0, deleted: !!s?.deleted, data: s?.data ?? null } };
  }
  if (it.kind === 'notebook' && deleted) {
    // the notebook is gone for everyone: its pages, recordings, shares, links and history
    await db.query(`update kim_items set deleted = true, data = null, rev = rev + 1, seq = nextval('kim_seq'), updated_at = $2 where notebook_id = $1 and kind in ('page','recording') and not deleted`, [it.id, now]);
    await db.query(`update kim_shares set deleted = true, seq = nextval('kim_seq') where notebook_id = $1 and not deleted`, [it.id]);
    await db.query(`update kim_links set revoked = true where notebook_id = $1`, [it.id]);
    await db.query(`delete from kim_versions where notebook_id = $1`, [it.id]);
  }
  if (it.kind === 'page' && !deleted && Math.random() < 0.05) {
    await db.query(
      `delete from kim_versions where page_id = $1 and id not in (select id from kim_versions where page_id = $1 order by created_at desc limit $2)`,
      [it.id, LIMITS.versionsPerPage],
    );
  }
  return { ...base, ok: true, rev: rows[0].rev, seq: num(rows[0].seq) };
}

/** Order matters: folders and notebooks before what lives in them. */
const PUSH_ORDER: Record<Kind, number> = { pref: 0, folder: 1, notebook: 2, page: 3, recording: 4 };

export async function push(db: Db, user: User, items: PushItem[], now: number): Promise<PushResult[]> {
  const sorted = [...items].sort((a, b) => (PUSH_ORDER[a.kind] ?? 9) - (PUSH_ORDER[b.kind] ?? 9) || (a.deleted ? 1 : 0) - (b.deleted ? 1 : 0));
  const out: PushResult[] = [];
  for (const it of sorted) out.push(await pushOne(db, user, it, now));
  return out;
}

/* ───────── pull ───────── */
export interface PulledItem {
  kind: Kind;
  id: string;
  notebookId: string | null;
  data: unknown;
  rev: number;
  seq: number;
  deleted: boolean;
  mine: boolean;
}
export async function pull(db: Db, user: User, since: number, notebookId?: string) {
  let rows: ItemRow[];
  if (notebookId) {
    if (!(await roleFor(db, user, notebookId))) throw new HttpError(403, 'forbidden');
    rows = await db.query<ItemRow>(
      `select * from kim_items where (notebook_id = $1 or (kind = 'notebook' and id = $1)) and seq > $2 order by seq limit $3`,
      [notebookId, since, LIMITS.pullRows],
    );
  } else {
    rows = await db.query<ItemRow>(
      `select * from kim_items i where i.seq > $2 and (
         i.owner_id = $1 or i.notebook_id in (select notebook_id from kim_shares where email = $3 and not deleted))
       order by seq limit $4`,
      [user.id, since, user.email, LIMITS.pullRows],
    );
  }
  const items: PulledItem[] = [];
  let bytes = 0;
  let more = rows.length === LIMITS.pullRows;
  for (const r of rows) {
    const size = r.data ? JSON.stringify(r.data).length : 0;
    if (items.length && bytes + size > LIMITS.pullBytes) {
      more = true;
      break;
    }
    bytes += size;
    items.push({ kind: r.kind, id: r.id, notebookId: r.notebook_id, data: r.deleted ? null : r.data, rev: r.rev, seq: num(r.seq), deleted: r.deleted, mine: r.owner_id === user.id });
  }
  let cursor = items.length ? items[items.length - 1].seq : since;
  let shares: { notebookId: string; role: Role; deleted: boolean; ownerEmail: string | null; seq: number }[] = [];
  if (!notebookId) {
    const s = await db.query<{ notebook_id: string; role: Role; deleted: boolean; seq: unknown; owner_email: string | null }>(
      `select s.notebook_id, s.role, s.deleted, s.seq, u.email as owner_email
       from kim_shares s left join kim_items n on n.kind = 'notebook' and n.id = s.notebook_id left join kim_users u on u.id = n.owner_id
       where s.email = $1 and s.seq > $2 order by s.seq`,
      [user.email, since],
    );
    shares = s.map((x) => ({ notebookId: x.notebook_id, role: x.role, deleted: x.deleted, ownerEmail: x.owner_email, seq: num(x.seq) }));
    if (!more) for (const x of shares) cursor = Math.max(cursor, x.seq);
  }
  return { items, shares, cursor, more };
}

/* ───────── assets ───────── */
const B64 = /^[A-Za-z0-9+/]*={0,2}$/;
async function assetAccess(db: Db, user: User | null, assetId: string, linkToken: string | null): Promise<boolean> {
  const refs = await db.query<{ notebook_id: string }>(`select notebook_id from kim_asset_refs where asset_id = $1`, [assetId]);
  if (linkToken) {
    const l = (await db.query<{ notebook_id: string }>(`select notebook_id from kim_links where token = $1 and not revoked`, [sha256(linkToken)]))[0];
    if (l && refs.some((r) => r.notebook_id === l.notebook_id)) return true;
  }
  for (const r of refs) if (await roleFor(db, user, r.notebook_id)) return true;
  const own = (await db.query<{ owner_id: string }>(`select owner_id from kim_assets where id = $1`, [assetId]))[0];
  return !!user && own?.owner_id === user.id;
}

/* ───────── router ───────── */
async function body(req: Request): Promise<Record<string, unknown>> {
  if (Number(req.headers.get('content-length') ?? 0) > LIMITS.body) throw new HttpError(413, 'too_large');
  try {
    const b = await req.json();
    if (!b || typeof b !== 'object') throw new Error();
    return b as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'bad_json');
  }
}
const str = (x: unknown, max = 500) => (typeof x === 'string' && x.length <= max ? x : null);

export async function handleSync(req: Request, db: Db, env: SyncEnv): Promise<Response> {
  const now = (env.now ?? Date.now)();
  const url = new URL(req.url);
  const op = url.searchParams.get('op') ?? '';
  try {
    if (req.method === 'POST' && req.headers.get('x-kim-sync') !== '1') throw new HttpError(403, 'csrf'); // blocks cross-site form posts
    await ensureSchema(db);
    const user = await userFromRequest(db, req);
    const needUser = () => {
      if (!user) throw new HttpError(401, 'signed_out');
      return user;
    };

    switch (`${req.method} ${op}`) {
      case 'GET status':
        return json(200, { ok: true, signupNeedsCode: !!env.signupCode, user: user ? { email: user.email } : null });

      case 'POST signup': {
        const b = await body(req);
        const email = normEmail(b.email);
        const password = str(b.password, 200) ?? '';
        if (!validEmail(email)) throw new HttpError(400, 'bad_email');
        if (password.length < 8) throw new HttpError(400, 'weak_password');
        if (env.signupCode && str(b.code, 200) !== env.signupCode) throw new HttpError(403, 'bad_signup_code');
        const id = newId();
        const rows = await db.query(`insert into kim_users (id, email, pw, created_at) values ($1, $2, $3, $4) on conflict (email) do nothing returning id`, [id, email, await hashPassword(password), now]);
        if (!rows.length) throw new HttpError(409, 'email_taken');
        const token = await createSession(db, id);
        return json(200, { user: { email } }, { 'set-cookie': sessionCookie(token, env.secure) });
      }
      case 'POST login': {
        const b = await body(req);
        const r = await login(db, normEmail(b.email), str(b.password, 200) ?? '');
        if (!r.ok) throw new HttpError(r.reason === 'locked' ? 429 : 401, r.reason === 'locked' ? 'locked' : 'bad_login', r.retryAfter ? { retryAfter: r.retryAfter } : undefined);
        const token = await createSession(db, r.user.id);
        return json(200, { user: { email: r.user.email } }, { 'set-cookie': sessionCookie(token, env.secure) });
      }
      case 'POST logout': {
        const t = readCookie(req);
        if (t) await db.query(`delete from kim_sessions where token = $1`, [sha256(t)]);
        return json(200, { ok: true }, { 'set-cookie': sessionCookie(null, env.secure) });
      }
      case 'POST password': {
        const u = needUser();
        const b = await body(req);
        const next = str(b.newPassword, 200) ?? '';
        if (next.length < 8) throw new HttpError(400, 'weak_password');
        const r = await login(db, u.email, str(b.password, 200) ?? '');
        if (!r.ok) throw new HttpError(401, 'bad_login');
        await db.query(`update kim_users set pw = $2 where id = $1`, [u.id, await hashPassword(next)]);
        // sign out every other device
        await db.query(`delete from kim_sessions where user_id = $1 and token <> $2`, [u.id, sha256(readCookie(req) ?? '')]);
        return json(200, { ok: true });
      }
      case 'POST delete-account': {
        const u = needUser();
        const b = await body(req);
        const r = await login(db, u.email, str(b.password, 200) ?? '');
        if (!r.ok) throw new HttpError(401, 'bad_login');
        const nbs = (await db.query<{ id: string }>(`select id from kim_items where kind = 'notebook' and owner_id = $1`, [u.id])).map((x) => x.id);
        for (const id of nbs) {
          await db.query(`update kim_shares set deleted = true, seq = nextval('kim_seq') where notebook_id = $1`, [id]);
          await db.query(`delete from kim_links where notebook_id = $1`, [id]);
          await db.query(`delete from kim_versions where notebook_id = $1`, [id]);
          await db.query(`delete from kim_asset_refs where notebook_id = $1`, [id]);
        }
        await db.query(`delete from kim_items where owner_id = $1`, [u.id]);
        await db.query(`delete from kim_shares where email = $1`, [u.email]);
        await db.query(`delete from kim_chunks where asset_id in (select id from kim_assets where owner_id = $1)`, [u.id]);
        await db.query(`delete from kim_asset_refs where asset_id in (select id from kim_assets where owner_id = $1)`, [u.id]);
        await db.query(`delete from kim_assets where owner_id = $1`, [u.id]);
        await db.query(`delete from kim_users where id = $1`, [u.id]); // sessions cascade
        return json(200, { ok: true }, { 'set-cookie': sessionCookie(null, env.secure) });
      }

      case 'POST push': {
        const u = needUser();
        const b = await body(req);
        if (!Array.isArray(b.items) || b.items.length > LIMITS.pushItems) throw new HttpError(400, 'bad_items');
        return json(200, { results: await push(db, u, b.items as PushItem[], now) });
      }
      case 'GET changes': {
        const u = needUser();
        const since = Math.max(0, Number(url.searchParams.get('since') ?? 0) || 0);
        return json(200, await pull(db, u, since, url.searchParams.get('notebook') ?? undefined));
      }

      case 'POST asset-status': {
        const u = needUser();
        const b = await body(req);
        const ids = Array.isArray(b.ids) ? (b.ids as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 500) : [];
        const nb = str(b.notebookId, 100);
        const rows = ids.length ? await db.query<{ id: string }>(`select id from kim_assets where id = any($1::text[]) and complete`, [ids]) : [];
        const complete: string[] = [];
        const canRef = nb ? canEdit(await roleFor(db, u, nb)) : false;
        for (const r of rows) {
          if (!(await assetAccess(db, u, r.id, null))) continue;
          if (canRef) await db.query(`insert into kim_asset_refs (asset_id, notebook_id) values ($1, $2) on conflict do nothing`, [r.id, nb]);
          complete.push(r.id);
        }
        return json(200, { complete });
      }
      case 'POST asset-put': {
        const u = needUser();
        const b = await body(req);
        const id = str(b.id, 100);
        const nb = str(b.notebookId, 100);
        const mime = str(b.mime, 100) ?? 'application/octet-stream';
        const size = Number(b.size);
        const chunks = Number(b.chunks);
        const idx = Number(b.idx);
        const data = str(b.data, LIMITS.chunk);
        if (!id || !nb || data === null || !B64.test(data) || !Number.isInteger(size) || size < 0 || size > LIMITS.assetSize || !Number.isInteger(chunks) || chunks < 1 || chunks > 200 || !Number.isInteger(idx) || idx < 0 || idx >= chunks) throw new HttpError(400, 'bad_asset');
        if (!canEdit(await roleFor(db, u, nb))) throw new HttpError(403, 'forbidden');
        await db.query(`insert into kim_assets (id, owner_id, mime, size, chunks, created_at) values ($1, $2, $3, $4, $5, $6) on conflict (id) do nothing`, [id, u.id, mime, size, chunks, now]);
        const a = (await db.query<{ owner_id: string; complete: boolean; chunks: number }>(`select owner_id, complete, chunks from kim_assets where id = $1`, [id]))[0];
        if (a.complete) {
          // same content already stored (ids are per file); only record the reference
          if (await assetAccess(db, u, id, null)) await db.query(`insert into kim_asset_refs (asset_id, notebook_id) values ($1, $2) on conflict do nothing`, [id, nb]);
          return json(200, { ok: true, complete: true });
        }
        if (a.owner_id !== u.id || a.chunks !== chunks) throw new HttpError(403, 'forbidden');
        await db.query(`insert into kim_chunks (asset_id, idx, data) values ($1, $2, $3) on conflict (asset_id, idx) do update set data = excluded.data`, [id, idx, data]);
        await db.query(`insert into kim_asset_refs (asset_id, notebook_id) values ($1, $2) on conflict do nothing`, [id, nb]);
        const have = num((await db.query<{ n: unknown }>(`select count(*) as n from kim_chunks where asset_id = $1`, [id]))[0]?.n);
        const complete = have >= chunks;
        if (complete) await db.query(`update kim_assets set complete = true where id = $1`, [id]);
        return json(200, { ok: true, complete });
      }
      case 'GET asset': {
        const id = url.searchParams.get('id') ?? '';
        const idx = Number(url.searchParams.get('idx') ?? 0);
        const a = (await db.query<{ mime: string; size: number; chunks: number; complete: boolean }>(`select mime, size, chunks, complete from kim_assets where id = $1`, [id]))[0];
        if (!a || !a.complete || !(await assetAccess(db, user, id, url.searchParams.get('token')))) throw new HttpError(404, 'not_found');
        const c = (await db.query<{ data: string }>(`select data from kim_chunks where asset_id = $1 and idx = $2`, [id, idx]))[0];
        if (!c) throw new HttpError(404, 'not_found');
        return json(200, { mime: a.mime, size: num(a.size), chunks: num(a.chunks), data: c.data });
      }

      case 'GET shares': {
        const u = needUser();
        const nb = url.searchParams.get('notebook') ?? '';
        const role = await roleFor(db, u, nb);
        if (!role) throw new HttpError(403, 'forbidden');
        const owner = (await db.query<{ email: string }>(`select u.email from kim_items n join kim_users u on u.id = n.owner_id where n.kind = 'notebook' and n.id = $1`, [nb]))[0];
        const members = await db.query<{ email: string; role: Role }>(`select email, role from kim_shares where notebook_id = $1 and not deleted order by created_at`, [nb]);
        const links = role === 'owner' ? await db.query<{ created_at: unknown }>(`select created_at from kim_links where notebook_id = $1 and not revoked`, [nb]) : [];
        return json(200, { role, owner: owner?.email ?? null, members, hasLink: links.length > 0 });
      }
      case 'POST share': {
        const u = needUser();
        const b = await body(req);
        const nb = str(b.notebookId, 100) ?? '';
        const email = normEmail(b.email);
        const role = b.role === 'editor' ? 'editor' : b.role === 'viewer' ? 'viewer' : null;
        if ((await roleFor(db, u, nb)) !== 'owner') throw new HttpError(403, 'forbidden');
        if (!validEmail(email)) throw new HttpError(400, 'bad_email');
        if (email === u.email) throw new HttpError(400, 'self_share');
        if (b.remove === true) {
          await db.query(`update kim_shares set deleted = true, seq = nextval('kim_seq') where notebook_id = $1 and email = $2`, [nb, email]);
        } else {
          if (!role) throw new HttpError(400, 'bad_role');
          await db.query(
            `insert into kim_shares (notebook_id, email, role, seq, deleted, created_at) values ($1, $2, $3, nextval('kim_seq'), false, $4)
             on conflict (notebook_id, email) do update set role = excluded.role, deleted = false, seq = nextval('kim_seq')`,
            [nb, email, role, now],
          );
        }
        return json(200, { ok: true });
      }
      case 'POST link': {
        const u = needUser();
        const b = await body(req);
        const nb = str(b.notebookId, 100) ?? '';
        if ((await roleFor(db, u, nb)) !== 'owner') throw new HttpError(403, 'forbidden');
        await db.query(`update kim_links set revoked = true where notebook_id = $1`, [nb]);
        if (b.revoke === true) return json(200, { ok: true });
        // only the hash is stored: the full link is shown once, when it is created
        const token = newToken();
        await db.query(`insert into kim_links (token, notebook_id, created_at) values ($1, $2, $3)`, [sha256(token), nb, now]);
        return json(200, { token });
      }
      case 'GET view': {
        const token = url.searchParams.get('token') ?? '';
        const l = (await db.query<{ notebook_id: string }>(`select notebook_id from kim_links where token = $1 and not revoked`, [sha256(token)]))[0];
        const nb = l ? await notebookRow(db, l.notebook_id) : null;
        if (!l || !nb || nb.deleted) throw new HttpError(404, 'not_found');
        const pages = await db.query<{ id: string; data: Record<string, unknown> }>(`select id, data from kim_items where kind = 'page' and notebook_id = $1 and not deleted`, [l.notebook_id]);
        const order = ((nb.data?.pageOrder as string[] | undefined) ?? []).filter((id) => pages.some((p) => p.id === id));
        const byId = new Map(pages.map((p) => [p.id, p.data]));
        const { title, kind, paper, cover } = (nb.data ?? {}) as Record<string, unknown>;
        return json(200, { notebook: { id: l.notebook_id, title, kind, paper, cover, pageOrder: order }, pages: order.map((id) => byId.get(id)) });
      }

      case 'GET versions': {
        const u = needUser();
        const pageId = url.searchParams.get('page') ?? '';
        const p = (await db.query<{ notebook_id: string }>(`select notebook_id from kim_items where kind = 'page' and id = $1`, [pageId]))[0];
        if (!p || !(await roleFor(db, u, p.notebook_id))) throw new HttpError(403, 'forbidden');
        const rows = await db.query<{ id: unknown; rev: number; created_at: unknown; email: string | null }>(
          `select v.id, v.rev, v.created_at, u.email from kim_versions v left join kim_users u on u.id = v.author_id where v.page_id = $1 order by v.created_at desc limit $2`,
          [pageId, LIMITS.versionsPerPage],
        );
        return json(200, { versions: rows.map((r) => ({ id: num(r.id), rev: r.rev, createdAt: num(r.created_at), author: r.email })) });
      }
      case 'GET version': {
        const u = needUser();
        const v = (await db.query<{ notebook_id: string; data: unknown; created_at: unknown }>(`select notebook_id, data, created_at from kim_versions where id = $1`, [Number(url.searchParams.get('id'))]))[0];
        if (!v || !(await roleFor(db, u, v.notebook_id))) throw new HttpError(404, 'not_found');
        return json(200, { data: v.data, createdAt: num(v.created_at) });
      }
      default:
        throw new HttpError(404, 'unknown_op');
    }
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { code: e.code, ...e.extra });
    console.error('sync', op, e instanceof Error ? e.message : e);
    return json(500, { code: 'internal' });
  }
}
