import { memo, useEffect, useRef, useState } from 'react';
import { promptDialog, t as tr, useApp, useT } from '../lib/store';
import type { Page } from '../lib/types';
import { pickNotebook, showMenu, type MenuItem } from '../lib/ui';
import { IcBookmark, IcBookmarkFill, IcCopy, IcDownload, IcEdit, IcMore, IcMove, IcPlus, IcTrash } from '../components/Icons';
import { exportPagePng, exportPagesPdf } from './exporter';
import { renderPageToCanvas } from './render';
import type { DocSession } from './session';
import { useSessionVersion } from './session';
import { setEditor } from './state';

const THUMB_W = 88;

const Thumb = memo(function Thumb({ page, idx, active, onOpen, onMenu }: { page: Page; idx: number; active: boolean; onOpen: () => void; onMenu: (el: HTMLElement | { clientX: number; clientY: number }) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLButtonElement>(null);
  const [seen, setSeen] = useState(false);
  const lang = useApp((s) => s.settings.lang);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setSeen(true), { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!seen) return;
    let live = true;
    const id = setTimeout(async () => {
      const scale = (THUMB_W * Math.min(2, devicePixelRatio || 1)) / page.w;
      try {
        const c = await renderPageToCanvas(page, scale, { lang });
        if (!live || !ref.current) return;
        ref.current.width = c.width;
        ref.current.height = c.height;
        ref.current.getContext('2d')!.drawImage(c, 0, 0);
      } catch {
        /* ignore */
      }
    }, 350);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [seen, page, lang]);
  return (
    <div className={`thumb ${active ? 'active' : ''}`} data-thumb-id={page.id}>
      <button
        ref={wrap}
        className="thumb-btn"
        onClick={onOpen}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu(e);
        }}
        aria-label={`${tr('page')} ${idx + 1}${page.title ? ': ' + page.title : ''}`}
        aria-current={active ? 'page' : undefined}
        style={{ aspectRatio: `${page.w}/${page.h}` }}
      >
        <canvas ref={ref} />
        {page.bookmarked && <span className="thumb-bm"><IcBookmarkFill size={14} /></span>}
        <span className="thumb-no">{idx + 1}</span>
      </button>
      <div className="thumb-cap">
        <span className="thumb-title">{page.title || idx + 1}</span>
        <button className="icon-btn sm thumb-more" aria-label={`${tr('more')}: ${tr('page')} ${idx + 1}`} onClick={(e) => onMenu(e.currentTarget)}>
          <IcMore size={16} />
        </button>
      </div>
    </div>
  );
});

export function pageMenu(session: DocSession, page: Page, idx: number): MenuItem[] {
  return [
    { label: tr('addPageAfter'), icon: <IcPlus size={18} />, onClick: () => session.addPage(page.id) },
    { label: tr('duplicatePage'), icon: <IcCopy size={18} />, onClick: () => session.duplicatePage(page.id) },
    {
      label: tr('renamePage'),
      icon: <IcEdit size={18} />,
      onClick: async () => {
        const v = await promptDialog(tr('renamePage'), page.title, tr('pageName'));
        if (v !== null) session.updatePageMeta(page.id, { title: v.trim() });
      },
    },
    { label: page.bookmarked ? tr('unbookmark') : tr('bookmark'), icon: page.bookmarked ? <IcBookmarkFill size={18} /> : <IcBookmark size={18} />, onClick: () => session.updatePageMeta(page.id, { bookmarked: !page.bookmarked }) },
    {
      label: tr('movePageTo'),
      icon: <IcMove size={18} />,
      onClick: async () => {
        const dest = await pickNotebook(tr('movePageTo'), session.notebookId);
        if (dest) await session.movePageTo(page.id, dest);
      },
    },
    { sep: true },
    { label: tr('exportPagePdf'), icon: <IcDownload size={18} />, onClick: () => void session.flush().then(() => exportPagesPdf([session.pages.get(page.id)!], `${session.notebook.title} - ${idx + 1}`)) },
    { label: tr('exportPagePng'), icon: <IcDownload size={18} />, onClick: () => void exportPagePng(session.pages.get(page.id)!, `${session.notebook.title} - ${idx + 1}`) },
    { sep: true },
    { label: tr('deletePage'), icon: <IcTrash size={18} />, danger: true, onClick: () => session.deletePage(page.id) },
  ];
}

export function Thumbnails({ session, currentPageId, onOpen }: { session: DocSession; currentPageId: string | null; onOpen: (id: string) => void }) {
  const t = useT();
  useSessionVersion(session);
  const pages = session.orderedPages();
  const listRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; over: number } | null>(null);
  const dragState = useRef<{ id: string; startY: number; started: boolean; timer?: ReturnType<typeof setTimeout>; pointerId: number; touch: boolean } | null>(null);

  // keep active thumb in view
  useEffect(() => {
    if (!currentPageId || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-thumb-id="${currentPageId}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [currentPageId]);

  const indexAt = (clientY: number) => {
    const items = [...(listRef.current?.querySelectorAll<HTMLElement>('.thumb') ?? [])];
    for (let i = 0; i < items.length; i++) {
      const r = items[i].getBoundingClientRect();
      if (clientY < r.top + r.height / 2) return i;
    }
    return items.length;
  };

  return (
    <aside className="thumbs" aria-label={t('thumbnails')}>
      <div
        className="thumb-list"
        ref={listRef}
        onPointerDown={(e) => {
          const th = (e.target as HTMLElement).closest<HTMLElement>('.thumb');
          if (!th || (e.target as HTMLElement).closest('.thumb-more')) return;
          const id = th.dataset.thumbId!;
          const touch = e.pointerType === 'touch';
          dragState.current = { id, startY: e.clientY, started: false, pointerId: e.pointerId, touch };
          if (touch) {
            // long-press to start dragging on touch so the list can still scroll
            dragState.current.timer = setTimeout(() => {
              if (!dragState.current) return;
              dragState.current.started = true;
              setDrag({ id, over: indexAt(e.clientY) });
              navigator.vibrate?.(10);
            }, 380);
          }
        }}
        onPointerMove={(e) => {
          const d = dragState.current;
          if (!d) return;
          if (!d.started && !d.touch && Math.abs(e.clientY - d.startY) > 8) {
            d.started = true;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }
          if (d.touch && !d.started && Math.abs(e.clientY - d.startY) > 10) {
            clearTimeout(d.timer);
            dragState.current = null;
            return;
          }
          if (d.started) {
            e.preventDefault();
            setDrag({ id: d.id, over: indexAt(e.clientY) });
            const lr = listRef.current!.getBoundingClientRect();
            if (e.clientY < lr.top + 30) listRef.current!.scrollTop -= 10;
            if (e.clientY > lr.bottom - 30) listRef.current!.scrollTop += 10;
          }
        }}
        onPointerUp={(e) => {
          const d = dragState.current;
          dragState.current = null;
          if (d?.timer) clearTimeout(d.timer);
          if (d?.started) {
            e.preventDefault();
            const to = indexAt(e.clientY);
            const from = session.order().indexOf(d.id);
            const target = to > from ? to - 1 : to;
            if (target !== from) session.movePage(d.id, target);
            setDrag(null);
            // swallow the click that follows a drag
            const stop = (ev: Event) => (ev.stopPropagation(), ev.preventDefault());
            window.addEventListener('click', stop, { capture: true, once: true });
            setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50);
          }
        }}
        onPointerCancel={() => {
          if (dragState.current?.timer) clearTimeout(dragState.current.timer);
          dragState.current = null;
          setDrag(null);
        }}
        style={drag ? { touchAction: 'none' } : undefined}
      >
        {pages.map((p, i) => (
          <div key={p.id} style={{ display: 'contents' }}>
            {drag && drag.over === i && <div className="drop-line" />}
            <div className={drag?.id === p.id ? 'thumb-dragging' : undefined} style={{ display: 'contents' }}>
              <Thumb
                page={p}
                idx={i}
                active={p.id === currentPageId}
                onOpen={() => onOpen(p.id)}
                onMenu={(el) => showMenu(el instanceof HTMLElement ? el : el, pageMenu(session, p, i), undefined, `${t('page')} ${i + 1}`)}
              />
            </div>
          </div>
        ))}
        {drag && drag.over === pages.length && <div className="drop-line" />}
        <button className="thumb-add" onClick={() => onOpen(session.addPage(currentPageId ?? undefined).id)} aria-label={t('addPage')} title={t('addPage')}>
          <IcPlus size={22} />
        </button>
      </div>
    </aside>
  );
}

export function useOpenPage(session: DocSession | null) {
  return (id: string) => {
    if (!session) return;
    setEditor({ currentPageId: id });
    useApp.setState({ jump: { notebookId: session.notebookId, pageId: id, nonce: Date.now() } });
  };
}
