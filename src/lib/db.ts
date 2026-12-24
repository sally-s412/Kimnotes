import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Asset, Folder, Notebook, Page, PageText, Recording, Settings } from './types';

export const DB_NAME = 'kimnotes';
/** Bump when the object stores change; add a step in `upgrade`. */
export const SCHEMA_VERSION = 3;

interface KimDB extends DBSchema {
  meta: { key: string; value: unknown };
  folders: { key: string; value: Folder };
  notebooks: { key: string; value: Notebook; indexes: { byFolder: string } };
  pages: { key: string; value: Page; indexes: { byNotebook: string } };
  assets: { key: string; value: Asset };
  recordings: { key: string; value: Recording; indexes: { byNotebook: string } };
  pageText: { key: string; value: PageText; indexes: { byNotebook: string } };
  /** what the sync server last confirmed for each item (see lib/sync.ts) */
  sync: { key: string; value: SyncRecord; indexes: { byNotebook: string } };
}

export interface SyncRecord {
  /** `${kind}:${id}` */
  key: string;
  kind: string;
  id: string;
  /** notebook the item belongs to ('' for folders/prefs) */
  nb: string;
  /** server revision this device last saw */
  rev: number;
  /** signature of the local copy that matches `rev` */
  sig: string;
  /** set when the server refused this version; retried only after a new local change */
  err?: string;
}

export type StoreName = 'meta' | 'folders' | 'notebooks' | 'pages' | 'assets' | 'recordings' | 'pageText' | 'sync';
export const ALL_STORES: StoreName[] = ['meta', 'folders', 'notebooks', 'pages', 'assets', 'recordings', 'pageText', 'sync'];

let dbp: Promise<IDBPDatabase<KimDB>> | null = null;

export function db(): Promise<IDBPDatabase<KimDB>> {
  if (!dbp) {
    dbp = openDB<KimDB>(DB_NAME, SCHEMA_VERSION, {
      upgrade(d, oldVersion, _newVersion, tx) {
        // v1: base stores
        if (oldVersion < 1) {
          d.createObjectStore('meta');
          d.createObjectStore('folders', { keyPath: 'id' });
          const nb = d.createObjectStore('notebooks', { keyPath: 'id' });
          nb.createIndex('byFolder', 'folderId');
          const pg = d.createObjectStore('pages', { keyPath: 'id' });
          pg.createIndex('byNotebook', 'notebookId');
          d.createObjectStore('assets', { keyPath: 'id' });
        }
        // v2: audio recordings + search text index
        if (oldVersion < 2) {
          const rec = d.createObjectStore('recordings', { keyPath: 'id' });
          rec.createIndex('byNotebook', 'notebookId');
          const pt = d.createObjectStore('pageText', { keyPath: 'pageId' });
          pt.createIndex('byNotebook', 'notebookId');
          // data migration: make sure every page carries a revision counter
          if (oldVersion >= 1) {
            const pages = tx.objectStore('pages');
            void pages.openCursor().then(async function step(cur): Promise<void> {
              if (!cur) return;
              const p = cur.value as Page;
              if (typeof p.rev !== 'number') await cur.update({ ...p, rev: 1 });
              return cur.continue().then(step);
            });
          }
        }
        // v3: multi-device sync state
        if (oldVersion < 3) {
          const sy = d.createObjectStore('sync', { keyPath: 'key' });
          sy.createIndex('byNotebook', 'nb');
        }
      },
      blocked() {
        console.warn('KimNotes DB upgrade blocked by another tab');
      },
      blocking() {
        // another tab wants a newer schema: close so it can upgrade
        void dbp?.then((d) => d.close());
        dbp = null;
      },
    });
  }
  return dbp;
}

export async function getSettings(): Promise<Partial<Settings> | undefined> {
  return (await (await db()).get('meta', 'settings')) as Partial<Settings> | undefined;
}
export async function putSettings(s: Settings) {
  await (await db()).put('meta', s, 'settings');
}

export async function loadLibrary() {
  const d = await db();
  const [folders, notebooks] = await Promise.all([d.getAll('folders'), d.getAll('notebooks')]);
  return { folders, notebooks };
}

export async function putFolder(f: Folder) {
  await (await db()).put('folders', f);
}
export async function putFolders(fs: Folder[]) {
  const d = await db();
  const tx = d.transaction('folders', 'readwrite');
  await Promise.all([...fs.map((f) => tx.store.put(f)), tx.done]);
}
export async function putNotebook(n: Notebook) {
  await (await db()).put('notebooks', n);
}
export async function putNotebooks(ns: Notebook[]) {
  const d = await db();
  const tx = d.transaction('notebooks', 'readwrite');
  await Promise.all([...ns.map((n) => tx.store.put(n)), tx.done]);
}

export async function getPages(notebookId: string): Promise<Page[]> {
  return (await db()).getAllFromIndex('pages', 'byNotebook', notebookId);
}
export async function getPage(id: string) {
  return (await db()).get('pages', id);
}

export async function putAsset(a: Asset) {
  await (await db()).put('assets', a);
}
/** Assets held only in memory (the read-only link viewer never writes to the visitor's library). */
const memoryAssets = new Map<string, Asset>();
export function provideMemoryAsset(a: Asset) {
  memoryAssets.set(a.id, a);
}
export async function getAsset(id: string) {
  return memoryAssets.get(id) ?? (await db()).get('assets', id);
}

/** Create a notebook together with its first pages atomically. */
export async function createNotebookWithPages(n: Notebook, pages: Page[], texts: PageText[] = []) {
  const d = await db();
  const tx = d.transaction(['notebooks', 'pages', 'pageText'], 'readwrite');
  await Promise.all([
    tx.objectStore('notebooks').put(n),
    ...pages.map((p) => tx.objectStore('pages').put(p)),
    ...texts.map((t) => tx.objectStore('pageText').put(t)),
    tx.done,
  ]);
}

export async function getRecordings(notebookId: string) {
  return (await db()).getAllFromIndex('recordings', 'byNotebook', notebookId);
}
export async function putRecording(r: Recording, asset: Asset) {
  const d = await db();
  const tx = d.transaction(['recordings', 'assets'], 'readwrite');
  await Promise.all([tx.objectStore('assets').put(asset), tx.objectStore('recordings').put(r), tx.done]);
}
export async function deleteRecording(r: Recording) {
  const d = await db();
  const tx = d.transaction(['recordings', 'assets'], 'readwrite');
  await Promise.all([tx.objectStore('assets').delete(r.assetId), tx.objectStore('recordings').delete(r.id), tx.done]);
}

export async function allPageTexts() {
  return (await db()).getAll('pageText');
}

/** Permanently delete a notebook and everything that belongs to it. */
export async function purgeNotebook(n: Notebook) {
  const d = await db();
  const pages = await getPages(n.id);
  const recs = await getRecordings(n.id);
  const assetIds = new Set<string>();
  for (const p of pages) {
    if (p.background?.assetId) assetIds.add(p.background.assetId);
    for (const o of p.objects) if (o.type === 'image') assetIds.add(o.assetId);
  }
  for (const r of recs) assetIds.add(r.assetId);
  if (n.cover.kind === 'image') assetIds.add(n.cover.assetId);
  // keep assets still referenced by other notebooks (duplicates share assets)
  const others = (await d.getAll('notebooks')).filter((x) => x.id !== n.id);
  for (const o of others) if (o.cover.kind === 'image') assetIds.delete(o.cover.assetId);
  if (assetIds.size) {
    const otherPages = (await d.getAll('pages')).filter((p) => p.notebookId !== n.id);
    for (const p of otherPages) {
      if (p.background?.assetId) assetIds.delete(p.background.assetId);
      for (const o of p.objects) if (o.type === 'image') assetIds.delete(o.assetId);
    }
  }
  const tx = d.transaction(['notebooks', 'pages', 'pageText', 'recordings', 'assets'], 'readwrite');
  await Promise.all([
    tx.objectStore('notebooks').delete(n.id),
    ...pages.map((p) => tx.objectStore('pages').delete(p.id)),
    ...pages.map((p) => tx.objectStore('pageText').delete(p.id)),
    ...recs.map((r) => tx.objectStore('recordings').delete(r.id)),
    ...[...assetIds].map((a) => tx.objectStore('assets').delete(a)),
    tx.done,
  ]);
}

export async function deleteFolderRecord(id: string) {
  await (await db()).delete('folders', id);
}


/** Whether two copies of a page hold different content (ink, document blocks or Markdown). */
export function pageContentDiffers(a: Page, b: Page): boolean {
  return JSON.stringify(a.objects) !== JSON.stringify(b.objects) || JSON.stringify(a.doc ?? null) !== JSON.stringify(b.doc ?? null) || JSON.stringify(a.md ?? null) !== JSON.stringify(b.md ?? null);
}

/**
 * Save a page with optimistic concurrency. `baseRev` is the revision this
 * editor loaded. If the stored revision moved on (another tab/device saved),
 * the stored version is kept and ours is written as a separate conflict copy.
 */
export async function savePageSafe(page: Page, baseRev: number, text: string, conflictTitle: string): Promise<{ page: Page; conflict?: Page }> {
  const d = await db();
  const tx = d.transaction(['pages', 'pageText', 'notebooks'], 'readwrite');
  const pages = tx.objectStore('pages');
  const cur = await pages.get(page.id);
  if (cur && cur.rev !== baseRev && pageContentDiffers(cur, page)) {
    const copy: Page = {
      ...page,
      id: crypto.randomUUID(),
      title: conflictTitle,
      rev: 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await pages.put(copy);
    await tx.objectStore('pageText').put({ pageId: copy.id, notebookId: copy.notebookId, text });
    const nbStore = tx.objectStore('notebooks');
    const nb = await nbStore.get(page.notebookId);
    if (nb) {
      const order = [...nb.pageOrder];
      const at = order.indexOf(page.id);
      order.splice(at < 0 ? order.length : at + 1, 0, copy.id);
      await nbStore.put({ ...nb, pageOrder: order, updatedAt: Date.now() });
    }
    await tx.done;
    return { page: cur, conflict: copy };
  }
  const next: Page = { ...page, rev: (cur?.rev ?? baseRev) + 1, updatedAt: Date.now() };
  await pages.put(next);
  await tx.objectStore('pageText').put({ pageId: page.id, notebookId: page.notebookId, text });
  await tx.done;
  return { page: next };
}

/** Write a set of pages (structural changes) plus notebook in one transaction. */
export async function writePagesAndNotebook(nb: Notebook, pages: Page[], texts: PageText[] = []) {
  const d = await db();
  const tx = d.transaction(['pages', 'notebooks', 'pageText'], 'readwrite');
  await Promise.all([
    ...pages.map((p) => tx.objectStore('pages').put(p)),
    ...texts.map((t) => tx.objectStore('pageText').put(t)),
    tx.objectStore('notebooks').put(nb),
    tx.done,
  ]);
}

export async function storageEstimate() {
  try {
    return await navigator.storage?.estimate?.();
  } catch {
    return undefined;
  }
}
