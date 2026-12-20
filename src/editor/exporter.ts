import * as DB from '../lib/db';
import { PdfWriter, pdfTextRuns, type PdfTextRun } from '../lib/pdf';
import { t, toast, useApp } from '../lib/store';
import type { Notebook, Page } from '../lib/types';
import type { Box } from './geometry';
import { ensureUnlocked } from '../lib/lock';
import { canvasToBlob, downloadBlob, renderPageToCanvas, safeFileName } from './render';

const EXPORT_SCALE = 2; // 192 dpi raster: crisp print, reasonable size

async function pagesToPdf(pages: Page[], title: string, onProgress: (p: number) => void): Promise<Blob> {
  const w = new PdfWriter();
  const lang = useApp.getState().settings.lang;
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const runs: PdfTextRun[] = [];
    if (p.background?.type === 'pdf') {
      // the original PDF's text stays selectable in the export
      try {
        runs.push(...(await pdfTextRuns(p.background.assetId, p.background.index, p.w)));
      } catch {
        /* text layer is best-effort */
      }
    }
    const c = await renderPageToCanvas(p, EXPORT_SCALE, { lang, textOut: runs });
    const jpeg = new Uint8Array(await (await canvasToBlob(c, 'image/jpeg', 0.9)).arrayBuffer());
    w.addJpegPage(jpeg, c.width, c.height, p.w * 0.75, p.h * 0.75, { runs, unitW: p.w });
    c.width = c.height = 0; // free memory early
    onProgress((i + 1) / pages.length);
  }
  return w.build(title);
}

let exportToastAt = 0;
function progressToast(p: number) {
  const now = Date.now();
  if (now - exportToastAt > 1500 || p >= 1) {
    exportToastAt = now;
    if (p < 1) toast(t('exporting', { p: Math.round(p * 100) }));
  }
}

export async function exportPagesPdf(pages: Page[], title: string) {
  try {
    const blob = await pagesToPdf(pages, title, progressToast);
    downloadBlob(blob, `${safeFileName(title)}.pdf`);
    toast(t('exportDone'), 'success');
  } catch (e) {
    console.error(e);
    toast(`${t('exportFailed')}: ${(e as Error).message}`, 'error', { label: t('retry'), run: () => void exportPagesPdf(pages, title) });
  }
}

export async function exportNotebookPdf(n: Notebook, livePages?: Page[]) {
  if (!(await ensureUnlocked(n))) return;
  const pages = livePages ?? (await DB.getPages(n.id));
  const byId = new Map(pages.map((p) => [p.id, p]));
  const ordered = n.pageOrder.map((id) => byId.get(id)).filter((p): p is Page => !!p && !p.trashedAt);
  await exportPagesPdf(ordered, n.title);
}

export async function exportPagePng(page: Page, name: string, region?: Box) {
  try {
    const c = await renderPageToCanvas(page, EXPORT_SCALE, { lang: useApp.getState().settings.lang, region });
    downloadBlob(await canvasToBlob(c), `${safeFileName(name)}.png`);
    toast(t('exportDone'), 'success');
  } catch (e) {
    toast(`${t('exportFailed')}: ${(e as Error).message}`, 'error');
  }
}
