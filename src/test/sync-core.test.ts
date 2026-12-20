import { describe, expect, it } from 'vitest';
import { assetIdsOf, b64ToBytes, bytesToB64, lockForSync, mergeOrder, notebookFromServer, sigOf, toWire } from '../lib/syncCore';
import type { Notebook, Page } from '../lib/types';

const nb = (over: Partial<Notebook> = {}): Notebook => ({
  id: 'n1',
  kind: 'notebook',
  title: 'Sổ',
  folderId: 'f1',
  cover: { kind: 'preset', presetId: 'p', title: { show: true } } as Notebook['cover'],
  paper: { templateId: 'lined' } as unknown as Notebook['paper'],
  pageOrder: ['a', 'b'],
  tags: [],
  pinned: false,
  favorite: false,
  createdAt: 1,
  updatedAt: 2,
  openedAt: 3,
  ...over,
});
const page = (over: Partial<Page> = {}): Page => ({ id: 'a', notebookId: 'n1', title: '', templateId: 'lined', w: 800, h: 1100, objects: [], bookmarked: false, createdAt: 1, updatedAt: 2, rev: 1, ...over });

describe('sync signatures', () => {
  it('a page changes when it is saved, not when it is read', () => {
    const p = page();
    expect(sigOf('page', p)).toBe(sigOf('page', { ...p }));
    expect(sigOf('page', { ...p, rev: 2, updatedAt: 3 })).not.toBe(sigOf('page', p));
    expect(sigOf('page', { ...p, notebookId: 'n2' })).not.toBe(sigOf('page', p));
  });
  it('opening a notebook is not a change; for a shared notebook only shared fields count', () => {
    const n = nb();
    expect(sigOf('notebook', { ...n, openedAt: 99 })).toBe(sigOf('notebook', n));
    expect(sigOf('notebook', { ...n, pinned: true })).not.toBe(sigOf('notebook', n));
    expect(sigOf('notebook', { ...n, pinned: true, folderId: null }, false)).toBe(sigOf('notebook', n, false));
    expect(sigOf('notebook', { ...n, title: 'Khác' }, false)).not.toBe(sigOf('notebook', n, false));
  });
});

describe('wire format', () => {
  it('sends an editor only the fields they may change', () => {
    expect(toWire('notebook', nb(), false)).toEqual({ id: 'n1', title: 'Sổ', pageOrder: ['a', 'b'], paper: { templateId: 'lined' }, updatedAt: 2 });
    expect(toWire('notebook', { ...nb(), shared: { role: 'editor', ownerEmail: 'x' } })).not.toHaveProperty('shared');
    expect(toWire('page', page())).not.toHaveProperty('rev');
  });
  it('keeps personal fields of a shared notebook on this device', () => {
    const server = nb({ folderId: 'owners-folder', pinned: true, title: 'Mới' });
    const local = nb({ folderId: 'mine', pinned: false, title: 'Cũ' });
    const share = { role: 'editor' as const, ownerEmail: 'o@x' };
    expect(notebookFromServer(server, local, share)).toMatchObject({ title: 'Mới', folderId: 'mine', pinned: false, shared: share });
    expect(notebookFromServer(server, undefined, share)).toMatchObject({ folderId: null, pinned: false, locked: false });
    expect(notebookFromServer(nb({ openedAt: 1 }), nb({ openedAt: 50 }), null)).toMatchObject({ openedAt: 50 });
  });
  it('never syncs the device-only authenticator of the PIN', () => {
    expect(lockForSync({ salt: 's', hash: 'h', iter: 1, bio: { credId: 'c' } })).toEqual({ salt: 's', hash: 'h', iter: 1 });
  });
});

describe('page order merge', () => {
  it('keeps pages added on both sides in place and drops pages deleted here', () => {
    expect(mergeOrder(['a', 'b', 'c', 'x'], ['a', 'n', 'b', 'c'], new Set())).toEqual(['a', 'n', 'b', 'c', 'x']);
    expect(mergeOrder(['a', 'b', 'c'], ['a', 'c'], new Set(['b']))).toEqual(['a', 'c']);
    expect(mergeOrder(['a'], ['z', 'a'], new Set())).toEqual(['z', 'a']);
  });
});

describe('assets', () => {
  it('finds the files an item needs', () => {
    const p = page({
      background: { type: 'pdf', assetId: 'pdf1', index: 0 },
      objects: [{ type: 'image', assetId: 'img1' } as unknown as Page['objects'][number]],
      doc: [{ id: 'b', type: 'image', assetId: 'img2' } as unknown as NonNullable<Page['doc']>[number]],
    });
    expect(assetIdsOf('page', p).sort()).toEqual(['img1', 'img2', 'pdf1']);
    expect(assetIdsOf('notebook', nb({ cover: { kind: 'image', assetId: 'c1' } as Notebook['cover'] }))).toEqual(['c1']);
  });
  it('round-trips bytes through base64, also for large blobs', () => {
    const bytes = new Uint8Array(200_000).map((_, i) => (i * 31) & 255);
    expect(b64ToBytes(bytesToB64(bytes))).toEqual(bytes);
  });
});
