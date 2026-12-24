import type { DocBlock, PageObject, TextBlock } from './types';
import { docToText } from './doc';

/** Lowercase, strip Vietnamese diacritics (incl. đ) for accent-insensitive search. */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .normalize('NFC');
}

/**
 * Find `query` inside `text`, accent-insensitive. Returns the index range in
 * the ORIGINAL string. Folding keeps 1:1 length for Latin/Vietnamese since we
 * fold per character.
 */
export function findFolded(text: string, query: string): [number, number] | null {
  const q = fold(query.trim());
  if (!q) return null;
  // Fold per char to keep index mapping
  const chars = [...text];
  const foldedChars = chars.map((c) => fold(c));
  const folded = foldedChars.join('');
  const idx = folded.indexOf(q);
  if (idx < 0) return null;
  // map folded index back to original char index
  let acc = 0;
  let start = -1;
  let end = chars.length;
  for (let i = 0; i < chars.length; i++) {
    if (start < 0 && acc >= idx) start = i;
    acc += foldedChars[i].length;
    if (acc >= idx + q.length) {
      end = i + 1;
      break;
    }
  }
  if (start < 0) start = 0;
  const pre = chars.slice(0, start).join('').length;
  const len = chars.slice(start, end).join('').length;
  return [pre, pre + len];
}

export function snippet(text: string, range: [number, number], radius = 40) {
  const [a, b] = range;
  const s = Math.max(0, a - radius);
  const e = Math.min(text.length, b + radius);
  return {
    before: (s > 0 ? '…' : '') + text.slice(s, a).replace(/\s+/g, ' '),
    match: text.slice(a, b),
    after: text.slice(b, e).replace(/\s+/g, ' ') + (e < text.length ? '…' : ''),
  };
}

export function blocksToPlain(blocks: TextBlock[]): string {
  return blocks.map((b) => b.runs.map((r) => r.text).join('')).join('\n');
}

/** Searchable text of a page: PDF text (if any) + text/sticky objects. */
export function pageSearchText(page: { objects: PageObject[]; background?: { text?: string } | null; doc?: DocBlock[]; md?: { text: string } }): string {
  const own = [objectsToText(page.objects), docToText(page.doc), page.md?.text ?? ''].filter(Boolean).join('\n');
  return page.background?.text ? (own ? page.background.text + '\n' + own : page.background.text) : own;
}

export function objectsToText(objects: PageObject[]): string {
  const parts: string[] = [];
  for (const o of objects) {
    if (o.type === 'text') parts.push(blocksToPlain(o.blocks));
    else if (o.type === 'sticky') parts.push(o.text);
  }
  return parts.join('\n');
}

export function uid(): string {
  return crypto.randomUUID();
}

export function clamp(v: number, a: number, b: number) {
  return Math.min(b, Math.max(a, v));
}

export function formatDuration(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}
