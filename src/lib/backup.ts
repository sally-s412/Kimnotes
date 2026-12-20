import { strFromU8, strToU8, unzip, zip } from 'fflate';
import { db, getSettings, SCHEMA_VERSION } from './db';
import { uid } from './text';
import type { Asset, Folder, LockRecord, Notebook, Page, PageText, Recording } from './types';

export const BACKUP_FORMAT = 1;

interface Manifest {
  app: 'kimnotes';
  format: number;
  schema: number;
  exportedAt: number;
  counts: { folders: number; notebooks: number; pages: number; assets: number; recordings: number };
}

interface DataFile {
  folders: Folder[];
  notebooks: Notebook[];
  pages: Page[];
  recordings: Recording[];
  pageText: PageText[];
  assets: { id: string; mime: string; name?: string; createdAt: number }[];
  /** PIN hash that protects the private notebooks (never the PIN itself) */
  lock?: LockRecord;
}

export async function exportLibrary(onProgress?: (p: number) => void): Promise<Blob> {
  const d = await db();
  const [folders, notebooks, pages, recordings, pageText, assets] = await Promise.all([
    d.getAll('folders'),
    d.getAll('notebooks'),
    d.getAll('pages'),
    d.getAll('recordings'),
    d.getAll('pageText'),
    d.getAll('assets'),
  ]);
  const files: Record<string, Uint8Array> = {};
  const manifest: Manifest = {
    app: 'kimnotes',
    format: BACKUP_FORMAT,
    schema: SCHEMA_VERSION,
    exportedAt: Date.now(),
    counts: { folders: folders.length, notebooks: notebooks.length, pages: pages.length, assets: assets.length, recordings: recordings.length },
  };
  const data: DataFile = { folders, notebooks, pages, recordings, pageText, assets: assets.map(({ id, mime, name, createdAt }) => ({ id, mime, name, createdAt })) };
  const lock = (await getSettings())?.lock;
  if (lock && notebooks.some((n) => n.locked)) data.lock = { salt: lock.salt, hash: lock.hash, iter: lock.iter };
  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
  files['data.json'] = strToU8(JSON.stringify(data));
  let i = 0;
  for (const a of assets) {
    files[`assets/${a.id}`] = new Uint8Array(await a.blob.arrayBuffer());
    onProgress?.(++i / Math.max(1, assets.length) * 0.8);
  }
  const out = await new Promise<Uint8Array>((res, rej) => zip(files, { level: 0 }, (err, z) => (err ? rej(err) : res(z))));
  onProgress?.(1);
  return new Blob([out as BlobPart], { type: 'application/zip' });
}

export interface BackupPreview {
  manifest: Manifest;
  data: DataFile;
  blobs: Map<string, Uint8Array>;
  duplicates: { notebooks: string[]; folders: string[] };
}

function fail(msg: string): never {
  throw new Error(msg);
}

/** Parse and fully validate a backup without touching the library. */
export async function readBackup(file: Blob): Promise<BackupPreview> {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf[0] !== 0x50 || buf[1] !== 0x4b) fail('not a KimNotes backup (.zip)');
  const entries = await new Promise<Record<string, Uint8Array>>((res, rej) => unzip(buf, (err, r) => (err ? rej(new Error('corrupted archive')) : res(r))));
  if (!entries['manifest.json'] || !entries['data.json']) fail('missing manifest');
  let manifest: Manifest, data: DataFile;
  try {
    manifest = JSON.parse(strFromU8(entries['manifest.json']));
    data = JSON.parse(strFromU8(entries['data.json']));
  } catch {
    fail('unreadable data');
  }
  if (manifest.app !== 'kimnotes') fail('not a KimNotes backup');
  if (manifest.format > BACKUP_FORMAT) fail('backup made by a newer KimNotes version');
  for (const k of ['folders', 'notebooks', 'pages', 'recordings', 'pageText', 'assets'] as const) if (!Array.isArray(data[k])) fail(`invalid ${k}`);
  if (data.lock !== undefined) {
    const l = data.lock;
    if (!l || typeof l.salt !== 'string' || typeof l.hash !== 'string' || !Number.isInteger(l.iter) || l.iter < 1000 || l.iter > 5_000_000) fail('invalid lock');
    data.lock = { salt: l.salt, hash: l.hash, iter: l.iter };
  }
  // referential integrity
  const pageIds = new Set(data.pages.map((p) => p.id));
  const nbIds = new Set(data.notebooks.map((n) => n.id));
  const assetIds = new Set(data.assets.map((a) => a.id));
  const folderIds = new Set(data.folders.map((f) => f.id));
  for (const n of data.notebooks) {
    if (typeof n.id !== 'string' || typeof n.title !== 'string' || !Array.isArray(n.pageOrder)) fail('invalid notebook record');
    if (n.cover?.kind === 'image' && !assetIds.has(n.cover.assetId)) fail(`missing cover image for “${n.title}”`);
    if (n.folderId && !folderIds.has(n.folderId)) n.folderId = null;
  }
  for (const p of data.pages) {
    if (!nbIds.has(p.notebookId)) fail('page without notebook');
    if (!Array.isArray(p.objects)) fail('invalid page');
    if (p.background?.assetId && !assetIds.has(p.background.assetId)) fail('missing PDF file');
    for (const o of p.objects) if (o.type === 'image' && !assetIds.has(o.assetId)) fail('missing image');
    if (p.doc !== undefined && !Array.isArray(p.doc)) fail('invalid document');
    for (const b of p.doc ?? []) if (b.type === 'image' && b.assetId && !assetIds.has(b.assetId)) fail('missing image');
  }
  for (const n of data.notebooks) n.pageOrder = n.pageOrder.filter((id) => pageIds.has(id));
  for (const r of data.recordings) if (!assetIds.has(r.assetId)) fail('missing audio');
  const blobs = new Map<string, Uint8Array>();
  for (const a of data.assets) {
    const b = entries[`assets/${a.id}`];
    if (!b) fail(`missing attachment ${a.id}`);
    blobs.set(a.id, b);
  }
  const d = await db();
  const [curNb, curF] = await Promise.all([d.getAllKeys('notebooks'), d.getAllKeys('folders')]);
  const curNbSet = new Set(curNb as string[]);
  const curFSet = new Set(curF as string[]);
  return {
    manifest,
    data,
    blobs,
    duplicates: { notebooks: data.notebooks.filter((n) => curNbSet.has(n.id)).map((n) => n.id), folders: data.folders.filter((f) => curFSet.has(f.id)).map((f) => f.id) },
  };
}

/**
 * Restore into the current library inside ONE IndexedDB transaction, so a
 * failure part-way leaves the existing library untouched.
 */
export async function applyBackup(pv: BackupPreview, mode: 'skip' | 'copy'): Promise<{ notebooks: number; lock?: LockRecord }> {
  const { data, blobs, duplicates } = pv;
  const dupNb = new Set(duplicates.notebooks);
  const dupF = new Set(duplicates.folders);
  const idMap = new Map<string, string>();
  const remap = (id: string) => idMap.get(id) ?? id;
  if (mode === 'copy') {
    for (const id of dupNb) idMap.set(id, uid());
    for (const id of dupF) idMap.set(id, uid());
    // pages/assets of duplicated notebooks get new ids too
    for (const p of data.pages) if (dupNb.has(p.notebookId)) idMap.set(p.id, uid());
    for (const r of data.recordings) if (dupNb.has(r.notebookId)) idMap.set(r.id, uid());
  }
  const keepNb = (id: string) => mode === 'copy' || !dupNb.has(id);
  const keepF = (id: string) => mode === 'copy' || !dupF.has(id);

  const folders = data.folders.filter((f) => keepF(f.id)).map((f) => ({ ...f, id: remap(f.id), parentId: f.parentId ? remap(f.parentId) : null }));
  const notebooks = data.notebooks
    .filter((n) => keepNb(n.id))
    .map((n) => ({ ...n, id: remap(n.id), folderId: n.folderId ? remap(n.folderId) : null, pageOrder: n.pageOrder.map(remap), title: mode === 'copy' && dupNb.has(n.id) ? `${n.title} (2)` : n.title }));
  const pages = data.pages.filter((p) => keepNb(p.notebookId)).map((p) => ({ ...p, id: remap(p.id), notebookId: remap(p.notebookId) }));
  const recs = data.recordings.filter((r) => keepNb(r.notebookId)).map((r) => ({ ...r, id: remap(r.id), notebookId: remap(r.notebookId) }));
  const texts = data.pageText.filter((x) => keepNb(x.notebookId)).map((x) => ({ ...x, pageId: remap(x.pageId), notebookId: remap(x.notebookId) }));
  const assets: Asset[] = data.assets.map((a) => ({ id: a.id, mime: a.mime, name: a.name, createdAt: a.createdAt, blob: new Blob([blobs.get(a.id)! as BlobPart], { type: a.mime }) }));

  const d = await db();
  const tx = d.transaction(['folders', 'notebooks', 'pages', 'recordings', 'pageText', 'assets'], 'readwrite');
  await Promise.all([
    ...assets.map((a) => tx.objectStore('assets').put(a)),
    ...folders.map((f) => tx.objectStore('folders').put(f)),
    ...notebooks.map((n) => tx.objectStore('notebooks').put(n)),
    ...pages.map((p) => tx.objectStore('pages').put(p)),
    ...recs.map((r) => tx.objectStore('recordings').put(r)),
    ...texts.map((x) => tx.objectStore('pageText').put(x)),
    tx.done,
  ]);
  return { notebooks: notebooks.length, lock: data.lock };
}
