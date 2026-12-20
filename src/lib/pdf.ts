import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { getAsset } from './db';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const docs = new Map<string, Promise<PDFDocumentProxy>>();

export function loadPdf(assetId: string): Promise<PDFDocumentProxy> {
  let p = docs.get(assetId);
  if (!p) {
    p = (async () => {
      const a = await getAsset(assetId);
      if (!a) throw new Error('PDF asset missing');
      const data = new Uint8Array(await a.blob.arrayBuffer());
      return pdfjs.getDocument({ data }).promise;
    })();
    p.catch(() => docs.delete(assetId));
    docs.set(assetId, p);
  }
  return p;
}

/** Free memory of PDFs not used by the open notebooks. */
export function releasePdfs(keep: Set<string>) {
  for (const [id, p] of docs) {
    if (!keep.has(id)) {
      void p.then((d) => d.loadingTask.destroy()).catch(() => {});
      docs.delete(id);
    }
  }
}

/** Render a PDF page into a canvas sized to (w*scale, h*scale). */
export async function renderPdfPage(assetId: string, index: number, w: number, scale: number, canvas?: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  const doc = await loadPdf(assetId);
  const page = await doc.getPage(index + 1);
  const base = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: (w / base.width) * scale });
  const c = canvas ?? document.createElement('canvas');
  c.width = Math.max(1, Math.floor(vp.width));
  c.height = Math.max(1, Math.floor(vp.height));
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvas: c, canvasContext: ctx, viewport: vp }).promise;
  page.cleanup();
  return c;
}

export async function renderPdfTextLayer(assetId: string, index: number, w: number, container: HTMLElement) {
  const doc = await loadPdf(assetId);
  const page = await doc.getPage(index + 1);
  const base = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: w / base.width });
  container.replaceChildren();
  container.style.setProperty('--scale-factor', String(vp.scale));
  container.style.setProperty('--total-scale-factor', String(vp.scale));
  const tl = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container, viewport: vp });
  await tl.render();
  return tl;
}

export interface ImportedPdfPage {
  index: number;
  w: number;
  h: number;
  text: string;
}

/** Read page sizes (respecting /Rotate) and text of every page. */
export async function analysePdf(data: ArrayBuffer, onProgress: (p: number) => void): Promise<ImportedPdfPage[]> {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) }).promise;
  const out: ImportedPdfPage[] = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 96 / 72 }); // includes page rotation
      let text = '';
      try {
        const tc = await page.getTextContent();
        text = tc.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join('');
      } catch {
        /* text layer optional */
      }
      out.push({ index: i - 1, w: Math.round(vp.width), h: Math.round(vp.height), text: text.trim() });
      page.cleanup();
      onProgress(i / doc.numPages);
    }
  } finally {
    await doc.loadingTask.destroy();
  }
  return out;
}

/* ───────── minimal PDF writer (JPEG pages) ─────────
 * Each page is a raster of the final composition (paper/PDF background +
 * ink + text) at 2× resolution, so Vietnamese/Korean glyphs are exactly what
 * the user saw. Page size is in points (1/72 in) matching the page units. */
export class PdfWriter {
  private objects: (Uint8Array | null)[] = [];
  private pages: number[] = [];
  private enc = new TextEncoder();

  private reserve() {
    this.objects.push(null);
    return this.objects.length; // 1-based object number
  }
  private set(n: number, parts: (string | Uint8Array)[]) {
    const chunks = parts.map((p) => (typeof p === 'string' ? this.enc.encode(p) : p));
    const len = chunks.reduce((a, c) => a + c.length, 0);
    const buf = new Uint8Array(len);
    let o = 0;
    for (const c of chunks) {
      buf.set(c, o);
      o += c.length;
    }
    this.objects[n - 1] = buf;
  }

  addJpegPage(jpeg: Uint8Array, pxW: number, pxH: number, ptW: number, ptH: number) {
    const img = this.reserve();
    this.set(img, [`${img} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream\nendobj\n']);
    const content = `q ${ptW.toFixed(2)} 0 0 ${ptH.toFixed(2)} 0 0 cm /Im0 Do Q`;
    const cs = this.reserve();
    this.set(cs, [`${cs} 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`]);
    const pg = this.reserve();
    this.pages.push(pg);
    // parent placeholder "PAGES" replaced at build
    this.set(pg, [`${pg} 0 obj\n<< /Type /Page /Parent PAGES 0 R /MediaBox [0 0 ${ptW.toFixed(2)} ${ptH.toFixed(2)}] /Resources << /XObject << /Im0 ${img} 0 R >> >> /Contents ${cs} 0 R >>\nendobj\n`]);
  }

  build(title: string): Blob {
    const pagesN = this.reserve();
    const dec = new TextDecoder();
    for (const p of this.pages) this.set(p, [dec.decode(this.objects[p - 1]!).replace('PAGES 0 R', `${pagesN} 0 R`)]);
    this.set(pagesN, [`${pagesN} 0 obj\n<< /Type /Pages /Kids [${this.pages.map((p) => `${p} 0 R`).join(' ')}] /Count ${this.pages.length} >>\nendobj\n`]);
    const cat = this.reserve();
    this.set(cat, [`${cat} 0 obj\n<< /Type /Catalog /Pages ${pagesN} 0 R >>\nendobj\n`]);
    const info = this.reserve();
    // UTF-16BE title so Vietnamese renders in document properties
    const t16 = ['FEFF', ...[...title].flatMap((ch) => {
      const cp = ch.codePointAt(0)!;
      if (cp > 0xffff) {
        const v = cp - 0x10000;
        return [(0xd800 + (v >> 10)).toString(16).padStart(4, '0'), (0xdc00 + (v & 0x3ff)).toString(16).padStart(4, '0')];
      }
      return [cp.toString(16).padStart(4, '0')];
    })].join('');
    this.set(info, [`${info} 0 obj\n<< /Title <${t16}> /Producer (KimNotes) /Creator (KimNotes) >>\nendobj\n`]);

    const header = this.enc.encode('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const offsets: number[] = [];
    let pos = header.length;
    for (const o of this.objects) {
      offsets.push(pos);
      pos += o!.length;
    }
    const xref = `xref\n0 ${this.objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${this.objects.length + 1} /Root ${cat} 0 R /Info ${info} 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
    return new Blob([header, ...(this.objects as Uint8Array[]), this.enc.encode(xref)] as BlobPart[], { type: 'application/pdf' });
  }
}
