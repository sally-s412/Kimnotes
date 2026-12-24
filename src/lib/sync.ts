// Multi-device sync engine. The library stays local-first: everything is saved to
// IndexedDB as before, and when the person signs in, this engine copies changes to and
// from the server (/api/sync) in the background.
//
// Change detection needs no hooks in the write paths: the `sync` store records, for each
// item, the server revision and a signature of the local copy that matched it. A scan
// finds items whose signature moved (changed here), items with no record (new here) and
// records whose item is gone (deleted here). Conflicts never lose work: a page edited on
// two devices keeps both versions; a notebook's page order is merged.
import { create } from 'zustand';
import * as DB from './db';
import type { SyncRecord } from './db';
import { closeTabsFor, navigate, seedLibrary, t, toast, updateSettings, useApp } from './store';
import { pageSearchText, uid } from './text';
import type { Asset, Folder, Notebook, Page, Recording } from './types';
import { assetIdsOf, b64ToBytes, bytesToB64, lockForSync, mergeOrder, notebookFromServer, sameJson, sigOf, toWire, type ShareInfo, type SyncKind } from './syncCore';

const API = '/api/sync';
const POLL_MS = 20_000;
const LOCAL_DEBOUNCE_MS = 3_000;
const BATCH_ITEMS = 150;
const BATCH_BYTES = 3_300_000;
const ITEM_MAX = 3_400_000;
const CHUNK_BYTES = 1_000_000;
const ASSET_MAX = 200 * 1024 * 1024;
const KIND_ORDER: Record<SyncKind, number> = { pref: 0, folder: 1, notebook: 2, page: 3, recording: 4 };

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'error';
interface SyncState {
  /** null: not checked yet; false: this deployment has no sync server */
  configured: boolean | null;
  signupNeedsCode: boolean;
  user: { email: string } | null;
  status: SyncStatus;
  lastSync: number;
  error?: string;
  /** items the server refused (too large, no permission) */
  skipped: number;
  /** the last attempt to reach the server failed (offline) */
  unreachable: boolean;
}
export const useSync = create<SyncState>(() => ({ configured: null, signupNeedsCode: false, user: null, status: 'off', lastSync: 0, skipped: 0, unreachable: false }));
const setS = useSync.setState;

export class SyncError extends Error {
  status: number;
  code: string;
  body: Record<string, unknown>;
  constructor(status: number, code: string, body: Record<string, unknown> = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

async function api<T = Record<string, unknown>>(op: string, opts: { body?: unknown; qs?: string; method?: 'GET' | 'POST' } = {}): Promise<T> {
  const method = opts.method ?? (opts.body !== undefined ? 'POST' : 'GET');
  const headers: Record<string, string> = {};
  if (method === 'POST') {
    headers['x-kim-sync'] = '1';
    headers['content-type'] = 'application/json';
  }
  const r = await fetch(`${API}?op=${op}${opts.qs ?? ''}`, { method, headers, body: method === 'POST' ? JSON.stringify(opts.body ?? {}) : undefined, credentials: 'same-origin', cache: 'no-store' });
  let j: Record<string, unknown> = {};
  try {
    j = await r.json();
  } catch {
    if (!r.ok) throw new SyncError(r.status, r.status === 404 ? 'not_configured' : `http_${r.status}`);
  }
  if (!r.ok) throw new SyncError(r.status, String(j.code ?? `http_${r.status}`), j);
  return j as T;
}

/* ───────── local sync state ───────── */
async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await (await DB.db()).get('meta', key)) as T | undefined;
}
async function setMeta(key: string, v: unknown) {
  const d = await DB.db();
  if (v === undefined) await d.delete('meta', key);
  else await d.put('meta', v, key);
}
async function putRecord(r: SyncRecord) {
  await (await DB.db()).put('sync', r);
}
async function dropRecord(key: string) {
  await (await DB.db()).delete('sync', key);
}
async function dropNotebookRecords(nbId: string) {
  const d = await DB.db();
  const keys = await d.getAllKeysFromIndex('sync', 'byNotebook', nbId);
  const tx = d.transaction('sync', 'readwrite');
  await Promise.all([...keys.map((k) => tx.store.delete(k)), tx.done]);
}
type Shares = Record<string, ShareInfo>;
const getShares = async () => (await getMeta<Shares>('syncShares')) ?? {};

/* ───────── account ───────── */
// Remembered on this device so the app opens offline for someone already signed in,
// and so the login screen still shows offline on a deployment that has accounts.
const LS_ACCOUNT = 'kimnotes.account';
const LS_CONFIGURED = 'kimnotes.syncConfigured';
const remember = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* private mode */
  }
};
const recall = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
/** Whether this deployment has accounts, as last seen (null: never reached the server). */
export const knownConfigured = () => (recall(LS_CONFIGURED) === null ? null : recall(LS_CONFIGURED) === '1');

function setUser(user: { email: string } | null) {
  remember(LS_ACCOUNT, user?.email ?? null);
  const status = useSync.getState().status;
  setS({ user, status: user ? (status === 'off' ? 'idle' : status) : 'off' });
}

export async function checkAccount() {
  try {
    const s = await api<{ ok: boolean; configured?: boolean; signupNeedsCode?: boolean; user: { email: string } | null }>('status');
    if (s.configured === false || !s.ok) {
      remember(LS_CONFIGURED, '0');
      setS({ configured: false, user: null, status: 'off', unreachable: false });
      return;
    }
    remember(LS_CONFIGURED, '1');
    setS({ configured: true, signupNeedsCode: !!s.signupNeedsCode, unreachable: false });
    if (s.user) await adoptAccount(s.user.email);
    setUser(s.user);
  } catch (e) {
    if (e instanceof SyncError) {
      // no sync server on this deployment: the app works on the device alone
      remember(LS_CONFIGURED, '0');
      setS({ configured: false, user: null, status: 'off', unreachable: false });
    } else {
      // offline: keep what this device knew
      setS({ unreachable: true });
    }
  }
}

/**
 * The library on a device belongs to one account. Signing in as someone else first
 * clears what the previous account left here (it is safe on the server).
 */
async function adoptAccount(email: string) {
  const prev = await getMeta<string>('syncAccount');
  if (prev && prev !== email) await wipeLocalLibrary();
  if (prev !== email) await setMeta('syncAccount', email);
}

export async function signUp(email: string, password: string, code?: string) {
  const r = await api<{ user: { email: string } }>('signup', { body: { email, password, code } });
  await adoptAccount(r.user.email);
  // a brand-new account starts with the sample notebooks, unless this device already has notes
  const d = await DB.db();
  if ((await d.count('notebooks')) === 0) await seedLibrary().catch((e) => console.error('seed failed', e));
  setUser(r.user);
  setS({ error: undefined });
  void syncNow();
}
export async function signIn(email: string, password: string) {
  const r = await api<{ user: { email: string } }>('login', { body: { email, password } });
  await adoptAccount(r.user.email);
  setUser(r.user);
  setS({ error: undefined });
  void syncNow();
}

/** Send what is left before signing out. False when something could not reach the server. */
export async function syncBeforeSignOut(): Promise<boolean> {
  if (!navigator.onLine) return false;
  await syncNow();
  const st = useSync.getState();
  if (st.status === 'error') return false;
  const pending = (await snapshotPending()) > 0;
  return !pending;
}

/** Sign out: the notes stay in the account and are removed from this device. */
export async function signOut() {
  await running?.catch(() => {});
  await api('logout', { body: {} }).catch(() => {});
  await wipeLocalLibrary();
  setUser(null);
  setS({ lastSync: 0, error: undefined, skipped: 0 });
}
export async function changePassword(password: string, newPassword: string) {
  await api('password', { body: { password, newPassword } });
}
export async function deleteAccount(password: string) {
  await api('delete-account', { body: { password } });
  await wipeLocalLibrary();
  setUser(null);
  setS({ lastSync: 0 });
}

/** Remove every notebook, folder, file and sync record from this device. */
async function wipeLocalLibrary() {
  const { sessions } = await import('../editor/session');
  sessions.clear();
  const d = await DB.db();
  const stores = ['folders', 'notebooks', 'pages', 'assets', 'recordings', 'pageText', 'sync'] as const;
  const tx = d.transaction([...stores], 'readwrite');
  await Promise.all([...stores.map((n) => tx.objectStore(n).clear()), tx.done]);
  for (const k of ['syncCursor', 'syncShares', 'syncAccount']) await setMeta(k, undefined);
  // the old owner-less quick-note draft must not pass to whoever signs in next
  remember('kimnotes.quickDraft', null);
  useApp.setState({ folders: [], notebooks: [] });
  updateSettings({ tabs: [], activeTab: 0, lock: undefined });
  navigate({ name: 'library', folderId: null });
}

/**
 * Whether this notebook (or one of its pages) has local changes the server has not
 * confirmed yet. Used for the per-note sync status line.
 */
export async function notebookPending(nbId: string): Promise<boolean> {
  const d = await DB.db();
  const [nb, pages, recs] = await Promise.all([d.get('notebooks', nbId), DB.getPages(nbId), d.getAllFromIndex('sync', 'byNotebook', nbId)]);
  if (!nb) return false;
  if (nb.shared?.role === 'viewer') return false;
  const rec = new Map(recs.map((r) => [r.key, r]));
  const nbRec = (await d.get('sync', `notebook:${nbId}`)) ?? null;
  if (!nbRec || nbRec.sig !== sigOf('notebook', nb, !nb.shared)) return true;
  return pages.some((p) => rec.get(`page:${p.id}`)?.sig !== sigOf('page', p));
}

/** How many local changes the server has not confirmed yet. */
async function snapshotPending(): Promise<number> {
  const d = await DB.db();
  const [recs, nbs, pages] = await Promise.all([d.getAll('sync'), d.getAll('notebooks'), d.getAll('pages')]);
  const rec = new Map(recs.map((r) => [r.key, r]));
  let n = 0;
  for (const x of nbs) if (x.shared?.role !== 'viewer' && rec.get(`notebook:${x.id}`)?.sig !== sigOf('notebook', x, !x.shared)) n++;
  const viewerNb = new Set(nbs.filter((x) => x.shared?.role === 'viewer').map((x) => x.id));
  for (const p of pages) if (!viewerNb.has(p.notebookId) && rec.get(`page:${p.id}`)?.sig !== sigOf('page', p)) n++;
  return n;
}

async function removeNotebookLocal(id: string) {
  const d = await DB.db();
  const n = await d.get('notebooks', id);
  if (n) await DB.purgeNotebook(n);
  await dropNotebookRecords(id);
  closeTabsFor(id);
  useApp.setState((s) => ({ notebooks: s.notebooks.filter((x) => x.id !== id) }));
}

/* ───────── run loop ───────── */
let running: Promise<void> | null = null;
let again = false;
let notified = false;

export function syncNow(): Promise<void> {
  if (!useSync.getState().user) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await withLock(cycle);
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

function withLock(fn: () => Promise<void>): Promise<void> {
  // one tab syncs at a time; the others wait and then find little to do
  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  return locks ? locks.request('kim-sync', fn) : fn();
}

async function cycle() {
  if (!useSync.getState().user) return;
  if (!navigator.onLine) return;
  setS({ status: 'syncing' });
  notified = false;
  try {
    const { flushAll } = await import('../editor/session');
    await flushAll();
    for (let round = 0; round < 4; round++) if (!(await pushRound())) break;
    await pullAll();
    await downloadMissingAssets();
    setS({ status: 'idle', lastSync: Date.now(), error: undefined });
  } catch (e) {
    if (e instanceof SyncError && e.status === 401) {
      setUser(null);
      toast(t('syncSignedOut'), 'error');
      return;
    }
    setS({ status: 'error', error: e instanceof SyncError ? e.code : String((e as Error)?.message ?? e) });
  }
}

/* ───────── push ───────── */
interface Pending {
  key: string;
  kind: SyncKind;
  id: string;
  nb: string;
  mine: boolean;
  sig: string;
  baseRev: number;
  deleted: boolean;
  data: Record<string, unknown> | null;
  obj: unknown;
  size: number;
  prev?: SyncRecord;
}

async function snapshot() {
  const d = await DB.db();
  const [folders, notebooks, pages, recordings, records] = await Promise.all([d.getAll('folders'), d.getAll('notebooks'), d.getAll('pages'), d.getAll('recordings'), d.getAll('sync')]);
  return { folders, notebooks, pages, recordings, records };
}

/** Push everything changed here. Returns true when another round is useful (conflicts resolved). */
async function pushRound(): Promise<boolean> {
  const email = useSync.getState().user?.email;
  if (!email) return false;
  const snap = await snapshot();
  const rec = new Map(snap.records.map((r) => [r.key, r]));
  const nbs = new Map(snap.notebooks.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const out: Pending[] = [];

  const consider = (kind: SyncKind, id: string, obj: unknown, nb: string, mine: boolean) => {
    const key = `${kind}:${id}`;
    seen.add(key);
    const prev = rec.get(key);
    const sig = sigOf(kind, obj, mine);
    if (prev && prev.sig === sig) return;
    const data = toWire(kind, obj, mine);
    out.push({ key, kind, id, nb, mine, sig, baseRev: prev?.rev ?? 0, deleted: false, data, obj, size: JSON.stringify(data).length, prev });
  };
  const viewer = (n: Notebook | undefined) => n?.shared?.role === 'viewer';

  for (const f of snap.folders) consider('folder', f.id, f, '', true);
  for (const n of snap.notebooks) if (!viewer(n)) consider('notebook', n.id, n, n.id, !n.shared);
  for (const p of snap.pages) {
    const n = nbs.get(p.notebookId);
    if (n && !viewer(n)) consider('page', p.id, p, p.notebookId, !n.shared);
  }
  for (const r of snap.recordings) {
    const n = nbs.get(r.notebookId);
    if (n && !viewer(n)) consider('recording', r.id, r, r.notebookId, !n.shared);
  }
  const lock = lockForSync(useApp.getState().settings.lock);
  if (lock) consider('pref', `lock:${email}`, lock, '', true);

  // deleted here
  for (const r of snap.records) {
    if (seen.has(r.key) || r.kind === 'asset') continue;
    const n = r.nb ? nbs.get(r.nb) : undefined;
    const sharedNb = isSharedRecord(r, rec) || !!n?.shared;
    // removing a shared notebook from this device does not delete it for its owner;
    // pages of a notebook removed here go with the notebook's own delete
    if ((r.kind === 'notebook' && sharedNb) || (r.kind !== 'notebook' && r.nb && !n) || viewer(n)) {
      await dropRecord(r.key);
      continue;
    }
    if (r.rev === 0) {
      await dropRecord(r.key);
      continue;
    }
    out.push({ key: r.key, kind: r.kind as SyncKind, id: r.id, nb: r.nb, mine: !sharedNb, sig: '', baseRev: r.rev, deleted: true, data: null, obj: null, size: 50, prev: r });
  }
  if (!out.length) return false;

  out.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
  let skipped = 0;
  let more = false;
  let batch: Pending[] = [];
  let bytes = 0;
  const send = async () => {
    if (!batch.length) return;
    await uploadAssetsFor(batch, rec);
    const res = await api<{ results: PushResult[] }>('push', { body: { items: batch.map((p) => ({ kind: p.kind, id: p.id, baseRev: p.baseRev, deleted: p.deleted || undefined, data: p.data })) } });
    const byKey = new Map(batch.map((p) => [p.key, p]));
    for (const r of res.results) {
      const p = byKey.get(`${r.kind}:${r.id}`);
      if (!p) continue;
      if ('ok' in r) {
        if (p.deleted) await dropRecord(p.key);
        else await putRecord({ key: p.key, kind: p.kind, id: p.id, nb: p.nb, rev: r.rev, sig: p.sig, err: p.mine ? undefined : 'shared' });
      } else if ('conflict' in r) {
        await resolveConflict(p, r.server, snap);
        more = true;
      } else if (r.error === 'missing_notebook') {
        // the notebook is not on the server (yet, or any more): the pull decides
      } else {
        skipped++;
        await putRecord({ key: p.key, kind: p.kind, id: p.id, nb: p.nb, rev: p.prev?.rev ?? 0, sig: p.sig, err: r.error });
      }
    }
    batch = [];
    bytes = 0;
  };
  for (const p of out) {
    if (p.size > ITEM_MAX) {
      skipped++;
      await putRecord({ key: p.key, kind: p.kind, id: p.id, nb: p.nb, rev: p.prev?.rev ?? 0, sig: p.sig, err: 'too_large' });
      continue;
    }
    if (batch.length >= BATCH_ITEMS || bytes + p.size > BATCH_BYTES) await send();
    batch.push(p);
    bytes += p.size;
  }
  await send();
  const errs = (await (await DB.db()).getAll('sync')).filter((r) => r.err && r.err !== 'shared').length;
  setS({ skipped: errs || skipped });
  return more;
}

function isSharedRecord(r: SyncRecord, rec: Map<string, SyncRecord>) {
  return r.err === 'shared' || rec.get(`notebook:${r.nb}`)?.err === 'shared';
}

type PushResult =
  | { kind: SyncKind; id: string; ok: true; rev: number }
  | { kind: SyncKind; id: string; conflict: true; server: { rev: number; deleted: boolean; data: unknown } }
  | { kind: SyncKind; id: string; error: string };

async function resolveConflict(p: Pending, server: { rev: number; deleted: boolean; data: unknown }, snap: Awaited<ReturnType<typeof snapshot>>) {
  const base = { key: p.key, kind: p.kind, id: p.id, nb: p.nb, err: p.mine ? undefined : 'shared' };
  if (server.deleted && p.deleted) return dropRecord(p.key);
  if (p.kind === 'pref') return applyRemote({ kind: 'pref', id: p.id, notebookId: null, data: server.data, rev: server.rev, deleted: server.deleted, mine: true }, true);
  if (p.deleted) {
    // changed elsewhere after it was deleted here: keep the newer content
    return applyRemote({ kind: p.kind, id: p.id, notebookId: p.nb || null, data: server.data, rev: server.rev, deleted: false, mine: p.mine }, true);
  }
  if (server.deleted) {
    if (p.kind === 'notebook' && !p.mine) return removeNotebookLocal(p.id);
    // deleted elsewhere while edited here: keep it (sent again on the next round)
    return putRecord({ ...base, rev: server.rev, sig: '' });
  }
  if (sameJson(server.data, p.data)) return putRecord({ ...base, rev: server.rev, sig: p.sig });

  const d = await DB.db();
  if (p.kind === 'page') {
    // both changed: the other version takes the page, this one becomes a copy right after it
    const mineP = p.obj as Page;
    const copy: Page = { ...mineP, id: uid(), title: t('conflictTitle', { title: mineP.title || t('page') }), rev: 1, createdAt: Date.now(), updatedAt: Date.now() };
    const theirs: Page = { ...(server.data as Page), rev: (mineP.rev ?? 0) + 1 };
    const tx = d.transaction(['pages', 'pageText', 'notebooks'], 'readwrite');
    await tx.objectStore('pages').put(copy);
    await tx.objectStore('pageText').put({ pageId: copy.id, notebookId: copy.notebookId, text: pageSearchText(copy) });
    await tx.objectStore('pages').put(theirs);
    await tx.objectStore('pageText').put({ pageId: theirs.id, notebookId: theirs.notebookId, text: pageSearchText(theirs) });
    const nb = await tx.objectStore('notebooks').get(copy.notebookId);
    if (nb) {
      const order = [...nb.pageOrder];
      const at = order.indexOf(theirs.id);
      order.splice(at < 0 ? order.length : at + 1, 0, copy.id);
      await tx.objectStore('notebooks').put({ ...nb, pageOrder: order, updatedAt: Date.now() });
    }
    await tx.done;
    await putRecord({ ...base, nb: theirs.notebookId, rev: server.rev, sig: sigOf('page', theirs) });
    changed.pages.add(theirs.notebookId);
    changed.notebooks.add(copy.notebookId);
    if (!notified) {
      notified = true;
      toast(t('conflictNotice'), 'info');
    }
    return;
  }
  if (p.kind === 'notebook') {
    const local = p.obj as Notebook;
    const srv = server.data as Notebook;
    const shares = await getShares();
    const pagesHere = new Set(snap.pages.filter((x) => x.notebookId === local.id).map((x) => x.id));
    const deletedHere = new Set(snap.records.filter((r) => r.kind === 'page' && r.nb === local.id && !pagesHere.has(r.id)).map((r) => r.id));
    const mergedBase = p.mine ? local : notebookFromServer(srv, local, shares[local.id] ?? local.shared ?? null);
    const merged: Notebook = { ...mergedBase, title: local.title, paper: local.paper, pageOrder: mergeOrder(srv.pageOrder ?? [], local.pageOrder, deletedHere) };
    await d.put('notebooks', merged);
    changed.notebooks.add(merged.id);
    return putRecord({ ...base, rev: server.rev, sig: '' });
  }
  // folders and recordings: the newest write wins (sent again with the server's revision)
  return putRecord({ ...base, rev: server.rev, sig: '' });
}

/* ───────── assets ───────── */
async function uploadAssetsFor(batch: Pending[], rec: Map<string, SyncRecord>) {
  const byNb = new Map<string, Set<string>>();
  for (const p of batch) {
    if (p.deleted || !p.nb) continue;
    const ids = assetIdsOf(p.kind, p.obj);
    if (!ids.length) continue;
    const set = byNb.get(p.nb) ?? new Set<string>();
    for (const id of ids) if (!rec.has(`asset:${p.nb}:${id}`)) set.add(id);
    byNb.set(p.nb, set);
  }
  for (const [nb, set] of byNb) {
    const ids = [...set];
    for (let i = 0; i < ids.length; i += 200) {
      const part = ids.slice(i, i + 200);
      const { complete } = await api<{ complete: string[] }>('asset-status', { body: { ids: part, notebookId: nb } });
      const done = new Set(complete);
      for (const id of part) {
        if (!done.has(id)) {
          const a = await DB.getAsset(id);
          if (!a || a.blob.size > ASSET_MAX) continue;
          await uploadAsset(a, nb);
        }
        const key = `asset:${nb}:${id}`;
        const r: SyncRecord = { key, kind: 'asset', id, nb, rev: 1, sig: '' };
        rec.set(key, r);
        await putRecord(r);
      }
    }
  }
}

async function uploadAsset(a: Asset, nb: string) {
  const bytes = new Uint8Array(await a.blob.arrayBuffer());
  const chunks = Math.max(1, Math.ceil(bytes.length / CHUNK_BYTES));
  for (let idx = 0; idx < chunks; idx++) {
    const data = bytesToB64(bytes.subarray(idx * CHUNK_BYTES, (idx + 1) * CHUNK_BYTES));
    const r = await api<{ complete: boolean }>('asset-put', { body: { id: a.id, notebookId: nb, mime: a.mime || 'application/octet-stream', size: bytes.length, chunks, idx, data } });
    if (r.complete) return;
  }
}

/** Fetch an asset's chunks. `token` reads through a view link instead of the account. */
export async function fetchAsset(id: string, token?: string): Promise<Blob | null> {
  const qs = (idx: number) => `&id=${encodeURIComponent(id)}&idx=${idx}${token ? `&token=${encodeURIComponent(token)}` : ''}`;
  try {
    const first = await api<{ mime: string; chunks: number; data: string }>('asset', { qs: qs(0) });
    const parts: BlobPart[] = [b64ToBytes(first.data) as BlobPart];
    for (let i = 1; i < first.chunks; i++) parts.push(b64ToBytes((await api<{ data: string }>('asset', { qs: qs(i) })).data) as BlobPart);
    return new Blob(parts, { type: first.mime });
  } catch (e) {
    if (e instanceof SyncError && e.status === 404) return null;
    throw e;
  }
}

const unavailable = new Set<string>();
async function downloadMissingAssets() {
  const d = await DB.db();
  const [pages, notebooks, recs, have] = await Promise.all([d.getAll('pages'), d.getAll('notebooks'), d.getAll('recordings'), d.getAllKeys('assets')]);
  const haveSet = new Set(have.map(String));
  const want = new Set<string>();
  for (const p of pages) for (const id of assetIdsOf('page', p)) want.add(id);
  for (const n of notebooks) for (const id of assetIdsOf('notebook', n)) want.add(id);
  for (const r of recs) for (const id of assetIdsOf('recording', r)) want.add(id);
  let got = 0;
  for (const id of want) {
    if (haveSet.has(id) || unavailable.has(id)) continue;
    const blob = await fetchAsset(id);
    if (!blob) {
      unavailable.add(id); // not uploaded yet by its device; tried again after a reload
      continue;
    }
    await DB.putAsset({ id, mime: blob.type, blob, createdAt: Date.now() });
    got++;
  }
  if (got) {
    const { sessions } = await import('../editor/session');
    for (const s of sessions.values()) s.emit();
    useApp.setState((s) => ({ notebooks: [...s.notebooks] }));
  }
}

/* ───────── pull ───────── */
interface Pulled {
  kind: SyncKind;
  id: string;
  notebookId: string | null;
  data: unknown;
  rev: number;
  deleted: boolean;
  mine: boolean;
}
interface ShareEvent {
  notebookId: string;
  role: 'editor' | 'viewer';
  deleted: boolean;
  ownerEmail: string | null;
}

/** What the pull touched, to refresh the open screens once at the end. */
const changed = { notebooks: new Set<string>(), pages: new Set<string>(), folders: false };

async function pullAll() {
  let cursor = (await getMeta<number>('syncCursor')) ?? 0;
  const shares = await getShares();
  const fresh = new Set<string>();
  for (let i = 0; i < 500; i++) {
    const r = await api<{ items: Pulled[]; shares: ShareEvent[]; cursor: number; more: boolean }>('changes', { qs: `&since=${cursor}` });
    for (const s of r.shares) {
      const prev = shares[s.notebookId];
      if (s.deleted) {
        if (prev) {
          delete shares[s.notebookId];
          await setMeta('syncShares', shares);
          await removeNotebookLocal(s.notebookId);
          fresh.delete(s.notebookId);
        }
        continue;
      }
      shares[s.notebookId] = { role: s.role, ownerEmail: s.ownerEmail };
      await setMeta('syncShares', shares);
      if (!prev) fresh.add(s.notebookId);
      else if (prev.role !== s.role) await updateShareRole(s.notebookId, shares[s.notebookId]);
    }
    for (const it of r.items) await applyRemote(it);
    cursor = r.cursor;
    await setMeta('syncCursor', cursor);
    if (!r.more) break;
  }
  // a notebook just shared with this account: fetch all of it, not only recent changes
  for (const nb of fresh) {
    let since = 0;
    for (let i = 0; i < 500; i++) {
      const r = await api<{ items: Pulled[]; cursor: number; more: boolean }>('changes', { qs: `&since=${since}&notebook=${encodeURIComponent(nb)}` });
      for (const it of r.items) await applyRemote(it);
      since = r.cursor;
      if (!r.more) break;
    }
    const n = await (await DB.db()).get('notebooks', nb);
    if (n) toast(t('syncSharedWithYou', { title: n.title, who: shares[nb]?.ownerEmail ?? '' }), 'info');
  }
  await refreshScreens();
}

async function updateShareRole(nbId: string, share: ShareInfo) {
  const d = await DB.db();
  const n = await d.get('notebooks', nbId);
  if (!n) return;
  await d.put('notebooks', { ...n, shared: share });
  changed.notebooks.add(nbId);
}

/** Write one item from the server into the local library. */
async function applyRemote(it: Pulled, force = false) {
  const d = await DB.db();
  const key = `${it.kind}:${it.id}`;
  const r = await d.get('sync', key);
  if (!force && r && r.rev >= it.rev && !r.err?.startsWith('too')) return;
  const shares = await getShares();
  const nbId = it.kind === 'notebook' ? it.id : it.notebookId ?? '';
  const share = it.mine ? null : (shares[nbId] ?? null);
  if (!it.mine && !share && it.kind !== 'pref') return; // access was removed
  // a viewer's copy always follows the server; otherwise an unsent local change wins for now
  // (the next push meets the server's version as a conflict and keeps both)
  const followServer = force || share?.role === 'viewer';
  const record = (sig: string) => putRecord({ key, kind: it.kind, id: it.id, nb: nbId, rev: it.rev, sig, err: it.mine ? undefined : 'shared' });

  switch (it.kind) {
    case 'folder': {
      const local = await d.get('folders', it.id);
      if (it.deleted) {
        if (local) await d.delete('folders', it.id);
        await dropRecord(key);
      } else {
        if (local && r && !followServer && sigOf('folder', local) !== r.sig) return;
        await d.put('folders', it.data as Folder);
        await record(sigOf('folder', it.data));
      }
      changed.folders = true;
      return;
    }
    case 'notebook': {
      if (it.deleted) return removeNotebookLocal(it.id);
      const local = await d.get('notebooks', it.id);
      if (local && r && !followServer && sigOf('notebook', local, it.mine) !== r.sig) return;
      const n = notebookFromServer(it.data as Notebook, local, share);
      await d.put('notebooks', n);
      await record(sigOf('notebook', n, it.mine));
      changed.notebooks.add(it.id);
      return;
    }
    case 'page': {
      const local = await d.get('pages', it.id);
      if (it.deleted) {
        if (local) {
          await d.delete('pages', it.id);
          await d.delete('pageText', it.id);
        }
        await dropRecord(key);
        changed.pages.add(nbId);
        return;
      }
      if (local && r && !followServer && sigOf('page', local) !== r.sig) return;
      const p: Page = { ...(it.data as Page), rev: (local?.rev ?? 0) + 1 };
      const tx = d.transaction(['pages', 'pageText'], 'readwrite');
      await Promise.all([tx.objectStore('pages').put(p), tx.objectStore('pageText').put({ pageId: p.id, notebookId: p.notebookId, text: pageSearchText(p) }), tx.done]);
      await record(sigOf('page', p));
      changed.pages.add(p.notebookId);
      if (local && local.notebookId !== p.notebookId) changed.pages.add(local.notebookId);
      return;
    }
    case 'recording': {
      const local = await d.get('recordings', it.id);
      if (it.deleted) {
        if (local) await d.delete('recordings', it.id);
        await dropRecord(key);
      } else {
        if (local && r && !followServer && sigOf('recording', local) !== r.sig) return;
        await d.put('recordings', it.data as Recording);
        await record(sigOf('recording', it.data));
      }
      return;
    }
    case 'pref': {
      if (!it.id.startsWith('lock:')) return;
      const cur = useApp.getState().settings.lock;
      if (it.deleted) {
        if (cur) updateSettings({ lock: undefined });
        await dropRecord(key);
        return;
      }
      const next = it.data as { salt: string; hash: string; iter: number };
      if (!sameJson(lockForSync(cur), next)) {
        updateSettings({ lock: { ...next, bio: cur?.hash === next.hash ? cur?.bio : undefined } });
        if (cur) toast(t('syncPinUpdated'), 'info');
      }
      await record(sigOf('pref', next));
      return;
    }
  }
}

async function refreshScreens() {
  if (!changed.notebooks.size && !changed.pages.size && !changed.folders) return;
  const d = await DB.db();
  const ids = new Set([...changed.notebooks, ...changed.pages]);
  const fresh = new Map<string, Notebook>();
  for (const id of ids) {
    const n = await d.get('notebooks', id);
    if (n) fresh.set(id, n);
  }
  const folders = changed.folders ? await d.getAll('folders') : null;
  useApp.setState((s) => {
    const known = new Set(s.notebooks.map((n) => n.id));
    const notebooks = s.notebooks.filter((n) => !ids.has(n.id) || fresh.has(n.id)).map((n) => fresh.get(n.id) ?? n);
    for (const [id, n] of fresh) if (!known.has(id)) notebooks.push(n);
    return folders ? { notebooks, folders } : { notebooks };
  });
  const { sessions } = await import('../editor/session');
  for (const id of changed.pages) void sessions.get(id)?.refresh();
  // other open tabs of this browser reload what changed
  const ch = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('kimnotes') : null;
  for (const id of changed.pages) ch?.postMessage({ type: 'page-saved', tab: 'sync', notebookId: id, pageId: '' });
  ch?.close();
  changed.notebooks.clear();
  changed.pages.clear();
  changed.folders = false;
}

/* ───────── sharing, links, history ───────── */
export interface ShareList {
  role: 'owner' | 'editor' | 'viewer';
  owner: string | null;
  members: { email: string; role: 'editor' | 'viewer' }[];
  hasLink: boolean;
}
/** Make sure the notebook is on the server before sharing it. */
export async function ensureUploaded(nbId: string) {
  await syncNow();
  const r = await (await DB.db()).get('sync', `notebook:${nbId}`);
  if (!r || r.rev === 0) throw new SyncError(409, r?.err ?? 'not_synced');
}
export const listShares = (nbId: string) => api<ShareList>('shares', { qs: `&notebook=${encodeURIComponent(nbId)}` });
export const setShare = (nbId: string, email: string, role: 'editor' | 'viewer') => api('share', { body: { notebookId: nbId, email, role } });
export const removeShare = (nbId: string, email: string) => api('share', { body: { notebookId: nbId, email, remove: true } });
export const createLink = (nbId: string) => api<{ token: string }>('link', { body: { notebookId: nbId } });
export const revokeLink = (nbId: string) => api('link', { body: { notebookId: nbId, revoke: true } });
export const viewLink = (token: string) => api<{ notebook: Pick<Notebook, 'id' | 'title' | 'kind' | 'paper' | 'cover' | 'pageOrder'>; pages: Page[] }>('view', { qs: `&token=${encodeURIComponent(token)}` });
export const listVersions = (pageId: string) => api<{ versions: { id: number; rev: number; createdAt: number; author: string | null }[] }>('versions', { qs: `&page=${encodeURIComponent(pageId)}` });
export const getVersion = (id: number) => api<{ data: Page; createdAt: number }>('version', { qs: `&id=${id}` });

/* ───────── start ───────── */
let started = false;
export async function startSync() {
  if (started) return;
  started = true;
  // signed in earlier on this device: open the library at once, even offline
  const cached = recall(LS_ACCOUNT);
  if (cached) setS({ user: { email: cached }, status: 'idle', configured: knownConfigured() ?? true });
  await checkAccount();
  let localTimer: ReturnType<typeof setTimeout> | null = null;
  window.addEventListener('kim:local-change', () => {
    if (!useSync.getState().user) return;
    if (localTimer) clearTimeout(localTimer);
    localTimer = setTimeout(() => void syncNow(), LOCAL_DEBOUNCE_MS);
  });
  window.addEventListener('online', () => void (useSync.getState().configured === null ? checkAccount() : syncNow()));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') void syncNow();
  }, POLL_MS);
  void syncNow();
}

/** Test hook: run one sync cycle and wait for it. */
if (typeof window !== 'undefined') (window as unknown as { __kimSync?: () => Promise<void> }).__kimSync = () => syncNow();
