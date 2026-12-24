// Long-form block document editor ("Văn bản"). Each text block is its own
// contentEditable so the browser handles IME (Telex/VNI, Hangul) natively;
// blocks are kept as sanitized inline HTML in the page's `doc` field.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react';
import * as DB from '../lib/db';
import { headings, inlineToText, isTextBlock, listNumbers, newBlock, sanitizeInline, shortcutFor, textToBlocks, docToText } from '../lib/doc';
import { getNotebook, promptDialog, t as tr, toast, tracked, updateNotebook, useT } from '../lib/store';
import { noteTitleFromBlocks } from '../lib/notes';
import type { DocBlock, DocBlockType } from '../lib/types';
import { showMenu, type MenuItem } from '../lib/ui';
import { pickFile } from '../lib/importers';
import { useAssetUrl } from '../components/Cover';
import {
  IcArrowDown, IcArrowUp, IcBold, IcBullets, IcCheckbox, IcClose, IcCode, IcCopy, IcDivider, IcGrip, IcHeading, IcImage, IcItalic,
  IcLink, IcMarker, IcMore, IcNumbers, IcPlus, IcQuote, IcRedo, IcStrike, IcTable, IcToc, IcTrash, IcUnderline, IcUndo,
} from '../components/Icons';
import { useSessionVersion, type DocLike } from './session';

/* ───────── caret helpers ───────── */
function textLen(el: Node) {
  return el.textContent?.length ?? 0;
}
function caretOffset(el: HTMLElement): number | null {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const r = sel.getRangeAt(0);
  if (!el.contains(r.startContainer)) return null;
  const pre = document.createRange();
  pre.selectNodeContents(el);
  pre.setEnd(r.startContainer, r.startOffset);
  return pre.toString().length;
}
function setCaret(el: HTMLElement, offset: number | 'end') {
  el.focus({ preventScroll: false });
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  let left = offset === 'end' ? Infinity : offset;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  let placed = false;
  while ((node = walker.nextNode())) {
    const len = node.nodeValue?.length ?? 0;
    if (left <= len) {
      range.setStart(node, left);
      placed = true;
      break;
    }
    left -= len;
  }
  if (!placed) {
    range.selectNodeContents(el);
    range.collapse(offset !== 0 ? false : true);
  } else range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}
function caretAtFirstLine(el: HTMLElement) {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return true;
  const rects = sel.getRangeAt(0).getClientRects();
  const r = rects[0];
  if (!r) return (caretOffset(el) ?? 0) === 0;
  const lh = parseFloat(getComputedStyle(el).lineHeight) || 24;
  return r.top - el.getBoundingClientRect().top < lh * 0.8;
}
function caretAtLastLine(el: HTMLElement) {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return true;
  const rects = sel.getRangeAt(0).getClientRects();
  const r = rects[rects.length - 1];
  if (!r) return (caretOffset(el) ?? 0) >= textLen(el);
  const lh = parseFloat(getComputedStyle(el).lineHeight) || 24;
  return el.getBoundingClientRect().bottom - r.bottom < lh * 0.8;
}
/** Remove everything after the caret from `el` and return it as html. */
function extractAfterCaret(el: HTMLElement): string {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return '';
  const r = sel.getRangeAt(0);
  r.deleteContents();
  const tail = document.createRange();
  tail.setStart(r.endContainer, r.endOffset);
  tail.setEnd(el, el.childNodes.length);
  const frag = tail.extractContents();
  const box = document.createElement('div');
  box.appendChild(frag);
  return sanitizeInline(box.innerHTML);
}

/* ───────── editable text ───────── */
interface EditableProps {
  html: string;
  sync: number;
  className: string;
  placeholder?: string;
  readOnly: boolean;
  elRef?: (el: HTMLElement | null) => void;
  onChange: (html: string, el: HTMLElement) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLElement>, el: HTMLElement) => void;
  onPaste?: (e: ClipboardEvent<HTMLElement>, el: HTMLElement) => void;
  onFocus?: () => void;
  label?: string;
  spellCheck?: boolean;
}
const Editable = memo(function Editable({ html, sync, className, placeholder, readOnly, elRef, onChange, onKeyDown, onPaste, onFocus, label, spellCheck = true }: EditableProps) {
  const ref = useRef<HTMLDivElement>(null);
  const lastSync = useRef(-1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // only overwrite the DOM when it is stale: never while the user is typing in it,
    // unless an undo/redo (sync bump) says so
    const forced = lastSync.current !== sync;
    lastSync.current = sync;
    if (el.innerHTML !== html && (forced || document.activeElement !== el)) el.innerHTML = html;
    el.dataset.empty = el.textContent ? '' : '1';
  }, [html, sync]);
  // register in a layout effect so the parent can move focus into a new block
  // within the same commit (before the next keystroke arrives)
  useLayoutEffect(() => {
    elRef?.(ref.current);
    return () => elRef?.(null);
  }, [elRef]);
  return (
    <div
      ref={ref}
      className={className}
      contentEditable={!readOnly}
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label={label}
      data-placeholder={placeholder}
      spellCheck={spellCheck}
      onInput={(e) => {
        const el = e.currentTarget;
        el.dataset.empty = el.textContent ? '' : '1';
        onChange(sanitizeInline(el.innerHTML), el);
      }}
      onKeyDown={onKeyDown && ((e) => onKeyDown(e, e.currentTarget))}
      onPaste={onPaste && ((e) => onPaste(e, e.currentTarget))}
      onFocus={onFocus}
    />
  );
});

/* ───────── block catalogue ───────── */
function blockTypes(): { type: DocBlockType; label: string; icon: ReactNode; hint?: string }[] {
  return [
    { type: 'p', label: tr('docParagraph'), icon: <span className="bt-ic">¶</span> },
    { type: 'h1', label: tr('docH1'), icon: <span className="bt-ic">H1</span>, hint: '#' },
    { type: 'h2', label: tr('docH2'), icon: <span className="bt-ic">H2</span>, hint: '##' },
    { type: 'h3', label: tr('docH3'), icon: <span className="bt-ic">H3</span>, hint: '###' },
    { type: 'li', label: tr('docBullets'), icon: <IcBullets size={18} />, hint: '-' },
    { type: 'ol', label: tr('docNumbers'), icon: <IcNumbers size={18} />, hint: '1.' },
    { type: 'check', label: tr('docTodo'), icon: <IcCheckbox size={18} />, hint: '[]' },
    { type: 'quote', label: tr('docQuote'), icon: <IcQuote size={18} />, hint: '>' },
    { type: 'callout', label: tr('docCallout'), icon: <span className="bt-ic">💡</span>, hint: '!' },
    { type: 'code', label: tr('docCode'), icon: <IcCode size={18} />, hint: '```' },
  ];
}
function insertTypes(): { type: DocBlockType; label: string; icon: ReactNode }[] {
  return [
    { type: 'table', label: tr('docTable'), icon: <IcTable size={18} /> },
    { type: 'image', label: tr('docImage'), icon: <IcImage size={18} /> },
    { type: 'divider', label: tr('docDivider'), icon: <IcDivider size={18} /> },
    { type: 'toc', label: tr('docToc'), icon: <IcToc size={18} /> },
  ];
}

const LIST_TYPES: DocBlockType[] = ['li', 'ol', 'check'];
const MOD = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform) ? '⌘' : 'Ctrl+';

/* ───────── main editor ───────── */
export interface DocEditorProps {
  session: DocLike;
  readOnly: boolean;
  showOutline: boolean;
  /** 'note': quiet toolbar (the rest sits in Aa and …), for Ghi chú and the quick-note sheet */
  variant?: 'full' | 'note';
  /** put the caret at the end of the text on mount */
  autoFocus?: boolean;
  /** keyboard handling the host adds (e.g. Mod+Enter to finish a quick note) */
  onHostKey?: (e: KeyboardEvent<HTMLElement>) => boolean;
}

export function DocEditor({ session, readOnly, showOutline, variant = 'full', autoFocus, onHostKey }: DocEditorProps) {
  const t = useT();
  useSessionVersion(session);
  const pageId = session.order()[0];
  const page = pageId ? session.pages.get(pageId) : undefined;
  const nb = session.notebook;
  const blocks = useMemo<DocBlock[]>(() => (page?.doc?.length ? page.doc : [newBlock('p')]), [page?.doc]);
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const els = useRef(new Map<string, HTMLElement>());
  const pendingBefore = useRef<DocBlock[] | null>(null);
  const commitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusReq = useRef<{ id: string; at: number | 'end' } | null>(null);
  const [sync, setSync] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const [title, setTitle] = useState(nb.title);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => setTitle(nb.title), [nb.id, nb.title]);
  // note-style documents have no title field: the first line is the title
  const autoTitle = !!nb.autoTitle;
  const compact = variant === 'note';

  // keep the list title in step with the first line (display only; the content is untouched)
  useEffect(() => {
    if (!autoTitle || session.draft || readOnly) return;
    const next = noteTitleFromBlocks(blocks);
    const id = nb.id;
    const timer = setTimeout(() => {
      const cur = getNotebook(id);
      if (cur && next && cur.title !== next) void updateNotebook(id, { title: next });
    }, 600);
    return () => clearTimeout(timer);
  }, [blocks, autoTitle, session, readOnly, nb.id]);

  useLayoutEffect(() => {
    if (!autoFocus || readOnly) return;
    const last = [...blocksRef.current].reverse().find(isTextBlock);
    if (last) focusReq.current = { id: last.id, at: 'end' };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commit = useCallback(() => {
    if (commitTimer.current) clearTimeout(commitTimer.current);
    commitTimer.current = null;
    const before = pendingBefore.current;
    pendingBefore.current = null;
    if (before && pageId) session.setDoc(pageId, blocksRef.current, before);
  }, [session, pageId]);

  /** Apply new blocks. Typing is grouped into one undo step per pause; structure edits commit at once. */
  const change = useCallback(
    (next: DocBlock[], structural = false) => {
      if (!pageId) return;
      if (!pendingBefore.current) pendingBefore.current = blocksRef.current;
      blocksRef.current = next;
      session.setDoc(pageId, next);
      if (commitTimer.current) clearTimeout(commitTimer.current);
      if (structural) commit();
      else commitTimer.current = setTimeout(commit, 700);
    },
    [session, pageId, commit],
  );
  useEffect(() => () => commit(), [commit]);

  const undo = useCallback(
    (redo = false) => {
      commit();
      if (redo) session.redo();
      else session.undo();
      setSync((s) => s + 1);
    },
    [session, commit],
  );

  const focusBlock = useCallback((id: string, at: number | 'end' = 'end') => {
    focusReq.current = { id, at };
    const el = els.current.get(id);
    if (el) {
      setCaret(el, at);
      focusReq.current = null;
    }
  }, []);
  useLayoutEffect(() => {
    const req = focusReq.current;
    if (!req) return;
    const el = els.current.get(req.id);
    if (el) {
      setCaret(el, req.at);
      focusReq.current = null;
    }
  });

  const idx = (id: string) => blocksRef.current.findIndex((b) => b.id === id);
  const update = (id: string, patch: Partial<DocBlock>, structural = false) => {
    change(blocksRef.current.map((b) => (b.id === id ? { ...b, ...patch } : b)), structural);
  };
  const insertAfter = (id: string | null, add: DocBlock[], focus = true) => {
    const cur = blocksRef.current;
    const i = id ? cur.findIndex((b) => b.id === id) : cur.length - 1;
    const next = [...cur.slice(0, i + 1), ...add, ...cur.slice(i + 1)];
    // keep a writable paragraph after a trailing non-text block
    if (!isTextBlock(next[next.length - 1])) next.push(newBlock('p'));
    change(next, true);
    const target = [...add].reverse().find(isTextBlock) ?? next[next.indexOf(add[add.length - 1]) + 1];
    if (focus && target) focusReq.current = { id: target.id, at: 'end' };
  };
  const removeBlock = (id: string, focusPrev = true) => {
    const cur = blocksRef.current;
    const i = cur.findIndex((b) => b.id === id);
    let next = cur.filter((b) => b.id !== id);
    if (!next.length) next = [newBlock('p')];
    change(next, true);
    if (focusPrev) {
      const prev = [...next.slice(0, Math.max(0, i))].reverse().find(isTextBlock) ?? next.find(isTextBlock);
      if (prev) focusReq.current = { id: prev.id, at: 'end' };
    }
  };
  const moveBlock = (id: string, d: -1 | 1) => {
    const cur = [...blocksRef.current];
    const i = cur.findIndex((b) => b.id === id);
    const j = i + d;
    if (i < 0 || j < 0 || j >= cur.length) return;
    [cur[i], cur[j]] = [cur[j], cur[i]];
    change(cur, true);
    setSync((s) => s + 1);
  };
  const setType = (id: string, type: DocBlockType) => {
    const b = blocksRef.current.find((x) => x.id === id);
    if (!b) return;
    if (!TEXT_OK(type)) {
      void insertSpecial(type, id, !inlineToText(b.html).trim());
      return;
    }
    update(id, { type, checked: type === 'check' ? !!b.checked : undefined, indent: LIST_TYPES.includes(type) ? b.indent : undefined }, true);
    setSync((s) => s + 1);
    focusReq.current = { id, at: 'end' };
  };

  async function insertSpecial(type: DocBlockType, afterId: string | null, replace = false) {
    // inserting from an empty paragraph replaces it instead of leaving a gap
    const at = afterId ? blocksRef.current.find((b) => b.id === afterId) : undefined;
    if (at && at.type === 'p' && !inlineToText(at.html).trim()) replace = true;
    let blk: DocBlock;
    if (type === 'image') {
      const f = await pickFile('image/*');
      if (!f) return;
      const b = await imageBlock(f);
      if (!b) return;
      blk = b;
    } else blk = newBlock(type);
    if (replace && afterId) {
      const cur = blocksRef.current;
      const i = cur.findIndex((b) => b.id === afterId);
      const next = [...cur.slice(0, i), blk, ...cur.slice(i + 1)];
      if (!next[i + 1] || !isTextBlock(next[i + 1])) next.splice(i + 1, 0, newBlock('p'));
      change(next, true);
      focusReq.current = type === 'table' ? null : { id: next[i + 1].id, at: 0 };
    } else insertAfter(afterId, [blk, ...(type === 'table' ? [] : [])]);
  }

  async function imageBlock(file: File): Promise<DocBlock | null> {
    if (!file.type.startsWith('image/')) return null;
    const id = crypto.randomUUID();
    try {
      await tracked(DB.putAsset({ id, mime: file.type, blob: file, name: file.name, createdAt: Date.now() }));
    } catch {
      toast(tr('saveError'), 'error');
      return null;
    }
    return newBlock('image', { assetId: id, width: 100, caption: '' });
  }

  /* ───── keyboard in text blocks ───── */
  const onKey = (b: DocBlock) => (e: KeyboardEvent<HTMLElement>, el: HTMLElement) => {
    // Enter that confirms a Vietnamese/Korean IME composition is not a line break or a save
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (onHostKey?.(e)) return;
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    if (mod && k === 'z') {
      e.preventDefault();
      undo(e.shiftKey);
      return;
    }
    if (mod && k === 'y') {
      e.preventDefault();
      undo(true);
      return;
    }
    if (mod && !e.shiftKey && (k === 'b' || k === 'i' || k === 'u')) {
      e.preventDefault();
      document.execCommand(k === 'b' ? 'bold' : k === 'i' ? 'italic' : 'underline');
      return;
    }
    if (mod && e.shiftKey && k === 'x') {
      e.preventDefault();
      document.execCommand('strikeThrough');
      return;
    }
    if (mod && k === 'e') {
      e.preventDefault();
      wrapSelection('code');
      return;
    }
    if (mod && e.shiftKey && k === 'h') {
      e.preventDefault();
      wrapSelection('mark');
      return;
    }
    if (mod && k === 'k') {
      e.preventDefault();
      void addLink();
      return;
    }
    if (e.altKey && e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      moveBlock(b.id, e.key === 'ArrowUp' ? -1 : 1);
      focusReq.current = { id: b.id, at: caretOffset(el) ?? 'end' };
      return;
    }
    const i = idx(b.id);
    const cur = blocksRef.current;
    if (e.key === 'Enter' && (e.shiftKey || b.type === 'code')) {
      e.preventDefault();
      document.execCommand('insertLineBreak');
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const empty = !el.textContent;
      if (empty && (LIST_TYPES.includes(b.type) || b.type === 'quote' || b.type === 'callout')) {
        // Enter on an empty list item leaves the list
        if (b.indent) update(b.id, { indent: b.indent - 1 }, true);
        else update(b.id, { type: 'p', indent: undefined, checked: undefined }, true);
        setSync((s) => s + 1);
        focusReq.current = { id: b.id, at: 0 };
        return;
      }
      const tail = extractAfterCaret(el);
      const head = sanitizeInline(el.innerHTML);
      const type: DocBlockType = LIST_TYPES.includes(b.type) ? b.type : 'p';
      const nb2 = newBlock(type, { html: tail, indent: LIST_TYPES.includes(b.type) ? b.indent : undefined, checked: type === 'check' ? false : undefined });
      const next = [...cur.slice(0, i), { ...b, html: head }, nb2, ...cur.slice(i + 1)];
      change(next, true);
      focusReq.current = { id: nb2.id, at: 0 };
      return;
    }
    if (e.key === 'Tab') {
      if (LIST_TYPES.includes(b.type)) {
        e.preventDefault();
        const lv = Math.max(0, Math.min(3, (b.indent ?? 0) + (e.shiftKey ? -1 : 1)));
        update(b.id, { indent: lv }, true);
        focusReq.current = { id: b.id, at: caretOffset(el) ?? 'end' };
      }
      return;
    }
    const sel = window.getSelection();
    const collapsed = !!sel?.isCollapsed;
    if (e.key === 'Backspace' && collapsed && caretOffset(el) === 0) {
      e.preventDefault();
      if (b.type !== 'p') {
        if (LIST_TYPES.includes(b.type) && b.indent) update(b.id, { indent: b.indent - 1 }, true);
        else update(b.id, { type: 'p', indent: undefined, checked: undefined }, true);
        setSync((s) => s + 1);
        focusReq.current = { id: b.id, at: 0 };
        return;
      }
      const prev = cur[i - 1];
      if (!prev) return;
      if (!isTextBlock(prev)) {
        // remove the image/table/divider above instead of merging into it
        change(cur.filter((x) => x.id !== prev.id), true);
        focusReq.current = { id: b.id, at: 0 };
        return;
      }
      const joinAt = inlineToText(prev.html).length;
      const merged = { ...prev, html: sanitizeInline((prev.html ?? '') + (b.html ?? '')) };
      change(cur.filter((x) => x.id !== b.id).map((x) => (x.id === prev.id ? merged : x)), true);
      setSync((s) => s + 1);
      focusReq.current = { id: prev.id, at: joinAt };
      return;
    }
    if (e.key === 'Delete' && collapsed && caretOffset(el) === textLen(el)) {
      const nx = cur[i + 1];
      if (!nx) return;
      e.preventDefault();
      if (!isTextBlock(nx)) {
        change(cur.filter((x) => x.id !== nx.id), true);
        return;
      }
      const at = textLen(el);
      change(cur.filter((x) => x.id !== nx.id).map((x) => (x.id === b.id ? { ...b, html: sanitizeInline((b.html ?? '') + (nx.html ?? '')) } : x)), true);
      setSync((s) => s + 1);
      focusReq.current = { id: b.id, at };
      return;
    }
    if (e.key === 'ArrowUp' && caretAtFirstLine(el)) {
      const prev = [...cur.slice(0, i)].reverse().find(isTextBlock);
      if (prev) {
        e.preventDefault();
        focusBlock(prev.id, 'end');
      }
      return;
    }
    if (e.key === 'ArrowDown' && caretAtLastLine(el)) {
      const nx = cur.slice(i + 1).find(isTextBlock);
      if (nx) {
        e.preventDefault();
        focusBlock(nx.id, 0);
      }
    }
  };

  const onInput = (b: DocBlock) => (html: string, el: HTMLElement) => {
    const text = el.textContent ?? '';
    // "/" in an empty block opens the block menu
    if (text === '/' && b.type !== 'code') {
      el.innerHTML = '';
      el.dataset.empty = '1';
      update(b.id, { html: '' });
      openBlockMenu(el, b.id, true);
      return;
    }
    // Markdown-style shortcuts at the start of a block
    const m = text.match(/^(#{1,3}|[-*•]|1[.)]|\[ ?\]|\[x\]|>|```|!)[\s\u00a0]/i);
    if (m && b.type !== 'code' && shortcutFor(m[1].toLowerCase())?.type !== b.type) {
      const sc = shortcutFor(m[1].toLowerCase());
      if (sc) {
        const rest = sanitizeInline(stripLeading(el, m[0].length));
        update(b.id, { type: sc.type, html: rest, checked: sc.type === 'check' ? !!sc.checked : undefined }, true);
        setSync((s) => s + 1);
        focusReq.current = { id: b.id, at: 0 };
        return;
      }
    }
    const cm = text.match(/^\[( |x)?\][\s\u00a0]/i);
    if (cm && b.type === 'li') {
      const rest = sanitizeInline(stripLeading(el, cm[0].length));
      update(b.id, { type: 'check', html: rest, checked: (cm[1] ?? '').toLowerCase() === 'x' }, true);
      setSync((s) => s + 1);
      focusReq.current = { id: b.id, at: 0 };
      return;
    }
    if (/^(---|\*\*\*)[\s\u00a0]?$/.test(text) && b.type === 'p' && text.length >= 4) {
      const cur = blocksRef.current;
      const i = cur.findIndex((x) => x.id === b.id);
      const p = newBlock('p');
      change([...cur.slice(0, i), newBlock('divider'), p, ...cur.slice(i + 1)], true);
      focusReq.current = { id: p.id, at: 0 };
      return;
    }
    update(b.id, { html });
  };

  const onPaste = (b: DocBlock) => (e: ClipboardEvent<HTMLElement>, el: HTMLElement) => {
    const dt = e.clipboardData;
    const img = [...dt.items].find((i) => i.kind === 'file' && i.type.startsWith('image/'));
    if (img) {
      e.preventDefault();
      const f = img.getAsFile();
      if (f) void imageBlock(f).then((blk) => blk && insertAfter(b.id, [blk]));
      return;
    }
    const text = dt.getData('text/plain');
    const html = dt.getData('text/html');
    e.preventDefault();
    if (b.type !== 'code' && text.includes('\n') && text.trim().split('\n').length > 1) {
      const add = textToBlocks(text);
      if (!add.length) return;
      const empty = !el.textContent;
      if (empty) {
        const cur = blocksRef.current;
        const i = cur.findIndex((x) => x.id === b.id);
        change([...cur.slice(0, i), ...add, ...cur.slice(i + 1)], true);
        const last = add[add.length - 1];
        focusReq.current = { id: last.id, at: 'end' };
      } else insertAfter(b.id, add);
      return;
    }
    if (html && b.type !== 'code') document.execCommand('insertHTML', false, sanitizeInline(html));
    else document.execCommand('insertText', false, text);
  };

  function stripLeading(el: HTMLElement, n: number): string {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let left = n;
    let node: Node | null;
    while (left > 0 && (node = walker.nextNode())) {
      const v = node.nodeValue ?? '';
      const take = Math.min(left, v.length);
      node.nodeValue = v.slice(take);
      left -= take;
    }
    return el.innerHTML;
  }

  function wrapSelection(tag: 'code' | 'mark') {
    const sel = window.getSelection();
    if (!sel?.rangeCount || sel.isCollapsed) return;
    const r = sel.getRangeAt(0);
    const host = (r.commonAncestorContainer.nodeType === 1 ? (r.commonAncestorContainer as Element) : r.commonAncestorContainer.parentElement)?.closest('[contenteditable]');
    if (!host) return;
    const existing = (r.commonAncestorContainer.parentElement as Element | null)?.closest(tag);
    if (existing && host.contains(existing)) {
      existing.replaceWith(...existing.childNodes);
    } else {
      const w = document.createElement(tag);
      w.appendChild(r.extractContents());
      r.insertNode(w);
    }
    host.dispatchEvent(new Event('input', { bubbles: true }));
  }

  async function addLink() {
    const sel = window.getSelection();
    if (!sel?.rangeCount || sel.isCollapsed) {
      toast(t('docSelectFirst'));
      return;
    }
    const range = sel.getRangeAt(0).cloneRange();
    const url = await promptDialog(t('docLink'), 'https://');
    if (!url || !/^(https?:|mailto:)/i.test(url.trim())) return;
    sel.removeAllRanges();
    sel.addRange(range);
    document.execCommand('createLink', false, url.trim());
  }

  function openBlockMenu(anchor: HTMLElement, id: string, replaceEmpty = false) {
    const b = blocksRef.current.find((x) => x.id === id);
    const items: MenuItem[] = [
      { heading: t('docTurnInto') },
      ...blockTypes().map((bt) => ({ label: bt.label, icon: bt.icon, kbd: bt.hint, checked: b?.type === bt.type, onClick: () => setType(id, bt.type) })),
      { sep: true },
      { heading: t('docInsert') },
      ...insertTypes().map((it) => ({ label: it.label, icon: it.icon, onClick: () => void insertSpecial(it.type, id, replaceEmpty && !inlineToText(b?.html).trim()) })),
    ];
    showMenu(anchor, items, undefined, t('docBlockMenu'));
  }

  function blockMenu(anchor: HTMLElement, b: DocBlock) {
    const i = idx(b.id);
    const items: MenuItem[] = [
      ...(isTextBlock(b) ? [{ heading: t('docTurnInto') }, ...blockTypes().map((bt) => ({ label: bt.label, icon: bt.icon, checked: b.type === bt.type, onClick: () => setType(b.id, bt.type) })), { sep: true } as MenuItem] : []),
      { label: t('docMoveUp'), icon: <IcArrowUp size={18} />, kbd: 'Alt⇧↑', disabled: i <= 0, onClick: () => moveBlock(b.id, -1) },
      { label: t('docMoveDown'), icon: <IcArrowDown size={18} />, kbd: 'Alt⇧↓', disabled: i >= blocksRef.current.length - 1, onClick: () => moveBlock(b.id, 1) },
      { label: t('duplicate'), icon: <IcCopy size={18} />, onClick: () => insertAfter(b.id, [{ ...structuredClone(b), id: crypto.randomUUID() }], false) },
      { label: t('docAddBelow'), icon: <IcPlus size={18} />, onClick: () => insertAfter(b.id, [newBlock('p')]) },
      { sep: true },
      { label: t('delete'), icon: <IcTrash size={18} />, danger: true, onClick: () => removeBlock(b.id) },
    ];
    showMenu(anchor, items);
  }

  /* ───── drag & drop images ───── */
  const onDrop = (e: React.DragEvent) => {
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
    if (!files.length || readOnly) return;
    e.preventDefault();
    void (async () => {
      const add: DocBlock[] = [];
      for (const f of files) {
        const b = await imageBlock(f);
        if (b) add.push(b);
      }
      if (add.length) insertAfter(active ?? null, add);
    })();
  };

  const nums = useMemo(() => listNumbers(blocks), [blocks]);
  const heads = useMemo(() => headings(blocks), [blocks]);
  const stats = useMemo(() => {
    const txt = docToText(blocks);
    const words = (txt.match(/[\p{L}\p{N}]+/gu) ?? []).length;
    return { words, chars: txt.replace(/\s/g, '').length, minutes: Math.max(1, Math.round(words / 220)) };
  }, [blocks]);

  const activeBlock = blocks.find((b) => b.id === active);
  const scrollToHeading = (id: string) => {
    const el = els.current.get(id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!page) return null;

  return (
    <div className="doc-shell">
      {!readOnly && compact && (
        <div className="doc-toolbar note-toolbar" role="toolbar" aria-label={t('docFormat')} onMouseDown={(e) => (e.target as HTMLElement).closest('button') && e.preventDefault()}>
          <button className="icon-btn sm" onClick={() => setTypeActive('check')} aria-pressed={activeBlock?.type === 'check'} aria-label={t('docTodo')} title={t('docTodo')}><IcCheckbox size={19} /></button>
          <button className="icon-btn sm" onClick={() => setTypeActive('li')} aria-pressed={activeBlock?.type === 'li'} aria-label={t('docBullets')} title={t('docBullets')}><IcBullets size={19} /></button>
          <span className="tb-sep" />
          <button className="icon-btn sm" onClick={() => document.execCommand('bold')} aria-label={t('bold')} title={`${t('bold')} (${MOD}B)`}><IcBold size={18} /></button>
          <button className="icon-btn sm" onClick={() => document.execCommand('italic')} aria-label={t('italic')} title={`${t('italic')} (${MOD}I)`}><IcItalic size={18} /></button>
          <button className="icon-btn sm" onClick={() => void addLink()} aria-label={t('docLink')} title={`${t('docLink')} (${MOD}K)`}><IcLink size={18} /></button>
          <button
            className="icon-btn sm aa-btn"
            aria-haspopup="menu"
            aria-label={t('noteTextStyle')}
            title={t('noteTextStyle')}
            onClick={(e) => openStyleMenu(e.currentTarget)}
          >
            <span aria-hidden="true">Aa</span>
          </button>
          <button className="icon-btn sm" aria-haspopup="menu" aria-label={t('more')} title={t('noteInsert')} onClick={(e) => openInsertMenu(e.currentTarget)}>
            <IcMore size={19} />
          </button>
          <span className="spacer" />
          <button className="icon-btn sm" onClick={() => undo(false)} disabled={!session.canUndo && !pendingBefore.current} aria-label={t('undo')} title={`${t('undo')} (${MOD}Z)`}>
            <IcUndo size={18} />
          </button>
          <button className="icon-btn sm" onClick={() => undo(true)} disabled={!session.canRedo} aria-label={t('redo')} title={`${t('redo')} (${MOD}⇧Z)`}>
            <IcRedo size={18} />
          </button>
        </div>
      )}
      {!readOnly && !compact && (
        <div className="doc-toolbar" role="toolbar" aria-label={t('docFormat')} onMouseDown={(e) => (e.target as HTMLElement).closest('button') && e.preventDefault()}>
          <button className="icon-btn sm" onClick={() => undo(false)} disabled={!session.canUndo && !pendingBefore.current} aria-label={t('undo')} title={`${t('undo')} (Ctrl+Z)`}>
            <IcUndo size={18} />
          </button>
          <button className="icon-btn sm" onClick={() => undo(true)} disabled={!session.canRedo} aria-label={t('redo')} title={`${t('redo')} (Ctrl+Shift+Z)`}>
            <IcRedo size={18} />
          </button>
          <span className="tb-sep" />
          <button
            className="btn btn-ghost sm doc-type-btn"
            disabled={!activeBlock || !isTextBlock(activeBlock)}
            onClick={(e) => activeBlock && openTypeMenu(e.currentTarget, activeBlock)}
            aria-haspopup="menu"
          >
            <IcHeading size={16} /> {blockTypes().find((x) => x.type === activeBlock?.type)?.label ?? t('docParagraph')}
          </button>
          <span className="tb-sep" />
          <button className="icon-btn sm" onClick={() => document.execCommand('bold')} aria-label={t('bold')} title="Ctrl+B"><IcBold size={18} /></button>
          <button className="icon-btn sm" onClick={() => document.execCommand('italic')} aria-label={t('italic')} title="Ctrl+I"><IcItalic size={18} /></button>
          <button className="icon-btn sm" onClick={() => document.execCommand('underline')} aria-label={t('underline')} title="Ctrl+U"><IcUnderline size={18} /></button>
          <button className="icon-btn sm" onClick={() => document.execCommand('strikeThrough')} aria-label={t('docStrike')} title="Ctrl+Shift+X"><IcStrike size={18} /></button>
          <button className="icon-btn sm" onClick={() => wrapSelection('mark')} aria-label={t('docHighlight')} title="Ctrl+Shift+H"><IcMarker size={18} /></button>
          <button className="icon-btn sm" onClick={() => wrapSelection('code')} aria-label={t('docInlineCode')} title="Ctrl+E"><IcCode size={18} /></button>
          <button className="icon-btn sm" onClick={() => void addLink()} aria-label={t('docLink')} title="Ctrl+K"><IcLink size={18} /></button>
          <span className="tb-sep" />
          <button className="icon-btn sm" onClick={() => setTypeActive('li')} aria-label={t('docBullets')} title={t('docBullets')}><IcBullets size={18} /></button>
          <button className="icon-btn sm" onClick={() => setTypeActive('ol')} aria-label={t('docNumbers')} title={t('docNumbers')}><IcNumbers size={18} /></button>
          <button className="icon-btn sm" onClick={() => setTypeActive('check')} aria-label={t('docTodo')} title={t('docTodo')}><IcCheckbox size={18} /></button>
          <span className="tb-sep" />
          <button className="icon-btn sm" onClick={() => void insertSpecial('table', active ?? blocks[blocks.length - 1].id)} aria-label={t('docTable')} title={t('docTable')}><IcTable size={18} /></button>
          <button className="icon-btn sm" onClick={() => void insertSpecial('image', active ?? blocks[blocks.length - 1].id)} aria-label={t('docImage')} title={t('docImage')}><IcImage size={18} /></button>
          <button className="icon-btn sm" onClick={() => void insertSpecial('divider', active ?? blocks[blocks.length - 1].id)} aria-label={t('docDivider')} title={t('docDivider')}><IcDivider size={18} /></button>
          <button className="icon-btn sm" onClick={() => void insertSpecial('toc', active ?? blocks[blocks.length - 1].id)} aria-label={t('docToc')} title={t('docToc')}><IcToc size={18} /></button>
        </div>
      )}
      <div className="doc-body">
        <div className="doc-scroll" ref={scrollRef} onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()} onDrop={onDrop}>
          <article className={`doc-paper ${autoTitle ? 'note' : ''}`} data-testid="doc-paper">
            {!autoTitle && <textarea
              className="doc-title"
              value={title}
              rows={1}
              readOnly={readOnly}
              placeholder={t('untitled')}
              aria-label={t('docTitle')}
              onChange={(e) => setTitle(e.target.value.replace(/\n/g, ''))}
              onBlur={() => title.trim() !== nb.title && void updateNotebook(nb.id, { title: title.trim() || t('untitled') })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  (e.target as HTMLTextAreaElement).blur();
                  const first = blocks.find(isTextBlock);
                  if (first) focusBlock(first.id, 0);
                }
              }}
              ref={(el) => {
                if (el) {
                  el.style.height = 'auto';
                  el.style.height = `${el.scrollHeight}px`;
                }
              }}
            />}
            {!autoTitle && (
              <div className="doc-meta">
                {t('docStats', { w: stats.words, c: stats.chars, m: stats.minutes })}
              </div>
            )}
            {blocks.map((b, i) => (
              <div key={b.id} className={`doc-row ${b.type}${active === b.id ? ' active' : ''}`} data-block={b.type} style={b.indent ? { paddingLeft: b.indent * 26 } : undefined}>
                {!readOnly && (
                  <button className="doc-grip" aria-label={t('docBlockMenu')} title={t('docBlockMenu')} onClick={(e) => blockMenu(e.currentTarget, b)} tabIndex={-1}>
                    <IcGrip size={16} />
                  </button>
                )}
                <BlockView
                  b={b}
                  i={i}
                  firstOfNote={autoTitle && i === 0}
                  num={nums.get(b.id)}
                  heads={heads}
                  sync={sync}
                  readOnly={readOnly}
                  register={(el) => (el ? els.current.set(b.id, el) : els.current.delete(b.id))}
                  onChange={onInput(b)}
                  onKeyDown={onKey(b)}
                  onPaste={onPaste(b)}
                  onFocus={() => setActive(b.id)}
                  update={(patch, structural) => update(b.id, patch, structural)}
                  remove={() => removeBlock(b.id)}
                  scrollTo={scrollToHeading}
                  undo={undo}
                />
              </div>
            ))}
            {!readOnly && (
              <button
                className="doc-append"
                onClick={() => {
                  const last = blocks[blocks.length - 1];
                  if (last && isTextBlock(last) && !inlineToText(last.html).trim()) focusBlock(last.id, 0);
                  else insertAfter(null, [newBlock('p')]);
                }}
                aria-label={t('docAddBelow')}
              >
                <IcPlus size={16} /> {t('docClickToWrite')}
              </button>
            )}
          </article>
        </div>
        {showOutline && heads.length > 0 && (
          <nav className="doc-outline" aria-label={t('docToc')}>
            <h3>{t('docToc')}</h3>
            {heads.map((h) => (
              <button key={h.id} className={`lv${h.level}`} onClick={() => scrollToHeading(h.id)}>
                {h.text}
              </button>
            ))}
          </nav>
        )}
      </div>
    </div>
  );

  function setTypeActive(type: DocBlockType) {
    const b = blocksRef.current.find((x) => x.id === active);
    if (!b || !isTextBlock(b)) return;
    setType(b.id, b.type === type ? 'p' : type);
  }
  function openStyleMenu(anchor: HTMLElement) {
    const b = blocksRef.current.find((x) => x.id === active) ?? blocksRef.current.find(isTextBlock);
    const items: MenuItem[] = [
      { heading: t('noteTextStyle') },
      ...blockTypes()
        .filter((bt) => bt.type !== 'callout')
        .map((bt) => ({ label: bt.label, icon: bt.icon, kbd: bt.hint, checked: b?.type === bt.type, onClick: () => b && setType(b.id, bt.type) })),
      { sep: true },
      { label: t('underline'), icon: <IcUnderline size={18} />, kbd: `${MOD}U`, onClick: () => document.execCommand('underline') },
      { label: t('docStrike'), icon: <IcStrike size={18} />, kbd: `${MOD}⇧X`, onClick: () => document.execCommand('strikeThrough') },
      { label: t('docHighlight'), icon: <IcMarker size={18} />, kbd: `${MOD}⇧H`, onClick: () => wrapSelection('mark') },
      { label: t('docInlineCode'), icon: <IcCode size={18} />, kbd: `${MOD}E`, onClick: () => wrapSelection('code') },
    ];
    showMenu(anchor, items);
  }
  function openInsertMenu(anchor: HTMLElement) {
    const after = active ?? blocksRef.current[blocksRef.current.length - 1]?.id ?? null;
    showMenu(anchor, [
      { heading: t('noteInsert') },
      ...insertTypes()
        .filter((x) => x.type !== 'toc')
        .map((x) => ({ label: x.label, icon: x.icon, onClick: () => void insertSpecial(x.type, after) })),
      { label: t('docNumbers'), icon: <IcNumbers size={18} />, onClick: () => setTypeActive('ol') },
      { label: t('docQuote'), icon: <IcQuote size={18} />, onClick: () => setTypeActive('quote') },
    ]);
  }
  function openTypeMenu(anchor: HTMLElement, b: DocBlock) {
    showMenu(anchor, blockTypes().map((bt) => ({ label: bt.label, icon: bt.icon, kbd: bt.hint, checked: b.type === bt.type, onClick: () => setType(b.id, bt.type) })));
  }
}

const TEXT_OK = (t: DocBlockType) => !['table', 'image', 'divider', 'toc'].includes(t);

/* ───────── single block ───────── */
interface BlockViewProps {
  firstOfNote?: boolean;
  b: DocBlock;
  i: number;
  num?: number;
  heads: ReturnType<typeof headings>;
  sync: number;
  readOnly: boolean;
  register: (el: HTMLElement | null) => void;
  onChange: (html: string, el: HTMLElement) => void;
  onKeyDown: (e: KeyboardEvent<HTMLElement>, el: HTMLElement) => void;
  onPaste: (e: ClipboardEvent<HTMLElement>, el: HTMLElement) => void;
  onFocus: () => void;
  update: (patch: Partial<DocBlock>, structural?: boolean) => void;
  remove: () => void;
  scrollTo: (id: string) => void;
  undo: (redo?: boolean) => void;
}
function BlockView(p: BlockViewProps) {
  const t = useT();
  const { b } = p;
  const placeholder = p.firstOfNote
    ? t('notePlaceholder')
    : b.type === 'h1' ? t('docH1') : b.type === 'h2' ? t('docH2') : b.type === 'h3' ? t('docH3') : b.type === 'p' ? t('docPlaceholder') : b.type === 'code' ? 'code' : t('docListPlaceholder');
  if (isTextBlock(b)) {
    const ed = (
      <Editable
        html={b.html ?? ''}
        sync={p.sync}
        className={`doc-text t-${b.type}`}
        placeholder={placeholder}
        readOnly={p.readOnly}
        elRef={p.register}
        onChange={p.onChange}
        onKeyDown={p.onKeyDown}
        onPaste={p.onPaste}
        onFocus={p.onFocus}
        label={placeholder}
        spellCheck={b.type !== 'code'}
      />
    );
    if (b.type === 'li') return <><span className="doc-bullet" aria-hidden="true">{['•', '◦', '▪', '–'][b.indent ?? 0]}</span>{ed}</>;
    if (b.type === 'ol') return <><span className="doc-num" aria-hidden="true">{p.num}.</span>{ed}</>;
    if (b.type === 'check')
      return (
        <>
          <input type="checkbox" className="doc-check" checked={!!b.checked} disabled={p.readOnly} onChange={(e) => p.update({ checked: e.target.checked }, true)} aria-label={t('docTodo')} />
          {ed}
        </>
      );
    if (b.type === 'callout') return <><span className="doc-callout-ic" aria-hidden="true">💡</span>{ed}</>;
    return ed;
  }
  if (b.type === 'divider') return <hr className="doc-hr" />;
  if (b.type === 'toc')
    return (
      <nav className="doc-toc" aria-label={t('docToc')}>
        <div className="doc-toc-title">{t('docToc')}</div>
        {p.heads.length ? (
          p.heads.map((h) => (
            <button key={h.id} className={`lv${h.level}`} onClick={() => p.scrollTo(h.id)}>
              {h.text}
            </button>
          ))
        ) : (
          <div className="doc-toc-empty">{t('docTocEmpty')}</div>
        )}
      </nav>
    );
  if (b.type === 'image') return <ImageBlock {...p} />;
  if (b.type === 'table') return <TableBlock {...p} />;
  return null;
}

function ImageBlock({ b, readOnly, update, remove }: BlockViewProps) {
  const t = useT();
  const url = useAssetUrl(b.assetId);
  const [cap, setCap] = useState(b.caption ?? '');
  useEffect(() => setCap(b.caption ?? ''), [b.caption]);
  return (
    <figure className="doc-figure">
      {url ? <img src={url} alt={b.caption ?? ''} style={{ width: `${b.width ?? 100}%` }} draggable={false} /> : <div className="doc-img-missing">{t('docImage')}</div>}
      {!readOnly && (
        <div className="doc-img-tools" role="group" aria-label={t('docImageSize')}>
          {[33, 50, 75, 100].map((w) => (
            <button key={w} className="chip sm" aria-pressed={(b.width ?? 100) === w} onClick={() => update({ width: w }, true)}>
              {w}%
            </button>
          ))}
          <button className="icon-btn sm danger" onClick={remove} aria-label={t('delete')}>
            <IcTrash size={16} />
          </button>
        </div>
      )}
      {(cap || !readOnly) && (
        <input
          className="doc-caption"
          value={cap}
          readOnly={readOnly}
          placeholder={t('docCaption')}
          aria-label={t('docCaption')}
          onChange={(e) => setCap(e.target.value)}
          onBlur={() => cap !== (b.caption ?? '') && update({ caption: cap }, true)}
        />
      )}
    </figure>
  );
}

function TableBlock({ b, readOnly, sync, update, remove, undo }: BlockViewProps) {
  const t = useT();
  const rows = b.rows ?? [['']];
  const [cell, setCell] = useState<[number, number] | null>(null);
  const cells = useRef(new Map<string, HTMLElement>());
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const setRows = (next: string[][], structural = true) => update({ rows: next }, structural);
  const pendingCell = useRef<string | null>(null);
  const focusCell = (r: number, c: number) => {
    const el = cells.current.get(`${r}:${c}`);
    if (el) setCaret(el, 'end');
    else pendingCell.current = `${r}:${c}`; // a row that renders in this commit
  };
  useLayoutEffect(() => {
    const k = pendingCell.current;
    const el = k ? cells.current.get(k) : null;
    if (el) {
      pendingCell.current = null;
      setCaret(el, 'end');
    }
  });
  const cols = rows[0]?.length ?? 1;
  const [r0, c0] = cell ?? [rows.length - 1, cols - 1];
  const ops: { label: string; run: () => void; danger?: boolean; disabled?: boolean }[] = [
    { label: t('docRowAbove'), run: () => setRows([...rows.slice(0, r0), Array(cols).fill(''), ...rows.slice(r0)]) },
    { label: t('docRowBelow'), run: () => setRows([...rows.slice(0, r0 + 1), Array(cols).fill(''), ...rows.slice(r0 + 1)]) },
    { label: t('docColLeft'), run: () => setRows(rows.map((r) => [...r.slice(0, c0), '', ...r.slice(c0)])) },
    { label: t('docColRight'), run: () => setRows(rows.map((r) => [...r.slice(0, c0 + 1), '', ...r.slice(c0 + 1)])) },
    { label: t('docDelRow'), disabled: rows.length <= 1, run: () => setRows(rows.filter((_, i) => i !== r0)) },
    { label: t('docDelCol'), disabled: cols <= 1, run: () => setRows(rows.map((r) => r.filter((_, i) => i !== c0))) },
  ];
  return (
    <div className="doc-table-wrap">
      {!readOnly && (
        <div className="doc-table-tools" onMouseDown={(e) => e.preventDefault()}>
          <button className="chip sm" onClick={(e) => showMenu(e.currentTarget, ops.map((o) => ({ label: o.label, onClick: o.run, disabled: o.disabled })))}>
            <IcTable size={14} /> {t('docTableEdit')}
          </button>
          <button className="chip sm" onClick={() => update({ header: !b.header }, true)} aria-pressed={!!b.header}>
            {t('docHeaderRow')}
          </button>
          <button className="chip sm" onClick={() => setRows([...rows, Array(cols).fill('')])}>+ {t('docRow')}</button>
          <button className="chip sm" onClick={() => setRows(rows.map((r) => [...r, '']))}>+ {t('docCol')}</button>
          <button className="icon-btn sm danger" onClick={remove} aria-label={t('delete')}>
            <IcClose size={16} />
          </button>
        </div>
      )}
      <div className="doc-table-scroll">
        <table className="doc-table">
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri} className={b.header && ri === 0 ? 'head' : undefined}>
                {r.map((c, ci) => (
                  <td key={ci} className={cell && cell[0] === ri && cell[1] === ci ? 'sel' : undefined}>
                    <Editable
                      html={c}
                      sync={sync}
                      className="doc-cell"
                      readOnly={readOnly}
                      label={`${t('docTable')} ${ri + 1}:${ci + 1}`}
                      elRef={(el) => (el ? cells.current.set(`${ri}:${ci}`, el) : cells.current.delete(`${ri}:${ci}`))}
                      onFocus={() => setCell([ri, ci])}
                      onChange={(html) => setRows(rowsRef.current.map((row, i) => (i === ri ? row.map((x, j) => (j === ci ? html : x)) : row)), false)}
                      onKeyDown={(e) => {
                        const mod = e.metaKey || e.ctrlKey;
                        if (mod && e.key.toLowerCase() === 'z') {
                          e.preventDefault();
                          undo(e.shiftKey);
                        } else if (e.key === 'Tab') {
                          e.preventDefault();
                          let nr = ri, nc = ci + (e.shiftKey ? -1 : 1);
                          if (nc >= cols) (nc = 0), nr++;
                          if (nc < 0) (nc = cols - 1), nr--;
                          if (nr >= rows.length) {
                            setRows([...rows, Array(cols).fill('')]);
                            nr = rows.length;
                          }
                          if (nr >= 0) focusCell(nr, nc);
                        } else if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          if (ri + 1 < rows.length) focusCell(ri + 1, ci);
                          else document.execCommand('insertLineBreak');
                        }
                      }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
