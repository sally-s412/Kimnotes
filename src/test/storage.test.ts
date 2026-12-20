import { beforeEach, describe, expect, it } from 'vitest';
import * as DB from '../lib/db';
import { createNotebook, defaultCover, useApp } from '../lib/store';
import { getSession, sessions } from '../editor/session';
import { applyBackup, exportLibrary, readBackup } from '../lib/backup';
import type { Page, StrokeObj } from '../lib/types';

const paper = { templateId: 'dots-5', size: 'A4', orientation: 'portrait' } as const;
const mkStroke = (id: string): StrokeObj => ({ id, type: 'stroke', tool: 'ballpoint', color: '#000', width: 2, points: [[0, 0, 0.5, 0], [10, 10, 0.5, 16]] });

async function wipe() {
  const d = await DB.db();
  for (const s of DB.ALL_STORES) await d.clear(s);
  sessions.clear();
  useApp.setState({ notebooks: [], folders: [] });
}

describe('saving', () => {
  beforeEach(wipe);

  it('writes edits to IndexedDB and bumps the revision', async () => {
    const nb = await createNotebook({ title: 'A', folderId: null, cover: defaultCover('A'), paper });
    const s = getSession(nb.id);
    await new Promise((r) => setTimeout(r, 30));
    const pid = s.order()[0];
    s.setObjects(pid, [mkStroke('x')]);
    await s.flush();
    const stored = (await DB.getPage(pid))!;
    expect(stored.objects).toHaveLength(1);
    expect(stored.rev).toBe(2);
    s.undo();
    await s.flush();
    expect((await DB.getPage(pid))!.objects).toHaveLength(0);
  });

  it('keeps both versions when another tab saved first', async () => {
    const nb = await createNotebook({ title: 'B', folderId: null, cover: defaultCover('B'), paper });
    const s = getSession(nb.id);
    await new Promise((r) => setTimeout(r, 30));
    const pid = s.order()[0];
    // another tab writes rev 2 with different ink
    const other: Page = { ...(await DB.getPage(pid))!, objects: [mkStroke('theirs')], rev: 2 };
    await (await DB.db()).put('pages', other);
    s.setObjects(pid, [mkStroke('mine')]);
    await s.flush();
    const pages = await DB.getPages(nb.id);
    const inks = pages.map((p) => p.objects.map((o) => o.id).join());
    expect(inks).toContain('theirs');
    expect(inks).toContain('mine');
    const order = (await (await DB.db()).get('notebooks', nb.id))!.pageOrder;
    expect(order).toHaveLength(2);
  });
});

describe('backup', () => {
  beforeEach(wipe);

  it('round-trips the library; copy mode duplicates with fresh ids', async () => {
    const nb = await createNotebook({ title: 'Sổ sao lưu', folderId: null, cover: defaultCover('S'), paper });
    const blob = await exportLibrary();
    const pv = await readBackup(blob);
    expect(pv.manifest.counts.notebooks).toBe(1);
    expect(pv.duplicates.notebooks).toEqual([nb.id]);
    await applyBackup(pv, 'copy');
    const lib = await DB.loadLibrary();
    expect(lib.notebooks).toHaveLength(2);
    expect(new Set(lib.notebooks.map((n) => n.id)).size).toBe(2);
    await applyBackup(await readBackup(blob), 'skip');
    expect((await DB.loadLibrary()).notebooks).toHaveLength(2);
  });

  it('rejects files that are not backups', async () => {
    await expect(readBackup(new Blob(['hello']))).rejects.toThrow();
  });
});
