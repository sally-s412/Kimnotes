// Helpers for long-form documents: inline-HTML sanitizing, plain text for
// search, and Markdown / standalone HTML export. Pure apart from DOMParser.

import type { DocBlock, DocBlockType } from './types';

const INLINE: Record<string, string> = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', S: 's', STRIKE: 's', DEL: 's', CODE: 'code', MARK: 'mark', A: 'a', BR: 'br' };

export function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function safeHref(h: string | null): string | null {
  if (!h) return null;
  const v = h.trim();
  return /^(https?:|mailto:|tel:|#)/i.test(v) ? v : null;
}

/**
 * Keep only the inline formatting the document model supports. Everything
 * else is unwrapped to its text, so pasted or typed markup can never inject
 * scripts, styles or event handlers.
 */
export function sanitizeInline(html: string): string {
  if (!html) return '';
  if (!/[<&]/.test(html)) return html;
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const walk = (n: Node): string => {
    if (n.nodeType === 3) return escapeHtml(n.nodeValue ?? '');
    if (n.nodeType !== 1) return '';
    const el = n as Element;
    const inner = [...el.childNodes].map(walk).join('');
    const tag = INLINE[el.tagName];
    // block-level children (e.g. <div> from Enter in some browsers) become line breaks
    if (!tag) return /^(DIV|P|LI|H[1-6])$/.test(el.tagName) && el.previousSibling ? `<br>${inner}` : inner;
    if (tag === 'br') return '<br>';
    if (!inner) return '';
    if (tag === 'a') {
      const href = safeHref(el.getAttribute('href'));
      return href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : inner;
    }
    return `<${tag}>${inner}</${tag}>`;
  };
  return [...doc.body.childNodes].map(walk).join('').replace(/(<br>)+$/, '');
}

export function inlineToText(html: string | undefined): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

export function docToText(blocks: DocBlock[] | undefined): string {
  if (!blocks) return '';
  const out: string[] = [];
  for (const b of blocks) {
    if (b.type === 'table') for (const r of b.rows ?? []) out.push(r.map(inlineToText).join('\t'));
    else if (b.type === 'image') b.caption && out.push(b.caption);
    else if (b.html) out.push(inlineToText(b.html));
  }
  return out.join('\n');
}

export const TEXT_TYPES: DocBlockType[] = ['h1', 'h2', 'h3', 'p', 'li', 'ol', 'check', 'quote', 'code', 'callout'];
export const isTextBlock = (b: DocBlock) => TEXT_TYPES.includes(b.type);

const uid = () => crypto.randomUUID();

export function newBlock(type: DocBlockType = 'p', extra: Partial<DocBlock> = {}): DocBlock {
  const b: DocBlock = { id: uid(), type, ...extra };
  if (TEXT_TYPES.includes(type) && b.html === undefined) b.html = '';
  if (type === 'table' && !b.rows) {
    b.rows = [['', '', ''], ['', '', ''], ['', '', '']];
    b.header = true;
  }
  return b;
}

export interface Heading {
  id: string;
  level: 1 | 2 | 3;
  text: string;
}
export function headings(blocks: DocBlock[]): Heading[] {
  return blocks
    .filter((b) => b.type === 'h1' || b.type === 'h2' || b.type === 'h3')
    .map((b) => ({ id: b.id, level: Number(b.type[1]) as 1 | 2 | 3, text: inlineToText(b.html).trim() }))
    .filter((h) => h.text);
}

/** Ordered-list numbers, restarting after any non-'ol' block, per indent level. */
export function listNumbers(blocks: DocBlock[]): Map<string, number> {
  const m = new Map<string, number>();
  let counters: number[] = [];
  for (const b of blocks) {
    if (b.type !== 'ol') {
      if (b.type !== 'li' && b.type !== 'check') counters = [];
      continue;
    }
    const lv = b.indent ?? 0;
    counters = counters.slice(0, lv + 1);
    counters[lv] = (counters[lv] ?? 0) + 1;
    m.set(b.id, counters[lv]);
  }
  return m;
}

/* ───────── Markdown ───────── */
function inlineToMd(html: string | undefined): string {
  if (!html) return '';
  return inlineToText(
    html
      .replace(/<b>(.*?)<\/b>/g, '**$1**')
      .replace(/<i>(.*?)<\/i>/g, '*$1*')
      .replace(/<s>(.*?)<\/s>/g, '~~$1~~')
      .replace(/<code>(.*?)<\/code>/g, '`$1`')
      .replace(/<mark>(.*?)<\/mark>/g, '==$1==')
      .replace(/<a href="([^"]*)"[^>]*>(.*?)<\/a>/g, '[$2]($1)'),
  );
}

export function docToMarkdown(title: string, blocks: DocBlock[], imageName: (assetId: string) => string): string {
  const nums = listNumbers(blocks);
  const lines: string[] = [`# ${title}`, ''];
  for (const b of blocks) {
    const pad = '  '.repeat(b.indent ?? 0);
    const md = inlineToMd(b.html);
    switch (b.type) {
      case 'h1': lines.push(`## ${md}`, ''); break;
      case 'h2': lines.push(`### ${md}`, ''); break;
      case 'h3': lines.push(`#### ${md}`, ''); break;
      case 'li': lines.push(`${pad}- ${md}`); break;
      case 'ol': lines.push(`${pad}${nums.get(b.id) ?? 1}. ${md}`); break;
      case 'check': lines.push(`${pad}- [${b.checked ? 'x' : ' '}] ${md}`); break;
      case 'quote': lines.push(...md.split('\n').map((l) => `> ${l}`), ''); break;
      case 'callout': lines.push(...md.split('\n').map((l) => `> 💡 ${l}`), ''); break;
      case 'code': lines.push('```', inlineToText(b.html), '```', ''); break;
      case 'divider': lines.push('---', ''); break;
      case 'toc':
        for (const h of headings(blocks)) lines.push(`${'  '.repeat(h.level - 1)}- ${h.text}`);
        lines.push('');
        break;
      case 'table': {
        const rows = b.rows ?? [];
        if (!rows.length) break;
        const cell = (s: string) => inlineToMd(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
        const head = b.header ? rows[0] : rows[0].map(() => '');
        lines.push(`| ${head.map(cell).join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`);
        for (const r of b.header ? rows.slice(1) : rows) lines.push(`| ${r.map(cell).join(' | ')} |`);
        lines.push('');
        break;
      }
      case 'image': lines.push(`![${b.caption ?? ''}](${imageName(b.assetId ?? '')})`, ''); break;
      default: lines.push(md, '');
    }
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/* ───────── Standalone HTML (also used for printing to PDF) ───────── */
export const DOC_PRINT_CSS = `
@page { size: A4; margin: 20mm 18mm; }
* { box-sizing: border-box; }
body { font-family: 'Be Vietnam Pro', 'Noto Sans KR', system-ui, sans-serif; color: #1b2233; line-height: 1.65; font-size: 11pt; margin: 0; }
main { max-width: 720px; margin: 0 auto; padding: 24px; }
h1.doc-title { font-family: 'Noto Serif', Georgia, serif; font-size: 26pt; margin: 0 0 18px; line-height: 1.2; }
h2 { font-size: 18pt; margin: 22px 0 8px; } h3 { font-size: 14pt; margin: 18px 0 6px; } h4 { font-size: 12pt; margin: 14px 0 4px; }
p { margin: 6px 0; } blockquote { border-left: 3px solid #1f6feb; margin: 10px 0; padding: 2px 14px; color: #44506a; }
.callout { background: #eef4ff; border-radius: 8px; padding: 10px 14px; margin: 10px 0; }
pre { background: #f3f5f9; border-radius: 6px; padding: 10px 12px; white-space: pre-wrap; font-family: ui-monospace, Menlo, monospace; font-size: 9.5pt; }
code { font-family: ui-monospace, Menlo, monospace; background: #f0f2f6; padding: 0 3px; border-radius: 3px; }
mark { background: #fff2a8; } a { color: #1f5fd1; }
table { border-collapse: collapse; width: 100%; margin: 10px 0; page-break-inside: auto; } td, th { border: 1px solid #c9d1df; padding: 6px 8px; vertical-align: top; text-align: left; } th { background: #eef1f6; }
tr { page-break-inside: avoid; } figure { margin: 12px 0; text-align: center; page-break-inside: avoid; } figure img { max-width: 100%; } figcaption { font-size: 9pt; color: #5b6475; }
hr { border: 0; border-top: 1px solid #c9d1df; margin: 16px 0; }
.check { list-style: none; } .check::before { content: '☐ '; } .check.done::before { content: '☑ '; } .check.done { color: #6b7383; text-decoration: line-through; }
ul, ol { margin: 4px 0; padding-left: 24px; }
nav.toc { background: #f6f8fb; border-radius: 8px; padding: 8px 14px; margin: 10px 0; } nav.toc a { color: inherit; text-decoration: none; } nav.toc div { margin: 2px 0; }
`;

export function docToHtmlBody(blocks: DocBlock[], imageSrc: (assetId: string) => string): string {
  const nums = listNumbers(blocks);
  const out: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  const closeList = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  for (const b of blocks) {
    const want = b.type === 'ol' ? 'ol' : b.type === 'li' || b.type === 'check' ? 'ul' : null;
    if (want !== list) {
      closeList();
      if (want) {
        out.push(want === 'ol' ? `<ol start="${nums.get(b.id) ?? 1}">` : '<ul>');
        list = want;
      }
    }
    const h = b.html ?? '';
    const ind = b.indent ? ` style="margin-left:${b.indent * 24}px"` : '';
    switch (b.type) {
      case 'h1': out.push(`<h2 id="h-${b.id}">${h}</h2>`); break;
      case 'h2': out.push(`<h3 id="h-${b.id}">${h}</h3>`); break;
      case 'h3': out.push(`<h4 id="h-${b.id}">${h}</h4>`); break;
      case 'li': case 'ol': out.push(`<li${ind}>${h}</li>`); break;
      case 'check': out.push(`<li class="check${b.checked ? ' done' : ''}"${ind}>${h}</li>`); break;
      case 'quote': out.push(`<blockquote>${h}</blockquote>`); break;
      case 'callout': out.push(`<div class="callout">${h}</div>`); break;
      case 'code': out.push(`<pre>${h}</pre>`); break;
      case 'divider': out.push('<hr>'); break;
      case 'toc':
        out.push(`<nav class="toc">${headings(blocks).map((x) => `<div style="padding-left:${(x.level - 1) * 16}px"><a href="#h-${x.id}">${escapeHtml(x.text)}</a></div>`).join('')}</nav>`);
        break;
      case 'table': {
        const rows = b.rows ?? [];
        out.push(`<table>${rows.map((r, i) => `<tr>${r.map((c) => (b.header && i === 0 ? `<th>${c}</th>` : `<td>${c}</td>`)).join('')}</tr>`).join('')}</table>`);
        break;
      }
      case 'image':
        out.push(`<figure><img src="${imageSrc(b.assetId ?? '')}" style="width:${b.width ?? 100}%" alt="${escapeHtml(b.caption ?? '')}">${b.caption ? `<figcaption>${escapeHtml(b.caption)}</figcaption>` : ''}</figure>`);
        break;
      default: out.push(`<p>${h || '<br>'}</p>`);
    }
  }
  closeList();
  return out.join('\n');
}

export function docToHtmlDocument(title: string, blocks: DocBlock[], imageSrc: (assetId: string) => string, lang = 'vi'): string {
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${DOC_PRINT_CSS}</style></head><body><main><h1 class="doc-title">${escapeHtml(title)}</h1>${docToHtmlBody(blocks, imageSrc)}</main></body></html>`;
}

/** Markdown-style shortcuts typed at the start of an empty-ish block. */
export function shortcutFor(prefix: string): { type: DocBlockType; checked?: boolean } | null {
  switch (prefix) {
    case '#': return { type: 'h1' };
    case '##': return { type: 'h2' };
    case '###': return { type: 'h3' };
    case '-': case '*': case '•': return { type: 'li' };
    case '1.': case '1)': return { type: 'ol' };
    case '[]': case '[ ]': return { type: 'check' };
    case '[x]': return { type: 'check', checked: true };
    case '>': return { type: 'quote' };
    case '```': return { type: 'code' };
    case '!': return { type: 'callout' };
    default: return null;
  }
}

/** Split plain pasted text into blocks, recognising simple Markdown. */
export function textToBlocks(text: string): DocBlock[] {
  const out: DocBlock[] = [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let code: string[] | null = null;
  for (const raw of lines) {
    if (raw.trim().startsWith('```')) {
      if (code) {
        out.push(newBlock('code', { html: escapeHtml(code.join('\n')).replace(/\n/g, '<br>') }));
        code = null;
      } else code = [];
      continue;
    }
    if (code) {
      code.push(raw);
      continue;
    }
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) continue;
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      out.push(newBlock('divider'));
      continue;
    }
    const indent = Math.min(3, Math.floor((line.match(/^\s*/)?.[0].length ?? 0) / 2));
    const t = line.trim();
    let m: RegExpMatchArray | null;
    if ((m = t.match(/^(#{1,3})\s+(.*)$/))) out.push(newBlock(`h${m[1].length}` as DocBlockType, { html: escapeHtml(m[2]) }));
    else if ((m = t.match(/^(?:[-*•]\s+)?\[( |x)?\]\s+(.*)$/i))) out.push(newBlock('check', { html: escapeHtml(m[2]), checked: !!m[1] && m[1] !== ' ', indent }));
    else if ((m = t.match(/^[-*•]\s+(.*)$/))) out.push(newBlock('li', { html: escapeHtml(m[1]), indent }));
    else if ((m = t.match(/^\d+[.)]\s+(.*)$/))) out.push(newBlock('ol', { html: escapeHtml(m[1]), indent }));
    else if ((m = t.match(/^>\s?(.*)$/))) out.push(newBlock('quote', { html: escapeHtml(m[1]) }));
    else out.push(newBlock('p', { html: escapeHtml(t) }));
  }
  if (code?.length) out.push(newBlock('code', { html: escapeHtml(code.join('\n')).replace(/\n/g, '<br>') }));
  return out;
}
