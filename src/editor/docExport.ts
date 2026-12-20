// Export for long-form documents: print-to-PDF (real, selectable text),
// Markdown (zip with images when needed) and a self-contained HTML file.
import { zipSync, strToU8 } from 'fflate';
import * as DB from '../lib/db';
import { DOC_PRINT_CSS, docToHtmlBody, docToHtmlDocument, docToMarkdown, escapeHtml } from '../lib/doc';
import { t, toast, useApp } from '../lib/store';
import type { DocBlock, Notebook } from '../lib/types';
import { assetUrl, downloadBlob, safeFileName } from './render';

const extFor = (mime: string) => (mime.split('/')[1] ?? 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');

async function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}

function imageIds(blocks: DocBlock[]) {
  return [...new Set(blocks.filter((b) => b.type === 'image' && b.assetId).map((b) => b.assetId!))];
}

/**
 * Print the document through the browser, which produces a PDF with real,
 * selectable and searchable text in the app's own fonts.
 */
export async function printDoc(nb: Notebook, blocks: DocBlock[]) {
  const urls = new Map<string, string>();
  for (const id of imageIds(blocks)) urls.set(id, (await assetUrl(id)) ?? '');
  document.getElementById('print-root')?.remove();
  const root = document.createElement('div');
  root.id = 'print-root';
  root.lang = useApp.getState().settings.lang;
  root.innerHTML = `<style>@media print { ${DOC_PRINT_CSS.replace(/body \{/, '#print-root {').replace(/@page[^}]*\}/, '')} }</style><main><h1 class="doc-title">${escapeHtml(nb.title)}</h1>${docToHtmlBody(blocks, (id) => urls.get(id) ?? '')}</main>`;
  document.body.appendChild(root);
  document.body.classList.add('printing-doc');
  await Promise.all([...root.querySelectorAll('img')].map((im) => (im.complete ? null : new Promise((r) => ((im.onload = r), (im.onerror = r))))));
  await document.fonts?.ready;
  const cleanup = () => {
    document.body.classList.remove('printing-doc');
    root.remove();
    window.removeEventListener('afterprint', cleanup);
    window.removeEventListener('pointerdown', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  toast(t('printHint'));
  setTimeout(() => {
    window.print();
    // iOS Safari prints asynchronously and may not fire afterprint: keep the
    // (screen-hidden) print view until the user interacts with the app again
    setTimeout(() => window.addEventListener('pointerdown', cleanup, { once: true }), 1500);
  }, 50);
}

export async function exportDocMarkdown(nb: Notebook, blocks: DocBlock[]) {
  try {
    const ids = imageIds(blocks);
    const names = new Map<string, string>();
    const files: Record<string, Uint8Array> = {};
    for (const [i, id] of ids.entries()) {
      const a = await DB.getAsset(id);
      if (!a) continue;
      const name = `images/${i + 1}.${extFor(a.mime)}`;
      names.set(id, name);
      files[name] = new Uint8Array(await a.blob.arrayBuffer());
    }
    const md = docToMarkdown(nb.title, blocks, (id) => names.get(id) ?? '');
    const base = safeFileName(nb.title);
    if (!ids.length) downloadBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${base}.md`);
    else {
      files[`${base}.md`] = strToU8(md);
      downloadBlob(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' }), `${base}.zip`);
    }
    toast(t('exportDone'), 'success');
  } catch (e) {
    toast(`${t('exportFailed')}: ${(e as Error).message}`, 'error');
  }
}

export async function exportDocHtml(nb: Notebook, blocks: DocBlock[]) {
  try {
    const data = new Map<string, string>();
    for (const id of imageIds(blocks)) {
      const a = await DB.getAsset(id);
      if (a) data.set(id, await blobToDataUrl(a.blob));
    }
    const html = docToHtmlDocument(nb.title, blocks, (id) => data.get(id) ?? '', useApp.getState().settings.lang);
    downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `${safeFileName(nb.title)}.html`);
    toast(t('exportDone'), 'success');
  } catch (e) {
    toast(`${t('exportFailed')}: ${(e as Error).message}`, 'error');
  }
}
