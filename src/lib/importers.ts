import * as DB from './db';
import { analysePdf } from './pdf';
import { createNotebook, newPage, openNotebook, quickNote, t, toast, tracked } from './store';
import { uid } from './text';
import { newBlock } from './doc';
import type { Page } from './types';

export function pickFile(accept: string, capture?: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    if (capture) input.setAttribute('capture', capture);
    input.onchange = () => resolve(input.files?.[0] ?? null);
    // resolve null when the dialog is dismissed (focus returns)
    window.addEventListener('focus', () => setTimeout(() => !input.files?.length && resolve(null), 800), { once: true });
    input.click();
  });
}

export async function importPdfFile(file: File, folderId: string | null, onProgress?: (p: number) => void) {
  const buf = await file.arrayBuffer();
  const pages = await analysePdf(buf, (p) => onProgress?.(p * 0.8));
  const assetId = uid();
  await tracked(DB.putAsset({ id: assetId, mime: 'application/pdf', blob: new Blob([buf], { type: 'application/pdf' }), name: file.name, createdAt: Date.now() }));
  const nbId = uid();
  const pgs: Page[] = pages.map((p) => ({
    ...newPage(nbId, { templateId: 'blank', size: 'A4', orientation: 'portrait' }),
    w: p.w,
    h: p.h,
    background: { type: 'pdf', assetId, index: p.index, ...(p.text ? { text: p.text.slice(0, 20000) } : {}) },
  }));
  const nb = await createNotebook({
    title: file.name.replace(/\.pdf$/i, ''),
    folderId,
    kind: 'pdf',
    paper: { templateId: 'blank', size: 'A4', orientation: 'portrait' },
    cover: { kind: 'preset', presetId: 'frame-2', title: { show: true, font: 'serif', color: '#F4EEDD', position: 'top', subtitle: 'PDF' } },
    pages: pgs,
  });
  onProgress?.(1);
  return nb;
}

export async function importPdfFlow(folderId: string | null) {
  const file = await pickFile('application/pdf,.pdf');
  if (!file) return;
  try {
    toast(t('pdfLoading'));
    const nb = await importPdfFile(file, folderId);
    openNotebook(nb.id);
  } catch (e) {
    console.error(e);
    toast(`${t('importFailed')}: ${(e as Error).message}`, 'error', { label: t('retry'), run: () => void importPdfFlow(folderId) });
  }
}

export async function createWhiteboard(folderId: string | null) {
  const nbId = uid();
  const page: Page = { ...newPage(nbId, { templateId: 'dots-7', size: 'A4', orientation: 'landscape' }), w: 2400, h: 1600 };
  const nb = await createNotebook({
    title: t('whiteboard'),
    folderId,
    kind: 'whiteboard',
    paper: { templateId: 'dots-7', size: 'A4', orientation: 'landscape' },
    cover: { kind: 'preset', presetId: 'topo-1', title: { show: true, font: 'sans', color: '#26313C', position: 'top' } },
    pages: [page],
  });
  openNotebook(nb.id);
}

export async function createDocument(folderId: string | null) {
  const nbId = uid();
  const page: Page = { ...newPage(nbId, { templateId: 'blank', size: 'A4', orientation: 'portrait' }), doc: [newBlock('p')] };
  const nb = await createNotebook({
    title: t('document'),
    folderId,
    kind: 'doc',
    paper: { templateId: 'blank', size: 'A4', orientation: 'portrait' },
    cover: { kind: 'preset', presetId: 'ledger-3', title: { show: true, font: 'serif', color: '#14203A', position: 'center' } },
    pages: [page],
  });
  openNotebook(nb.id);
}

/** Phone flow: capture/choose a photo and drop it on a new quick note page. */
export async function photoNote() {
  const file = await pickFile('image/*', 'environment');
  if (!file) return;
  const assetId = uid();
  await tracked(DB.putAsset({ id: assetId, mime: file.type, blob: file, name: file.name, createdAt: Date.now() }));
  const bmp = await createImageBitmap(file).catch(() => null);
  const ratio = bmp ? bmp.height / bmp.width : 1.3;
  bmp?.close();
  await quickNote((page) => {
    const w = page.w - 96;
    const h = Math.min(page.h - 96, w * ratio);
    const fw = h / ratio;
    return [{ id: uid(), type: 'image', assetId, x: (page.w - fw) / 2, y: 48, w: fw, h, rotation: 0 }];
  });
}
