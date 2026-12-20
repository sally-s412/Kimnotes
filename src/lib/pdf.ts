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

/** Positioned text of a PDF page in page units (page width `w`), for the export text layer. */
export async function pdfTextRuns(assetId: string, index: number, w: number): Promise<{ text: string; x0: number; y0: number; x1: number; y1: number; size: number }[]> {
  const doc = await loadPdf(assetId);
  const page = await doc.getPage(index + 1);
  const base = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: w / base.width });
  const tc = await page.getTextContent();
  const out = [];
  for (const it of tc.items) {
    if (!('str' in it) || !it.str.trim()) continue;
    const tx = pdfjs.Util.transform(vp.transform, it.transform);
    const angle = Math.atan2(tx[1], tx[0]);
    const size = Math.hypot(tx[2], tx[3]);
    const len = it.width * vp.scale;
    out.push({ text: it.str, x0: tx[4], y0: tx[5], x1: tx[4] + Math.cos(angle) * len, y1: tx[5] + Math.sin(angle) * len, size });
  }
  page.cleanup();
  return out;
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
export interface PdfTextRun {
  text: string;
  /** baseline start/end and font size, in the same page units as the page size passed in */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  size: number;
}

/** ToUnicode CMap for 2-byte codes that are the UTF-16 code unit itself (BMP). */
function identityToUnicode(): string {
  const ranges: string[] = [];
  for (let hi = 0; hi < 256; hi++) {
    if (hi >= 0xd8 && hi <= 0xdf) continue; // surrogates
    const h = hi.toString(16).padStart(2, '0').toUpperCase();
    ranges.push(`<${h}00> <${h}FF> <${h}00>`);
  }
  const blocks: string[] = [];
  for (let i = 0; i < ranges.length; i += 100) {
    const chunk = ranges.slice(i, i + 100);
    blocks.push(`${chunk.length} beginbfrange\n${chunk.join('\n')}\nendbfrange`);
  }
  return `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /KimNotes-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${blocks.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
}

export class PdfWriter {
  private objects: (Uint8Array | null)[] = [];
  private pages: number[] = [];
  private enc = new TextEncoder();
  private font = 0;

  /**
   * An invisible (render mode 3) Type0 font whose codes are Unicode code units.
   * Text drawn with it is never painted but can be searched, selected and copied.
   */
  private textFont(): number {
    if (this.font) return this.font;
    const cmap = identityToUnicode();
    const u = this.reserve();
    this.set(u, [`${u} 0 obj\n<< /Length ${cmap.length} >>\nstream\n${cmap}\nendstream\nendobj\n`]);
    const fd = this.reserve();
    this.set(fd, [`${fd} 0 obj\n<< /Type /FontDescriptor /FontName /KimNotesText /Flags 4 /FontBBox [0 -200 1000 800] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 >>\nendobj\n`]);
    const d = this.reserve();
    this.set(d, [`${d} 0 obj\n<< /Type /Font /Subtype /CIDFontType2 /BaseFont /KimNotesText /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${fd} 0 R /DW 1000 /CIDToGIDMap /Identity >>\nendobj\n`]);
    const f = this.reserve();
    this.set(f, [`${f} 0 obj\n<< /Type /Font /Subtype /Type0 /BaseFont /KimNotesText /Encoding /Identity-H /DescendantFonts [${d} 0 R] /ToUnicode ${u} 0 R >>\nendobj\n`]);
    this.font = f;
    return f;
  }

  /** PDF operators placing `runs` (page units, y down) as invisible text on a page of ptH points, k points per unit. */
  private textOps(runs: PdfTextRun[], k: number, ptH: number): string {
    const ops: string[] = ['BT 3 Tr'];
    for (const r of runs) {
      const codes = [...r.text].map((ch) => {
        const cp = ch.codePointAt(0)!;
        return (cp > 0xffff || (cp >= 0xd800 && cp <= 0xdfff) ? 0x3f : cp).toString(16).padStart(4, '0');
      });
      if (!codes.length) continue;
      const dx = (r.x1 - r.x0) * k, dy = -(r.y1 - r.y0) * k;
      const len = Math.hypot(dx, dy);
      const size = r.size * k;
      if (len < 0.5 || size < 0.5) continue;
      const c = dx / len, s = dy / len;
      const tz = (100 * len) / (codes.length * size);
      const n = (v: number) => v.toFixed(3);
      ops.push(`/F1 ${n(size)} Tf ${n(tz)} Tz ${n(c)} ${n(s)} ${n(-s)} ${n(c)} ${n(r.x0 * k)} ${n(ptH - r.y0 * k)} Tm <${codes.join('')}> Tj`);
    }
    ops.push('ET');
    return ops.join('\n');
  }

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

  /** Add a page showing `jpeg`; optional `text` (in units where the page is `unitW` wide) becomes an invisible, selectable layer. */
  addJpegPage(jpeg: Uint8Array, pxW: number, pxH: number, ptW: number, ptH: number, text?: { runs: PdfTextRun[]; unitW: number }) {
    const img = this.reserve();
    this.set(img, [`${img} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream\nendobj\n']);
    const hasText = !!text?.runs.length;
    const font = hasText ? this.textFont() : 0;
    const content = `q ${ptW.toFixed(2)} 0 0 ${ptH.toFixed(2)} 0 0 cm /Im0 Do Q` + (hasText ? '\n' + this.textOps(text!.runs, ptW / text!.unitW, ptH) : '');
    const cs = this.reserve();
    this.set(cs, [`${cs} 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`]);
    const pg = this.reserve();
    this.pages.push(pg);
    // parent placeholder "PAGES" replaced at build
    this.set(pg, [`${pg} 0 obj\n<< /Type /Page /Parent PAGES 0 R /MediaBox [0 0 ${ptW.toFixed(2)} ${ptH.toFixed(2)}] /Resources << /XObject << /Im0 ${img} 0 R >>${font ? ` /Font << /F1 ${font} 0 R >>` : ''} >> /Contents ${cs} 0 R >>\nendobj\n`]);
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
