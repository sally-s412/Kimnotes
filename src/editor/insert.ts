import * as DB from '../lib/db';
import { t, toast, tracked } from '../lib/store';
import { uid } from '../lib/text';
import type { ImageObj } from '../lib/types';
import { currentRecRef } from './audio';
import type { DocSession } from './session';
import { setEditor } from './state';

async function imageSize(blob: Blob): Promise<[number, number]> {
  try {
    const bmp = await createImageBitmap(blob);
    const r: [number, number] = [bmp.width, bmp.height];
    bmp.close();
    return r;
  } catch {
    // SVG blobs on some browsers
    const url = URL.createObjectURL(blob);
    try {
      const im = new Image();
      im.src = url;
      await im.decode();
      return [im.naturalWidth || 200, im.naturalHeight || 200];
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/** Downscale very large photos so pages stay light (max 2400px). */
async function normalise(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/svg+xml' || blob.type === 'image/gif') return blob;
  try {
    const bmp = await createImageBitmap(blob);
    const max = 2400;
    if (bmp.width <= max && bmp.height <= max && blob.size < 3_000_000) {
      bmp.close();
      return blob;
    }
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b ?? blob), 'image/jpeg', 0.88));
  } catch {
    return blob;
  }
}

export async function insertImage(session: DocSession, pageId: string, blob: Blob, at?: { x: number; y: number }, maxFrac = 0.6) {
  const page = session.pages.get(pageId);
  if (!page) return;
  try {
    const nb = await normalise(blob);
    const [iw, ih] = await imageSize(nb);
    const assetId = uid();
    await tracked(DB.putAsset({ id: assetId, mime: nb.type || 'image/png', blob: nb, createdAt: Date.now() }));
    const maxW = page.w * maxFrac;
    const k = Math.min(1, maxW / iw, (page.h * 0.6) / ih);
    const w = Math.max(24, iw * k), h = Math.max(24, ih * k);
    const x = at ? at.x - w / 2 : (page.w - w) / 2;
    const y = at ? at.y - h / 2 : Math.max(40, page.h * 0.25 - h / 4);
    const rec = currentRecRef(session.notebookId);
    const obj: ImageObj = { id: uid(), type: 'image', assetId, x, y, w, h, rotation: 0, ...(rec ? { rec } : {}) };
    const cur = session.pages.get(pageId)!;
    session.setObjects(pageId, [...cur.objects, obj]);
    setEditor({ tool: 'lasso', selection: { pageId, ids: [obj.id] } });
  } catch (e) {
    console.error(e);
    toast(t('insertImageFailed'), 'error');
  }
}

/* Built-in stickers: original vector artwork. */
export const STICKERS: { id: string; svg: string }[] = [
  { id: 'star', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 6l13 27 30 4-22 21 5 30-26-14-26 14 5-30L7 37l30-4z" fill="#FFC93C" stroke="#E09A00" stroke-width="3" stroke-linejoin="round"/></svg>' },
  { id: 'heart', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 88S10 64 10 36a20 20 0 0 1 40-6 20 20 0 0 1 40 6c0 28-40 52-40 52z" fill="#FF6B8B" stroke="#D63C5E" stroke-width="3"/><ellipse cx="32" cy="34" rx="7" ry="4" fill="#fff" opacity=".6" transform="rotate(-30 32 34)"/></svg>' },
  { id: 'check', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#2FB77A"/><path d="M29 52l14 14 29-31" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
  { id: 'warn', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 8l44 80H6z" fill="#FFB020" stroke="#C97C00" stroke-width="3" stroke-linejoin="round"/><path d="M50 36v24" stroke="#3B2500" stroke-width="9" stroke-linecap="round"/><circle cx="50" cy="73" r="5" fill="#3B2500"/></svg>' },
  { id: 'idea', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 10a28 28 0 0 0-16 51c3 2 4 6 4 9h24c0-3 1-7 4-9a28 28 0 0 0-16-51z" fill="#FFE45C" stroke="#D6A800" stroke-width="3"/><rect x="38" y="74" width="24" height="7" rx="3" fill="#8A93A8"/><rect x="40" y="83" width="20" height="7" rx="3" fill="#8A93A8"/></svg>' },
  { id: 'pin', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="34" r="22" fill="#E5484D"/><circle cx="43" cy="27" r="6" fill="#fff" opacity=".5"/><path d="M50 56v36" stroke="#6B7280" stroke-width="5" stroke-linecap="round"/></svg>' },
  { id: 'arrow', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M10 40h50V20l32 30-32 30V60H10z" fill="#1460F2" stroke="#0A3FA8" stroke-width="3" stroke-linejoin="round"/></svg>' },
  { id: 'flag', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M22 10v82" stroke="#374151" stroke-width="6" stroke-linecap="round"/><path d="M25 14h56l-12 18 12 18H25z" fill="#1F9D8B"/></svg>' },
  { id: 'q', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#7C5CFF"/><path d="M38 38a12 12 0 1 1 18 10c-4 3-6 5-6 10" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/><circle cx="50" cy="72" r="5" fill="#fff"/></svg>' },
  { id: 'smile', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#FFD43B" stroke="#E0A800" stroke-width="3"/><circle cx="36" cy="42" r="5" fill="#3B2500"/><circle cx="64" cy="42" r="5" fill="#3B2500"/><path d="M32 60c10 12 26 12 36 0" fill="none" stroke="#3B2500" stroke-width="5" stroke-linecap="round"/></svg>' },
  { id: 'cal', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="14" y="20" width="72" height="66" rx="8" fill="#fff" stroke="#1460F2" stroke-width="4"/><path d="M14 38h72" stroke="#1460F2" stroke-width="4"/><rect x="14" y="20" width="72" height="18" rx="8" fill="#1460F2"/><path d="M32 12v16M68 12v16" stroke="#0A3FA8" stroke-width="6" stroke-linecap="round"/><path d="M38 62l8 8 16-18" fill="none" stroke="#2FB77A" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
  { id: 'fire', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 92c-20 0-32-14-32-30 0-18 14-26 18-44 8 8 10 16 10 22 4-4 6-10 6-14 12 10 20 22 20 36 0 16-12 30-22 30z" fill="#FF7A1A"/><path d="M50 92c-10 0-16-7-16-16 0-9 8-14 10-22 8 6 22 14 22 24 0 8-6 14-16 14z" fill="#FFD23F"/></svg>' },
];

export async function insertSticker(session: DocSession, pageId: string, id: string) {
  const s = STICKERS.find((x) => x.id === id);
  if (!s) return;
  await insertImage(session, pageId, new Blob([s.svg], { type: 'image/svg+xml' }), undefined, 0.14);
}
