// Canvas renderer for a page: used for thumbnails, PNG/PDF export.
import { getAsset } from '../lib/db';
import { paperUrl } from '../lib/papers';
import { renderPdfPage } from '../lib/pdf';
import type { Lang, Page, PageObject, StickyObj, TextObj } from '../lib/types';
import { FONT_STACK, blockScale, shapePath, strokePath, type Box } from './geometry';

const imgCache = new Map<string, Promise<HTMLImageElement>>();

export function loadImageUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('image load failed'));
    im.src = url;
  });
}

const urlCache = new Map<string, string>();
export async function assetUrl(id: string): Promise<string | null> {
  const hit = urlCache.get(id);
  if (hit) return hit;
  const a = await getAsset(id);
  if (!a) return null;
  const u = URL.createObjectURL(a.blob);
  urlCache.set(id, u);
  return u;
}
export function assetUrlSync(id: string) {
  return urlCache.get(id);
}

export function loadAssetImage(id: string): Promise<HTMLImageElement> {
  let p = imgCache.get(id);
  if (!p) {
    p = assetUrl(id).then((u) => {
      if (!u) throw new Error('missing asset');
      return loadImageUrl(u);
    });
    p.catch(() => imgCache.delete(id));
    imgCache.set(id, p);
  }
  return p;
}

export interface RenderOpts {
  lang: Lang;
  /** draw only this region (page units) */
  region?: Box;
  background?: boolean;
  /** when given, every text line drawn is also recorded here (page units) */
  textOut?: TextRunOut[];
}

/** A drawn line of text: baseline from (x0,y0) to (x1,y1) in page units, font size in page units. */
export interface TextRunOut {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  size: number;
}

function recordText(ctx: CanvasRenderingContext2D, out: TextRunOut[], scale: number, region: Box) {
  const orig = ctx.fillText.bind(ctx);
  ctx.fillText = (text: string, x: number, y: number, maxWidth?: number) => {
    if (text.trim()) {
      const m = ctx.getTransform();
      const w = ctx.measureText(text).width;
      const px = parseFloat(/([\d.]+)px/.exec(ctx.font)?.[1] ?? '16');
      const p0 = m.transformPoint({ x, y });
      const p1 = m.transformPoint({ x: x + w, y });
      out.push({ text, x0: p0.x / scale + region.x, y0: p0.y / scale + region.y, x1: p1.x / scale + region.x, y1: p1.y / scale + region.y, size: (px * Math.hypot(m.a, m.b)) / scale });
    }
    if (maxWidth === undefined) orig(text, x, y);
    else orig(text, x, y, maxWidth);
  };
}

export async function renderPageToCanvas(page: Page, scale: number, opts: RenderOpts, canvas = document.createElement('canvas')): Promise<HTMLCanvasElement> {
  const region = opts.region ?? { x: 0, y: 0, w: page.w, h: page.h };
  canvas.width = Math.max(1, Math.round(region.w * scale));
  canvas.height = Math.max(1, Math.round(region.h * scale));
  const ctx = canvas.getContext('2d')!;
  if (opts.textOut) recordText(ctx, opts.textOut, scale, region);
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-region.x, -region.y);
  if (opts.background !== false) {
    // paper
    try {
      const paper = await loadImageUrl(paperUrl(page.templateId, page.w, page.h, opts.lang));
      ctx.drawImage(paper, 0, 0, page.w, page.h);
    } catch {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, page.w, page.h);
    }
    if (page.background?.type === 'pdf') {
      try {
        const pc = await renderPdfPage(page.background.assetId, page.background.index, page.w, scale);
        ctx.drawImage(pc, 0, 0, page.w, page.h);
      } catch {
        /* missing PDF — leave paper */
      }
    }
  }
  await document.fonts?.ready;
  for (const o of page.objects) await drawObject(ctx, o);
  ctx.restore();
  return canvas;
}

function withRotation(ctx: CanvasRenderingContext2D, o: { x: number; y: number; w: number; h: number; rotation: number }, fn: () => void) {
  ctx.save();
  if (o.rotation) {
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
    ctx.translate(cx, cy);
    ctx.rotate((o.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }
  fn();
  ctx.restore();
}

export async function drawObject(ctx: CanvasRenderingContext2D, o: PageObject) {
  switch (o.type) {
    case 'stroke': {
      ctx.save();
      if (o.tool === 'highlighter') {
        ctx.globalAlpha = 0.4;
        ctx.globalCompositeOperation = 'multiply';
      }
      ctx.fillStyle = o.color;
      ctx.fill(new Path2D(strokePath(o)));
      ctx.restore();
      break;
    }
    case 'shape': {
      withRotation(ctx, o, () => {
        const p = new Path2D(shapePath(o));
        if (o.fill && o.kind !== 'line' && o.kind !== 'arrow') {
          ctx.fillStyle = o.fill;
          ctx.fill(p);
        }
        ctx.strokeStyle = o.color;
        ctx.lineWidth = o.width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke(p);
      });
      break;
    }
    case 'image': {
      try {
        const im = await loadAssetImage(o.assetId);
        withRotation(ctx, o, () => ctx.drawImage(im, o.x, o.y, o.w, o.h));
      } catch {
        withRotation(ctx, o, () => {
          ctx.strokeStyle = '#c33';
          ctx.strokeRect(o.x, o.y, o.w, o.h);
        });
      }
      break;
    }
    case 'text':
      withRotation(ctx, o, () => drawText(ctx, o));
      break;
    case 'sticky':
      withRotation(ctx, o, () => drawSticky(ctx, o));
      break;
  }
}

export const TEXT_PAD = 4;
export const LINE_HEIGHT = 1.38;

function wrapRuns(ctx: CanvasRenderingContext2D, runs: { text: string; font: string; color: string; u?: boolean }[], maxW: number) {
  // returns lines: array of segments with x offset
  type Seg = { text: string; font: string; color: string; u?: boolean; x: number; w: number };
  const lines: Seg[][] = [[]];
  let x = 0;
  for (const r of runs) {
    ctx.font = r.font;
    const tokens = r.text.split(/(\s+)/);
    for (const tk of tokens) {
      if (!tk) continue;
      let w = ctx.measureText(tk).width;
      if (x + w > maxW && x > 0 && tk.trim()) {
        lines.push([]);
        x = 0;
      }
      if (!tk.trim() && x === 0) continue;
      // hard-break very long words
      let rest = tk;
      while (w > maxW && rest.length > 1) {
        let n = rest.length;
        while (n > 1 && ctx.measureText(rest.slice(0, n)).width > maxW - x) n--;
        lines[lines.length - 1].push({ ...r, text: rest.slice(0, n), x, w: ctx.measureText(rest.slice(0, n)).width });
        lines.push([]);
        x = 0;
        rest = rest.slice(n);
        w = ctx.measureText(rest).width;
      }
      lines[lines.length - 1].push({ ...r, text: rest, x, w });
      x += w;
    }
  }
  return lines;
}

export function drawText(ctx: CanvasRenderingContext2D, o: TextObj) {
  const family = FONT_STACK[o.font] ?? FONT_STACK.sans;
  let y = o.y + TEXT_PAD;
  for (const b of o.blocks) {
    const size = o.size * blockScale(b.type);
    const weightBase = b.type === 'h1' || b.type === 'h2' ? 700 : 400;
    const indent = b.type === 'li' || b.type === 'check' ? size * 1.4 : 0;
    const runs = (b.runs.length ? b.runs : [{ text: '' }]).map((r) => ({
      text: r.text,
      font: `${r.i ? 'italic ' : ''}${r.b ? 700 : weightBase} ${size}px ${family}`,
      color: r.color ?? o.color,
      u: r.u,
    }));
    const lines = wrapRuns(ctx, runs, Math.max(10, o.w - 2 * TEXT_PAD - indent));
    const lh = size * LINE_HEIGHT;
    lines.forEach((ln, li) => {
      const baseline = y + lh * 0.78;
      if (li === 0 && b.type === 'li') {
        ctx.fillStyle = o.color;
        ctx.beginPath();
        ctx.arc(o.x + TEXT_PAD + size * 0.45, y + lh * 0.52, size * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }
      if (li === 0 && b.type === 'check') {
        const s = size * 0.78, bx = o.x + TEXT_PAD + size * 0.05, by = y + (lh - s) / 2;
        ctx.strokeStyle = o.color;
        ctx.lineWidth = Math.max(1.2, size * 0.07);
        ctx.strokeRect(bx, by, s, s);
        if (b.checked) {
          ctx.beginPath();
          ctx.moveTo(bx + s * 0.18, by + s * 0.52);
          ctx.lineTo(bx + s * 0.42, by + s * 0.78);
          ctx.lineTo(bx + s * 0.86, by + s * 0.2);
          ctx.stroke();
        }
      }
      for (const sg of ln) {
        ctx.font = sg.font;
        ctx.fillStyle = sg.color;
        ctx.textBaseline = 'alphabetic';
        const sx = o.x + TEXT_PAD + indent + sg.x;
        ctx.fillText(sg.text, sx, baseline);
        if (sg.u) ctx.fillRect(sx, baseline + 2, sg.w, Math.max(1, size / 16));
      }
      y += lh;
    });
  }
}

export function drawSticky(ctx: CanvasRenderingContext2D, o: StickyObj) {
  ctx.save();
  ctx.shadowColor = 'rgba(20,30,60,.18)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = o.color;
  ctx.fillRect(o.x, o.y, o.w, o.h);
  ctx.restore();
  const tx: TextObj = { id: '', type: 'text', x: o.x + 8, y: o.y + 8, w: o.w - 16, h: o.h - 16, rotation: 0, font: 'hand', size: 18, color: '#2A2A2A', blocks: o.text.split('\n').map((l) => ({ type: 'p', runs: [{ text: l }] })) };
  ctx.save();
  ctx.beginPath();
  ctx.rect(o.x, o.y, o.w, o.h);
  ctx.clip();
  drawText(ctx, tx);
  ctx.restore();
}

export async function canvasToBlob(c: HTMLCanvasElement, type = 'image/png', q = 0.92): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), type, q));
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function safeFileName(s: string) {
  return s.replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 80) || 'KimNotes';
}
