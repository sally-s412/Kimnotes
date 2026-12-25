// Notes: the "Ghi chú" view over the same library. A note is a document notebook (kind
// 'doc') or an imported Markdown file (kind 'md'); both keep their notebook id everywhere.
import { docToText, escapeHtml, inlineToText, isTextBlock, newBlock, textToBlocks } from './doc';
import { baseName, markdownSnippetText, markdownTitle, uniqueTitle } from './markdown';
import { createNotebook, isNotebookVisible, newPage, t, useApp } from './store';
import type { CoverSpec, DocBlock, MdSource, Notebook, PaperSpec } from './types';

export const NOTE_TITLE_MAX = 120;
const PAPER: PaperSpec = { templateId: 'blank', size: 'A4', orientation: 'portrait' };
const DOC_COVER: CoverSpec = { kind: 'preset', presetId: 'ledger-3', title: { show: true, font: 'serif', color: '#14203A', position: 'center' } };
const MD_COVER: CoverSpec = { kind: 'preset', presetId: 'ledger-3', title: { show: true, font: 'sans', color: '#14203A', position: 'center', subtitle: 'MARKDOWN' } };

export function isNote(n: Notebook): boolean {
  return n.kind === 'doc' || n.kind === 'md';
}

/** Notes that show in the list: documents and Markdown, not trashed, folder not trashed. */
export function visibleNotes(notebooks = useApp.getState().notebooks): Notebook[] {
  return notebooks.filter((n) => isNote(n) && isNotebookVisible(n));
}

/** The first line that has text: the full line, never shortened. */
export function firstLine(blocks: DocBlock[] | undefined): string {
  for (const b of blocks ?? []) {
    if (!isTextBlock(b)) continue;
    for (const line of inlineToText(b.html).split('\n')) if (line.trim()) return line.trim();
  }
  return '';
}

/** Short form for lists and tabs only; the content keeps the whole line. */
export function shortTitle(line: string): string {
  const chars = [...line.trim()];
  return chars.length > NOTE_TITLE_MAX ? `${chars.slice(0, NOTE_TITLE_MAX - 1).join('').trimEnd()}…` : chars.join('');
}

export function noteTitleFromBlocks(blocks: DocBlock[] | undefined): string {
  return shortTitle(firstLine(blocks));
}

export function hasContent(blocks: DocBlock[] | undefined): boolean {
  return (blocks ?? []).some((b) => (isTextBlock(b) ? !!inlineToText(b.html).trim() : b.type !== 'divider' && b.type !== 'toc'));
}

/**
 * Snippet under the title: the text after the title line for note-style documents, the
 * start of the text otherwise, Markdown syntax removed.
 */
export function noteSnippet(n: Notebook, text: string): string {
  if (n.kind === 'md') {
    const plain = markdownSnippetText(text);
    const lines = plain.split('\n').map((l) => l.trim()).filter(Boolean);
    const title = markdownTitle(text);
    if (lines[0] === title || lines[0] === n.title) lines.shift();
    return lines.join(' · ').slice(0, 240);
  }
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (n.autoTitle || lines[0] === n.title) lines.shift();
  return lines.join(' · ').slice(0, 240);
}

/** Typed text → blocks, keeping every line (the first one too). */
export function typedTextToBlocks(text: string): DocBlock[] {
  const blocks = textToBlocks(text);
  return blocks.length ? blocks : [newBlock('p')];
}

/** File a finished note into the library: one notebook, one page, title from the first line. */
export async function createNoteFromBlocks(blocks: DocBlock[], folderId: string | null): Promise<Notebook> {
  const title = noteTitleFromBlocks(blocks) || t('noteUntitled');
  const doc = blocks.length ? blocks : [newBlock('p')];
  return createNotebook({ title, folderId, kind: 'doc', paper: PAPER, cover: DOC_COVER, pages: [{ ...newPage('', PAPER), doc }], autoTitle: true });
}

/** Existing Markdown note titles, for duplicate-name suggestions. */
export function markdownTitles(): string[] {
  return useApp.getState().notebooks.filter((n) => n.kind === 'md' && !n.trashedAt).map((n) => n.title);
}

export function suggestMarkdownTitle(fileName: string): string {
  return uniqueTitle(baseName(fileName) || t('noteUntitled'), markdownTitles());
}

/** Store an imported Markdown file as its own note. The source string is kept exactly. */
export async function createMarkdownNote(title: string, md: MdSource, folderId: string | null): Promise<Notebook> {
  const page = { ...newPage('', PAPER), md: { ...md } };
  return createNotebook({ title: title.trim() || t('noteUntitled'), folderId, kind: 'md', paper: PAPER, cover: MD_COVER, pages: [page] });
}

/** Plain text of a note page for lists (the same text search uses). */
export function blocksPlain(blocks: DocBlock[] | undefined) {
  return docToText(blocks);
}

/** Old quick notes stored the first line as the title only; their body shows under it. */
export function legacyBodyBlocks(text: string): DocBlock[] {
  return text.split('\n').map((l) => newBlock('p', { html: escapeHtml(l) }));
}
