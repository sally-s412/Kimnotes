// An outside Markdown file opened for reading. It lives only in memory: no record, no
// sync, nothing sent to an AI, no history. Closing leaves the library exactly as it was.
import { create } from 'zustand';
import { pickFile } from './importers';
import { deliverFile, encodeMarkdown, readMarkdownFile, safeMdFileName, uniqueTitle, type MdReadError } from './markdown';
import { confirmDialog, promptDialog, t, toast } from './store';
import { markdownTitles, suggestMarkdownTitle } from './notes';
import type { MdSource } from './types';

export interface OpenFile {
  name: string;
  size: number;
  /** the file as read: export of an unedited file gives these exact bytes */
  original: MdSource;
  /** working copy (in memory only) */
  text: string;
}

interface MdFileState {
  file: OpenFile | null;
}
export const useMdFile = create<MdFileState>(() => ({ file: null }));

export const MD_ACCEPT = '.md,.markdown,.MD,.MARKDOWN,text/markdown,text/x-markdown,text/plain';

export function isDirty(f: OpenFile | null) {
  return !!f && f.text !== f.original.text;
}

export function readErrorText(e: MdReadError) {
  return e === 'notMarkdown' ? t('mdErrNotMd') : e === 'tooLarge' ? t('mdErrTooLarge') : e === 'binary' ? t('mdErrBinary') : t('mdErrEncoding');
}

export async function openMarkdownFile(file: File): Promise<boolean> {
  const cur = useMdFile.getState().file;
  if (isDirty(cur) && !(await confirmDialog(t('mdReplaceTitle'), t('mdReplaceMsg', { name: cur!.name }), { okLabel: t('mdDiscard'), danger: true }))) return false;
  const r = await readMarkdownFile(file);
  if (!r.ok) {
    toast(`${r.name}: ${readErrorText(r.error)}`, 'error', { label: t('mdPickAgain'), run: () => void openMarkdownPicker() });
    return false;
  }
  useMdFile.setState({ file: { name: r.name, size: r.size, original: r.md, text: r.md.text } });
  return true;
}

/** System file picker (desktop and phones). Cancelling changes nothing. */
export async function openMarkdownPicker() {
  const f = await pickFile(MD_ACCEPT);
  if (f) await openMarkdownFile(f);
}

export function editFileText(text: string) {
  const f = useMdFile.getState().file;
  if (f) useMdFile.setState({ file: { ...f, text } });
}

export function closeMarkdownFile() {
  useMdFile.setState({ file: null });
}

/** Ask for a name; a name already used suggests "name (2)" instead of overwriting. */
export async function askMarkdownTitle(fileName: string): Promise<string | null> {
  let suggestion = suggestMarkdownTitle(fileName);
  let title = t('mdSaveTitle');
  for (;;) {
    const v = await promptDialog(title, suggestion);
    if (v === null) return null;
    const name = v.trim() || suggestion;
    const unique = uniqueTitle(name, markdownTitles());
    if (unique === name) return name;
    suggestion = unique;
    title = t('mdNameTaken', { name });
  }
}

export async function exportMd(name: string, md: { text: string; bom?: boolean }, share = false) {
  const res = await deliverFile(encodeMarkdown(md), safeMdFileName(name), share ? 'share' : 'download');
  if (res === 'downloaded') toast(t('mdExported', { name: safeMdFileName(name) }), 'success');
}

