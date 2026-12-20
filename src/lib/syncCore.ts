// Pure helpers for multi-device sync: what counts as a change, what goes over the wire,
// and how a notebook from the server is combined with this device's copy.
import type { Folder, LockRecord, Notebook, Page, Recording } from './types';

export type SyncKind = 'folder' | 'notebook' | 'page' | 'recording' | 'pref';
export type ShareInfo = { role: 'editor' | 'viewer'; ownerEmail: string | null };

/** Notebook fields an editor (not the owner) may change; the server ignores the rest. */
export const EDITOR_FIELDS = ['title', 'pageOrder', 'paper', 'updatedAt'] as const;
/** Fields of a shared notebook that belong to this person only (where they filed it, pins…). */
export const PERSONAL_FIELDS = ['folderId', 'pinned', 'favorite', 'locked', 'openedAt', 'trashedAt', 'tags'] as const;

/** Fast 53-bit string hash (cyrb53). Detects change; not for security. */
export function hash(str: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

function pick<T extends object>(o: T, keys: readonly string[]) {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in o) out[k] = (o as Record<string, unknown>)[k];
  return out;
}
function omit<T extends object>(o: T, keys: readonly string[]) {
  const out = { ...(o as Record<string, unknown>) };
  for (const k of keys) delete out[k];
  return out;
}

/**
 * Signature of the local copy of an item. If it differs from the one recorded when the
 * server last confirmed the item, the item changed on this device and must be pushed.
 * Pages are compared by their local revision (every save bumps it) to avoid hashing ink.
 */
export function sigOf(kind: SyncKind, obj: unknown, mine = true): string {
  if (kind === 'page') {
    const p = obj as Page;
    return ['p', p.rev, p.updatedAt, p.notebookId, p.trashedAt ?? '', p.title, p.bookmarked ? 1 : 0].join('|');
  }
  if (kind === 'notebook') {
    const n = obj as Notebook;
    return hash(JSON.stringify(mine ? omit(n, ['openedAt', 'shared']) : pick(n, ['title', 'pageOrder', 'paper'])));
  }
  return hash(JSON.stringify(obj));
}

/** What is sent to the server for a local item. */
export function toWire(kind: SyncKind, obj: unknown, mine = true): Record<string, unknown> {
  if (kind === 'page') return omit(obj as Page, ['rev']);
  if (kind === 'notebook') return mine ? omit(obj as Notebook, ['shared']) : { id: (obj as Notebook).id, ...pick(obj as Notebook, EDITOR_FIELDS) };
  return { ...(obj as Record<string, unknown>) };
}

/** Combine a notebook from the server with this device's copy. */
export function notebookFromServer(server: Notebook, local: Notebook | undefined, share: ShareInfo | null): Notebook {
  if (!share) {
    const n: Notebook = { ...server, openedAt: Math.max(server.openedAt ?? 0, local?.openedAt ?? 0) };
    delete n.shared;
    return n;
  }
  const personal = local
    ? pick(local, PERSONAL_FIELDS)
    : { folderId: null, pinned: false, favorite: false, locked: false, openedAt: 0, trashedAt: null, tags: [] };
  return { ...server, ...personal, shared: share } as Notebook;
}

/**
 * Page order after a conflict: the server's order, without pages deleted here, plus pages
 * added here, each placed after the page it followed on this device.
 */
export function mergeOrder(server: string[], local: string[], deletedHere: Set<string>): string[] {
  const out = server.filter((id) => !deletedHere.has(id));
  const have = new Set(out);
  local.forEach((id, i) => {
    if (have.has(id)) return;
    let at = 0;
    for (let j = i - 1; j >= 0; j--) {
      const k = out.indexOf(local[j]);
      if (k >= 0) {
        at = k + 1;
        break;
      }
    }
    out.splice(at, 0, id);
    have.add(id);
  });
  return out;
}

/** Blobs an item refers to; they are uploaded before it and downloaded after it. */
export function assetIdsOf(kind: SyncKind, obj: unknown): string[] {
  if (!obj) return [];
  if (kind === 'page') {
    const p = obj as Page;
    const ids = p.objects?.filter((o) => o.type === 'image').map((o) => (o as { assetId: string }).assetId) ?? [];
    if (p.background?.assetId) ids.push(p.background.assetId);
    for (const b of p.doc ?? []) if (b.assetId) ids.push(b.assetId);
    return ids;
  }
  if (kind === 'notebook') {
    const c = (obj as Notebook).cover;
    return c?.kind === 'image' ? [c.assetId] : [];
  }
  if (kind === 'recording') return [(obj as Recording).assetId];
  return [];
}

/** The lock PIN record without the device-specific authenticator. */
export function lockForSync(lock: LockRecord | undefined | null) {
  if (!lock) return null;
  return { salt: lock.salt, hash: lock.hash, iter: lock.iter };
}

export const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export type LocalItem = { kind: 'folder'; obj: Folder } | { kind: 'notebook'; obj: Notebook } | { kind: 'page'; obj: Page } | { kind: 'recording'; obj: Recording };

/** Base64 of bytes, in slices so large blobs don't overflow the call stack. */
export function bytesToB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function b64ToBytes(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
