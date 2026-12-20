import { useEffect, useLayoutEffect, useRef } from 'react';
import { useT } from '../lib/store';
import type { BlockType, PageObject, StickyObj, TextBlock, TextFont, TextObj, TextRun } from '../lib/types';
import { IcBold, IcChecklist, IcHeading, IcItalic, IcList, IcUnderline } from '../components/Icons';
import { textStyle } from './Objects';
import type { DocSession } from './session';
import { setEditor, useEditor } from './state';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function blocksToHtml(blocks: TextBlock[]): string {
  return (blocks.length ? blocks : [{ type: 'p', runs: [] } as TextBlock])
    .map((b) => {
      const inner = b.runs
        .filter((r) => r.text)
        .map((r) => {
          let h = esc(r.text);
          if (r.color) h = `<span style="color:${r.color}">${h}</span>`;
          if (r.u) h = `<u>${h}</u>`;
          if (r.i) h = `<i>${h}</i>`;
          if (r.b) h = `<b>${h}</b>`;
          return h;
        })
        .join('');
      const cb = b.type === 'check' ? '<span class="cb" contenteditable="false"></span>' : '';
      return `<div class="blk ${b.type}${b.checked ? ' done' : ''}" data-checked="${b.checked ? 'true' : 'false'}">${cb}${inner || '<br>'}</div>`;
    })
    .join('');
}

function blockTypeOf(el: Element): BlockType {
  for (const k of ['h1', 'h2', 'li', 'check'] as BlockType[]) if (el.classList.contains(k)) return k;
  return 'p';
}

export function htmlToBlocks(root: HTMLElement): TextBlock[] {
  const blocks: TextBlock[] = [];
  const pushRuns = (node: Node, st: Omit<TextRun, 'text'>, runs: TextRun[]) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? '').replace(/\u200b/g, '');
      if (text) {
        const last = runs[runs.length - 1];
        if (last && !!last.b === !!st.b && !!last.i === !!st.i && !!last.u === !!st.u && last.color === st.color) last.text += text;
        else runs.push({ text, ...(st.b ? { b: true } : {}), ...(st.i ? { i: true } : {}), ...(st.u ? { u: true } : {}), ...(st.color ? { color: st.color } : {}) });
      }
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (node.classList.contains('cb')) return;
    const tag = node.tagName;
    const s = { ...st };
    if (tag === 'B' || tag === 'STRONG' || +node.style.fontWeight >= 600 || node.style.fontWeight === 'bold') s.b = true;
    if (tag === 'I' || tag === 'EM' || node.style.fontStyle === 'italic') s.i = true;
    if (tag === 'U' || node.style.textDecoration.includes('underline') || node.style.textDecorationLine?.includes('underline')) s.u = true;
    const col = node.getAttribute('color') || node.style.color;
    if (col) s.color = toHex(col);
    if (tag === 'BR') return;
    node.childNodes.forEach((c) => pushRuns(c, s, runs));
  };
  const handleBlock = (el: Element) => {
    const runs: TextRun[] = [];
    el.childNodes.forEach((c) => pushRuns(c, {}, runs));
    const type = blockTypeOf(el);
    blocks.push({ type, ...(type === 'check' ? { checked: (el as HTMLElement).dataset.checked === 'true' } : {}), runs });
  };
  // loose text nodes directly under root become paragraphs
  let loose: TextRun[] = [];
  root.childNodes.forEach((n) => {
    if (n instanceof HTMLElement && (n.classList.contains('blk') || n.tagName === 'DIV' || n.tagName === 'P')) {
      if (loose.length) blocks.push({ type: 'p', runs: loose }), (loose = []);
      handleBlock(n);
    } else pushRuns(n, {}, loose);
  });
  if (loose.length) blocks.push({ type: 'p', runs: loose });
  return blocks;
}

function toHex(c: string) {
  const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return c;
  return '#' + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('');
}

export function isEmptyBlocks(b: TextBlock[]) {
  return b.every((x) => x.runs.every((r) => !r.text.trim())) && !b.some((x) => x.type === 'check');
}

function currentBlock(root: HTMLElement): HTMLElement | null {
  const sel = getSelection();
  if (!sel?.rangeCount) return null;
  let n: Node | null = sel.getRangeAt(0).startContainer;
  while (n && n.parentNode !== root) n = n.parentNode;
  return n instanceof HTMLElement ? n : null;
}
function placeCaret(el: Node, atStart = true) {
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(atStart);
  const sel = getSelection()!;
  sel.removeAllRanges();
  sel.addRange(r);
}

const COLORS = ['#121A33', '#1F4FD6', '#D1343B', '#17885A', '#8A4FD8', '#E07A1F'];

/** Rich text editing overlay. Positions itself over the page in screen px. */
export function TextEditor({ session, pageId, obj, zoom, before }: { session: DocSession; pageId: string; obj: TextObj; zoom: number; before: PageObject[] }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const objRef = useRef(obj);
  objRef.current = obj;
  const committed = useRef(false);

  useLayoutEffect(() => {
    const el = ref.current!;
    el.innerHTML = blocksToHtml(obj.blocks);
    el.focus({ preventScroll: true });
    // caret at end
    const last = el.lastElementChild;
    if (last) placeCaret(last, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [obj.id]);

  const sync = (record = false) => {
    const el = ref.current;
    if (!el) return;
    const blocks = htmlToBlocks(el);
    const h = Math.max(30, el.offsetHeight);
    const page = session.pages.get(pageId);
    if (!page) return;
    const objs = page.objects.map((o) => (o.id === obj.id ? { ...(o as TextObj), blocks, h } : o));
    if (record) {
      const empty = isEmptyBlocks(blocks);
      const finalObjs = empty ? objs.filter((o) => o.id !== obj.id) : objs;
      const existedBefore = before.some((o) => o.id === obj.id);
      if (!empty || existedBefore) session.commitObjects(pageId, before, finalObjs);
      else session.setObjects(pageId, finalObjs, false);
    } else session.setObjects(pageId, objs, false);
  };

  // commit on unmount
  useEffect(
    () => () => {
      if (!committed.current) {
        committed.current = true;
        sync(true);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // keep the caret above the on-screen keyboard
  useEffect(() => {
    const vv = window.visualViewport;
    const keep = () => ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    vv?.addEventListener('resize', keep);
    const id = setTimeout(keep, 300);
    return () => {
      vv?.removeEventListener('resize', keep);
      clearTimeout(id);
    };
  }, []);

  const setBlockType = (type: BlockType) => {
    const el = ref.current!;
    const b = currentBlock(el) ?? (el.lastElementChild as HTMLElement | null);
    if (!b) return;
    const cur = blockTypeOf(b);
    const next = cur === type ? 'p' : type;
    b.className = `blk ${next}`;
    b.dataset.checked = 'false';
    b.querySelector(':scope > .cb')?.remove();
    if (next === 'check') {
      const cb = document.createElement('span');
      cb.className = 'cb';
      cb.contentEditable = 'false';
      b.prepend(cb);
    }
    sync();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    // never interfere with IME composition (Vietnamese Telex/VNI, Korean)
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    e.stopPropagation();
    const el = ref.current!;
    if (e.key === 'Escape') {
      e.preventDefault();
      setEditor({ editing: null });
      return;
    }
    const mod = e.metaKey || e.ctrlKey;
    if (mod && ['b', 'i', 'u'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      document.execCommand(e.key.toLowerCase() === 'b' ? 'bold' : e.key.toLowerCase() === 'i' ? 'italic' : 'underline');
      sync();
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const b = currentBlock(el);
      const sel = getSelection()!;
      if (!b || !sel.rangeCount) {
        document.execCommand('insertParagraph');
        return;
      }
      const type = blockTypeOf(b);
      const isEmpty = !b.textContent?.replace(/\u200b/g, '').trim();
      if (isEmpty && (type === 'li' || type === 'check')) {
        setBlockType(type); // toggles back to paragraph
        return;
      }
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const tail = document.createRange();
      tail.setStart(range.startContainer, range.startOffset);
      tail.setEndAfter(b.lastChild ?? b);
      const frag = tail.extractContents();
      const nb = document.createElement('div');
      const nt: BlockType = type === 'h1' || type === 'h2' ? 'p' : type;
      nb.className = `blk ${nt}`;
      nb.dataset.checked = 'false';
      if (nt === 'check') {
        const cb = document.createElement('span');
        cb.className = 'cb';
        cb.contentEditable = 'false';
        nb.appendChild(cb);
      }
      frag.querySelectorAll?.('.cb').forEach((x) => x.remove());
      nb.appendChild(frag);
      if (!nb.textContent) nb.appendChild(document.createElement('br'));
      if (!b.textContent && !b.querySelector('br')) b.appendChild(document.createElement('br'));
      b.after(nb);
      const firstText = [...nb.childNodes].find((n) => !(n instanceof HTMLElement && n.classList.contains('cb')));
      placeCaret(firstText ?? nb, true);
      sync();
      return;
    }
    if (e.key === 'Backspace') {
      const b = currentBlock(el);
      const sel = getSelection()!;
      if (b && sel.isCollapsed && sel.rangeCount) {
        const r = sel.getRangeAt(0).cloneRange();
        r.setStart(b, 0);
        const atStart = !r.toString();
        const type = blockTypeOf(b);
        if (atStart && type !== 'p') {
          e.preventDefault();
          setBlockType(type);
        }
      }
    }
  };

  const onPaste = (e: React.ClipboardEvent) => {
    const hasImage = [...e.clipboardData.items].some((i) => i.type.startsWith('image/'));
    if (hasImage) return; // bubble to editor-level image paste
    e.preventDefault();
    e.stopPropagation();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
  };

  const s = zoom;
  return (
    <>
      <div className="fmt-bar" style={{ left: obj.x * s, top: obj.y * s >= 54 ? obj.y * s - 54 : (obj.y + obj.h) * s + 8 }} onPointerDown={(e) => e.preventDefault()} role="toolbar" aria-label={t('text')}>
        <button className="icon-btn sm" title={t('heading1')} aria-label={t('heading1')} onClick={() => setBlockType('h1')}><IcHeading size={18} /></button>
        <button className="icon-btn sm" title={t('heading2')} aria-label={t('heading2')} onClick={() => setBlockType('h2')} style={{ fontWeight: 700, fontSize: 13 }}>H2</button>
        <button className="icon-btn sm" title={t('bullet')} aria-label={t('bullet')} onClick={() => setBlockType('li')}><IcList size={18} /></button>
        <button className="icon-btn sm" title={t('checklist')} aria-label={t('checklist')} onClick={() => setBlockType('check')}><IcChecklist size={18} /></button>
        <span className="vsep" />
        <button className="icon-btn sm" title={t('bold')} aria-label={t('bold')} onClick={() => (document.execCommand('bold'), sync())}><IcBold size={17} /></button>
        <button className="icon-btn sm" title={t('italic')} aria-label={t('italic')} onClick={() => (document.execCommand('italic'), sync())}><IcItalic size={17} /></button>
        <button className="icon-btn sm" title={t('underline')} aria-label={t('underline')} onClick={() => (document.execCommand('underline'), sync())}><IcUnderline size={17} /></button>
        <span className="vsep" />
        <select
          aria-label={t('font')}
          value={obj.font}
          onChange={(e) => {
            const font = e.target.value as TextFont;
            const p = session.pages.get(pageId)!;
            session.setObjects(pageId, p.objects.map((o) => (o.id === obj.id ? { ...(o as TextObj), font } : o)), false);
            setEditor({ textFont: font });
            setTimeout(() => ref.current?.focus(), 0);
          }}
        >
          <option value="sans">{t('fontSans')}</option>
          <option value="serif">{t('fontSerif')}</option>
          <option value="hand">{t('fontHand')}</option>
          <option value="mono">{t('fontMono')}</option>
        </select>
        <button
          className="icon-btn sm"
          aria-label={`${t('size')} −`}
          onClick={() => {
            const p = session.pages.get(pageId)!;
            const size = Math.max(10, obj.size - 2);
            session.setObjects(pageId, p.objects.map((o) => (o.id === obj.id ? { ...(o as TextObj), size } : o)), false);
            setEditor({ textSize: size });
          }}
        >
          A−
        </button>
        <span className="size-val" aria-live="polite">{obj.size}</span>
        <button
          className="icon-btn sm"
          aria-label={`${t('size')} +`}
          onClick={() => {
            const p = session.pages.get(pageId)!;
            const size = Math.min(96, obj.size + 2);
            session.setObjects(pageId, p.objects.map((o) => (o.id === obj.id ? { ...(o as TextObj), size } : o)), false);
            setEditor({ textSize: size });
          }}
        >
          A+
        </button>
        <span className="vsep" />
        {COLORS.map((c) => (
          <button key={c} className="dot" aria-label={c} style={{ background: c }} onClick={() => (document.execCommand('foreColor', false, c), sync())} />
        ))}
      </div>
      <div
        ref={ref}
        className="tx tx-edit"
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        role="textbox"
        aria-multiline="true"
        aria-label={t('text')}
        style={{ ...textStyle(obj), left: obj.x * s, top: obj.y * s, width: obj.w, transform: `scale(${s})`, transformOrigin: '0 0' }}
        onInput={() => sync()}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onPointerDown={(e) => {
          e.stopPropagation();
          const target = e.target as HTMLElement;
          if (target.classList.contains('cb')) {
            e.preventDefault();
            const b = target.parentElement!;
            const v = b.dataset.checked !== 'true';
            b.dataset.checked = String(v);
            b.classList.toggle('done', v);
            sync();
          }
        }}
        onBlur={(e) => {
          // clicking the format bar keeps focus via preventDefault; otherwise end editing
          if (!e.relatedTarget || !(e.relatedTarget as HTMLElement).closest('.fmt-bar')) {
            setTimeout(() => {
              if (document.activeElement !== ref.current && !document.activeElement?.closest('.fmt-bar')) setEditor({ editing: null });
            }, 120);
          }
        }}
      />
    </>
  );
}

/** Plain textarea editor for sticky notes. */
export function StickyEditor({ session, pageId, obj, zoom, before }: { session: DocSession; pageId: string; obj: StickyObj; zoom: number; before: PageObject[] }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const val = useRef(obj.text);
  useEffect(() => {
    ref.current?.focus();
    return () => {
      const p = session.pages.get(pageId);
      if (!p) return;
      const objs = p.objects.map((o) => (o.id === obj.id ? { ...(o as StickyObj), text: val.current } : o));
      session.commitObjects(pageId, before, objs);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <textarea
      ref={ref}
      className="sticky sticky-edit"
      defaultValue={obj.text}
      style={{ left: obj.x * zoom, top: obj.y * zoom, width: obj.w, height: obj.h, background: obj.color, transform: `scale(${zoom})`, transformOrigin: '0 0' }}
      onChange={(e) => (val.current = e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') useEditor.setState({ editing: null });
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onBlur={() => setTimeout(() => document.activeElement !== ref.current && useEditor.setState({ editing: null }), 100)}
    />
  );
}
