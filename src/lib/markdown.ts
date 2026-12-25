// Markdown files: reading them byte-faithfully, naming, exporting. The raw source is the
// data; the preview is only a rendering of it, so nothing here goes through HTML or blocks.
import type { MdSource } from './types';

/**
 * Largest Markdown file accepted. A note travels to the sync server as one record
 * (ITEM_MAX ≈ 3.4 MB of JSON, where CRLF and quotes take 2 bytes each and the search text
 * is a second copy on the device), so 1.5 MB keeps every accepted file syncable.
 */
export const MD_MAX_BYTES = 1_500_000;

export type MdReadError = 'notMarkdown' | 'tooLarge' | 'binary' | 'encoding';
export type MdRead = { ok: true; md: MdSource; name: string; size: number } | { ok: false; error: MdReadError; name: string };

/** .md / .markdown in any letter case. The MIME type is ignored: phones often send none. */
export function isMarkdownName(name: string): boolean {
  return /\.(md|markdown)$/i.test(name.trim());
}

/** File name without its Markdown extension. */
export function baseName(name: string): string {
  return name.trim().replace(/\.(md|markdown)$/i, '').trim();
}

/** Decode file bytes. Fails on NUL bytes (binary) and on invalid UTF-8; never trims or rewrites. */
export function decodeMarkdown(bytes: Uint8Array, name: string): MdRead {
  if (!isMarkdownName(name)) return { ok: false, error: 'notMarkdown', name };
  if (bytes.length > MD_MAX_BYTES) return { ok: false, error: 'tooLarge', name };
  // binary sniff: a NUL byte in the first 8 KB never appears in text
  const head = bytes.subarray(0, 8192);
  for (let i = 0; i < head.length; i++) if (head[i] === 0) return { ok: false, error: 'binary', name };
  const bom = bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bom ? bytes.subarray(3) : bytes);
  } catch {
    return { ok: false, error: 'encoding', name };
  }
  const md: MdSource = { text, fileName: name };
  if (bom) md.bom = true;
  return { ok: true, md, name, size: bytes.length };
}

export async function readMarkdownFile(file: File): Promise<MdRead> {
  if (!isMarkdownName(file.name)) return { ok: false, error: 'notMarkdown', name: file.name };
  if (file.size > MD_MAX_BYTES) return { ok: false, error: 'tooLarge', name: file.name };
  return decodeMarkdown(new Uint8Array(await file.arrayBuffer()), file.name);
}

/** Bytes of a Markdown source: identical to the original file when it was valid UTF-8. */
export function encodeMarkdown(md: Pick<MdSource, 'text' | 'bom'>): Uint8Array {
  const body = new TextEncoder().encode(md.text);
  if (!md.bom) return body;
  const out = new Uint8Array(body.length + 3);
  out.set([0xef, 0xbb, 0xbf]);
  out.set(body, 3);
  return out;
}

/** A safe file name ending in exactly one ".md". */
export function safeMdFileName(name: string, fallback = 'note'): string {
  let base = name
    .replace(/(\.(md|markdown))+$/i, '')
    .normalize('NFC')
    // reserved on Windows/macOS/Linux, and control characters
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base)) base = `_${base}`;
  if (!base) base = fallback;
  // keep the name short enough for every file system (bytes, not characters)
  while (new TextEncoder().encode(base).length > 180) base = [...base].slice(0, -1).join('');
  return `${base}.md`;
}

/** `name`, or `name (2)`, `name (3)`… — the first that no existing title uses (case-insensitive). */
export function uniqueTitle(name: string, existing: Iterable<string>): string {
  const taken = new Set([...existing].map((x) => x.trim().toLocaleLowerCase()));
  const base = name.trim();
  if (!taken.has(base.toLocaleLowerCase())) return base;
  for (let i = 2; ; i++) {
    const c = `${base} (${i})`;
    if (!taken.has(c.toLocaleLowerCase())) return c;
  }
}

/** Plain text for list snippets: drop front matter and the most common syntax. */
export function markdownSnippetText(src: string): string {
  let s = src.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  s = s.replace(/^---\n[\s\S]*?\n(---|\.\.\.)\n/, '');
  return s
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>\n]+>/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, '☐ ')
    .replace(/^\s*[-*+]\s+/gm, '• ')
    .replace(/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/gm, '')
    .replace(/\|/g, ' ')
    .replace(/(\*\*|__|~~|`)/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** First heading (or first text line) of a Markdown source, used as a fallback title. */
export function markdownTitle(src: string): string {
  const h = src.match(/^\s{0,3}#\s+(.+?)\s*#*\s*$/m);
  if (h) return h[1].trim();
  return markdownSnippetText(src).split('\n')[0]?.trim() ?? '';
}

/** Save bytes as a download, or hand them to the share sheet where files can be shared. */
export async function deliverFile(bytes: Uint8Array, fileName: string, mode: 'download' | 'share' = 'download'): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = new Blob([bytes as BlobPart], { type: 'text/markdown;charset=utf-8' });
  if (mode === 'share') {
    const file = new File([blob], fileName, { type: 'text/markdown' });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: fileName });
        return 'shared';
      } catch (e) {
        if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

export function canShareFiles(): boolean {
  if (typeof navigator === 'undefined' || typeof File === 'undefined') return false;
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  try {
    return !!nav.share && !!nav.canShare?.({ files: [new File(['x'], 'x.md', { type: 'text/markdown' })] });
  } catch {
    return false;
  }
}

/** Allowed link targets in the preview. Everything else is shown as text. */
export function safeLink(url: string | undefined | null): string | null {
  if (!url) return null;
  const v = url.trim();
  if (v.startsWith('#')) return v;
  return /^(https?:|mailto:|tel:)/i.test(v) ? v : null;
}

/** Image sources: https may be loaded on request; inline data images show at once; the rest are placeholders. */
export function imageKind(src: string | undefined | null): 'https' | 'data' | 'insecure' | 'relative' | 'none' {
  if (!src) return 'none';
  const v = src.trim();
  if (/^https:\/\//i.test(v)) return 'https';
  if (/^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(v)) return 'data';
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return 'insecure';
  return 'relative';
}
