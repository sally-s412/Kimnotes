// Floating actions for text selected in a PDF's text layer: highlight the
// selection with highlighter ink (one undo step) or copy it.
import { useEffect, useState } from 'react';
import { toast, useT } from '../lib/store';
import { uid } from '../lib/text';
import type { StrokeObj } from '../lib/types';
import { IcCopy, IcMarker } from '../components/Icons';
import type { DocSession } from './session';
import { useEditor } from './state';

interface Sel {
  pageId: string;
  text: string;
  x: number;
  y: number;
}

function currentSelection(): { range: Range; pageEl: HTMLElement } | null {
  const s = window.getSelection();
  if (!s || s.isCollapsed || !s.rangeCount) return null;
  const range = s.getRangeAt(0);
  const node = range.commonAncestorContainer;
  const el = (node.nodeType === 1 ? (node as Element) : node.parentElement)?.closest('.textLayer');
  const pageEl = el?.closest<HTMLElement>('.page[data-page-id]');
  if (!el || !pageEl || !s.toString().trim()) return null;
  return { range, pageEl };
}

/** Merge the selection's client rects into one rectangle per text line, in page units. */
export function selectionLineRects(range: Range, pageRect: DOMRect, zoom: number) {
  const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
  const lines: { x0: number; x1: number; y0: number; y1: number }[] = [];
  for (const r of rects.sort((a, b) => a.top - b.top || a.left - b.left)) {
    const x0 = (r.left - pageRect.left) / zoom, x1 = (r.right - pageRect.left) / zoom;
    const y0 = (r.top - pageRect.top) / zoom, y1 = (r.bottom - pageRect.top) / zoom;
    const same = lines.find((l) => Math.abs((l.y0 + l.y1) / 2 - (y0 + y1) / 2) < Math.min(l.y1 - l.y0, y1 - y0) * 0.5);
    if (same) {
      same.x0 = Math.min(same.x0, x0);
      same.x1 = Math.max(same.x1, x1);
      same.y0 = Math.min(same.y0, y0);
      same.y1 = Math.max(same.y1, y1);
    } else lines.push({ x0, x1, y0, y1 });
  }
  return lines;
}

export function PdfSelectionBar({ session }: { session: DocSession }) {
  const t = useT();
  const [sel, setSel] = useState<Sel | null>(null);
  useEffect(() => {
    const h = () => {
      const cur = currentSelection();
      if (!cur) return setSel(null);
      const r = cur.range.getBoundingClientRect();
      setSel({ pageId: cur.pageEl.dataset.pageId!, text: window.getSelection()!.toString(), x: r.left + r.width / 2, y: r.bottom });
    };
    document.addEventListener('selectionchange', h);
    return () => document.removeEventListener('selectionchange', h);
  }, []);
  if (!sel) return null;

  const highlight = () => {
    const cur = currentSelection();
    const page = cur && session.pages.get(sel.pageId);
    if (!cur || !page) return;
    const zoom = useEditor.getState().zoom;
    const color = useEditor.getState().styles.highlighter.color;
    const lines = selectionLineRects(cur.range, cur.pageEl.getBoundingClientRect(), zoom);
    const now = Date.now();
    const strokes: StrokeObj[] = lines.map((l) => {
      const h = (l.y1 - l.y0) * 1.05;
      const ym = (l.y0 + l.y1) / 2;
      // highlighter ink has round caps of radius h/2: inset the ends so it covers exactly the text
      const inset = Math.min(h / 2, (l.x1 - l.x0) / 2);
      return { id: uid(), type: 'stroke', tool: 'highlighter', color, width: h, points: [[l.x0 + inset, ym, 0.5, now], [l.x1 - inset, ym, 0.5, now + 1]] };
    });
    if (!strokes.length) return;
    session.setObjects(page.id, [...page.objects, ...strokes]);
    window.getSelection()?.removeAllRanges();
    setSel(null);
  };

  return (
    <div className="pdf-sel-bar" style={{ left: sel.x, top: sel.y + 8 }} role="toolbar" aria-label={t('selectText')} onMouseDown={(e) => e.preventDefault()}>
      <button className="btn btn-ghost sm" onClick={highlight}>
        <IcMarker size={18} /> {t('docHighlight')}
      </button>
      <button
        className="btn btn-ghost sm"
        onClick={() => {
          void navigator.clipboard?.writeText(sel.text).then(() => toast(t('copied'), 'success'), () => document.execCommand('copy'));
        }}
      >
        <IcCopy size={18} /> {t('copy')}
      </button>
    </div>
  );
}
