import { useCallback, useEffect, useRef, useState } from 'react';
import {
  closeTab,
  getNotebook,
  navigate,
  openNotebook,
  t as tr,
  updateSettings,
  useApp,
  useT,
} from '../lib/store';
import type { Page, PageObject } from '../lib/types';
import { ensureUnlocked, isLockedNow, useLockedNow, verifyOwner } from '../lib/lock';
import { pickNotebook, showMenu, type MenuItem } from '../lib/ui';
import { uid } from '../lib/text';
import {
  IcAlert,
  IcBook,
  IcChevLeft,
  IcChevRight,
  IcClose,
  IcCopy,
  IcDoc,
  IcDownload,
  IcEye,
  IcFocus,
  IcLayers,
  IcLock,
  IcSpark,
  IcMore,
  IcPdf,
  IcPlus,
  IcShare,
  IcSplit,
  IcThumbs,
  IcTrash,
  IcUnlock,
  IcZoomIn,
  IcZoomOut,
  IcCheck,
  IcBookmark,
  IcMic,
  IcText,
  IcEdit,
} from '../components/Icons';
import { EditorCanvas } from './Canvas';
import { exportNotebookPdf, exportPagePng } from './exporter';
import { objBox, transformObj, unionBox } from './geometry';
import { insertImage } from './insert';
import { PageView } from './PageView';
import { AudioPanel, OutlinePanel, RecorderBar, TrashPanel } from './Panels';
import { getSession, retryAll, useSessionVersion, type DocSession } from './session';
import { setEditor, useEditor, type Tool } from './state';
import { Thumbnails, useOpenPage } from './Thumbnails';
import { Toolbar } from './Toolbar';
import { DocEditor } from './DocEditor';
import { KimPanel, OcrButton } from './KimPanel';
import { useKim } from '../lib/kim';
import { PdfSelectionBar } from './PdfSelectionBar';
import { HistoryPanel } from './HistoryPanel';
import { useSync } from '../lib/sync';
import { openShare } from '../components/ShareDialog';
import { IcHistory, IcUsers } from '../components/Icons';
import { exportDocHtml, exportDocMarkdown, printDoc } from './docExport';
import { exportLibrary } from '../lib/backup';
import { downloadBlob } from './render';

/* ───────── object clipboard (in-app; images also go through the system clipboard) ───────── */
let clip: PageObject[] | null = null;

function selectedObjects(session: DocSession) {
  const sel = useEditor.getState().selection;
  if (!sel) return null;
  const page = session.pages.get(sel.pageId);
  if (!page) return null;
  const ids = new Set(sel.ids);
  return { page, ids, objs: page.objects.filter((o) => ids.has(o.id)) };
}

export function deleteSelection(session: DocSession) {
  const s = selectedObjects(session);
  if (!s) return;
  const keep = s.page.objects.filter((o) => !s.ids.has(o.id) || o.locked);
  session.setObjects(s.page.id, keep);
  setEditor({ selection: null });
}
function copySelection(session: DocSession) {
  const s = selectedObjects(session);
  if (s) clip = structuredClone(s.objs);
}
function pasteObjects(session: DocSession, pageId: string, objs: PageObject[], offset = 24) {
  const page = session.pages.get(pageId);
  if (!page) return;
  const fresh = objs.map((o) => ({ ...(transformObj(structuredClone(o), offset, offset) as PageObject), id: uid(), locked: false, rec: undefined }));
  session.setObjects(pageId, [...page.objects, ...fresh]);
  setEditor({ selection: { pageId, ids: fresh.map((o) => o.id) }, tool: 'lasso' });
}
function reorder(session: DocSession, dir: 'front' | 'back') {
  const s = selectedObjects(session);
  if (!s) return;
  const rest = s.page.objects.filter((o) => !s.ids.has(o.id));
  session.setObjects(s.page.id, dir === 'front' ? [...rest, ...s.objs] : [...s.objs, ...rest]);
}
function toggleLock(session: DocSession) {
  const s = selectedObjects(session);
  if (!s) return;
  const lock = !s.objs.every((o) => o.locked);
  session.setObjects(
    s.page.id,
    s.page.objects.map((o) => (s.ids.has(o.id) ? { ...o, locked: lock } : o)),
  );
}

function SelectionBar({ session }: { session: DocSession }) {
  const t = useT();
  const kimOn = useKim((s) => !!s.configured);
  const sel = useEditor((s) => s.selection);
  useSessionVersion(session);
  if (!sel) return null;
  const page = session.pages.get(sel.pageId);
  if (!page) return null;
  const objs = page.objects.filter((o) => sel.ids.includes(o.id));
  if (!objs.length) return null;
  const locked = objs.every((o) => o.locked);
  const box = unionBox(objs.map(objBox));
  return (
    <div className="sel-bar" role="toolbar" aria-label={t('selected')}>
      <span className="sel-count">{objs.length}</span>
      <button className="icon-btn sm" title={t('copy')} aria-label={t('copy')} onClick={() => copySelection(session)}>
        <IcCopy size={18} />
      </button>
      <button className="icon-btn sm" title={t('duplicate')} aria-label={t('duplicate')} onClick={() => pasteObjects(session, page.id, objs)}>
        <IcLayers size={18} />
      </button>
      <button className="icon-btn sm" title={t('bringFront')} aria-label={t('bringFront')} onClick={() => reorder(session, 'front')}>
        <span className="txt-ic">↑</span>
      </button>
      <button className="icon-btn sm" title={t('sendBack')} aria-label={t('sendBack')} onClick={() => reorder(session, 'back')}>
        <span className="txt-ic">↓</span>
      </button>
      <button className="icon-btn sm" title={locked ? t('unlock') : t('lock')} aria-label={locked ? t('unlock') : t('lock')} aria-pressed={locked} onClick={() => toggleLock(session)}>
        {locked ? <IcLock size={18} /> : <IcUnlock size={18} />}
      </button>
      <button
        className="icon-btn sm"
        title={t('exportRegion')}
        aria-label={t('exportRegion')}
        onClick={() => box && void exportPagePng(page, `${session.notebook.title} - ${t('selected')}`, { x: box.x - 12, y: box.y - 12, w: box.w + 24, h: box.h + 24 })}
      >
        <IcDownload size={18} />
      </button>
      {kimOn && <OcrButton session={session} pageId={page.id} ids={sel.ids} />}
      <button className="icon-btn sm danger" title={t('delete')} aria-label={t('delete')} onClick={() => deleteSelection(session)}>
        <IcTrash size={18} />
      </button>
    </div>
  );
}

function SaveStatus({ session }: { session: DocSession | null }) {
  const t = useT();
  const save = useApp((s) => s.save);
  const err = useApp((s) => s.saveError);
  const online = useApp((s) => s.online);
  if (save === 'error') {
    return (
      <button
        className="status-pill error"
        aria-live="assertive"
        title={err}
        onClick={(e) =>
          showMenu(e.currentTarget, [
            { heading: t('saveErrorDesc') },
            { label: t('retry'), onClick: () => void retryAll() },
            { label: t('exportCopy'), icon: <IcDownload size={18} />, onClick: () => session && void exportNotebookPdf(session.notebook, session.orderedPages()) },
            {
              label: t('exportLibrary'),
              icon: <IcDownload size={18} />,
              onClick: async () => {
                if (useApp.getState().notebooks.some((n) => n.locked) && !(await verifyOwner(t('exportLibrary')))) return;
                const blob = await exportLibrary();
                downloadBlob(blob, `kimnotes-backup-${new Date().toISOString().slice(0, 10)}.zip`);
              },
            },
          ])
        }
      >
        <IcAlert size={16} /> {t('saveError')}
      </button>
    );
  }
  return (
    <span className={`status-pill ${save}`} role="status" aria-live="polite" title={online ? undefined : t('offline')}>
      {save === 'saving' ? <span className="spin" aria-hidden="true" /> : <IcCheck size={16} />}
      <span className="status-text">{save === 'saving' ? t('saving') : t('savedLocal')}</span>
    </span>
  );
}

/** Read-only viewer for the side-by-side notebook / PDF. Has its own zoom. */
function SideViewer({ notebookId }: { notebookId: string }) {
  const session = getSession(notebookId);
  useSessionVersion(session);
  const lang = useApp((s) => s.settings.lang);
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(400);
  const [vis, setVis] = useState<Set<string>>(new Set());
  const els = useRef(new Map<string, HTMLDivElement>());
  const pages = session.orderedPages();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const computeVis = useCallback(() => {
    const vp = ref.current;
    if (!vp) return;
    const top = vp.scrollTop - 600;
    const bottom = vp.scrollTop + vp.clientHeight + 600;
    const next = new Set<string>();
    for (const [id, el] of els.current) if (el.offsetTop + el.offsetHeight > top && el.offsetTop < bottom) next.add(id);
    setVis((prev) => (prev.size === next.size && [...next].every((x) => prev.has(x)) ? prev : next));
  }, []);
  useEffect(() => {
    computeVis();
  }, [w, pages.length, computeVis]);
  const register = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) els.current.set(id, el);
    else els.current.delete(id);
  }, []);
  const noop = useCallback(() => {}, []);
  const maxW = Math.max(...pages.map((p) => p.w), 1);
  if (session.notebook?.kind === 'doc') return <div className="side-viewer doc-side"><DocEditor session={session} readOnly showOutline={false} /></div>;
  const zoom = Math.max(0.15, (w - 24) / maxW);
  return (
    <div className="side-viewer" ref={ref} onScroll={computeVis}>
      <div className="pages">
        {pages.map((p, i) => (
          <PageView
            key={p.id}
            page={p}
            index={i}
            zoom={zoom}
            lang={lang}
            visible={vis.has(p.id)}
            selection={null}
            editingId={null}
            play={null}
            textSelect={!!p.background}
            allowCheckToggle={false}
            onToggleCheck={noop}
            registerEl={register}
          />
        ))}
      </div>
    </div>
  );
}

function useIsNarrow(px = 760) {
  const [n, setN] = useState(() => window.innerWidth < px);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${px - 1}px)`);
    const h = () => setN(mq.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, [px]);
  return n;
}

function isTypingTarget(el: EventTarget | null) {
  const h = el as HTMLElement | null;
  if (!h) return false;
  return h.isContentEditable || h.tagName === 'INPUT' || h.tagName === 'TEXTAREA' || h.tagName === 'SELECT';
}

const TOOL_KEYS: Record<string, Tool> = { p: 'fountain', b: 'brush', h: 'highlighter', e: 'eraser', l: 'lasso', s: 'shape', t: 'text', n: 'sticky' };

export function EditorView() {
  const t = useT();
  const settings = useApp((s) => s.settings);
  const notebooks = useApp((s) => s.notebooks);
  const ed = useEditor();
  const narrow = useIsNarrow();
  const tabs = settings.tabs.filter((x) => notebooks.some((n) => n.id === x.notebookId && !n.trashedAt));
  const active = tabs[Math.min(settings.activeTab, tabs.length - 1)] ?? null;
  const nb = active ? getNotebook(active.notebookId) : null;
  // a private notebook restored in a tab stays closed until unlocked
  const gated = useLockedNow(nb);
  const session = nb && !gated ? getSession(nb.id) : null;
  useSessionVersion(session);
  const openPage = useOpenPage(session);
  const kimOn = useKim((s) => !!s.configured);
  const syncOn = useSync((s) => !!s.configured);
  const viewerOnly = nb?.shared?.role === 'viewer';
  // a notebook shared as view-only opens read-only, whatever the read-mode toggle says
  const forcedRead = useRef(false);
  useEffect(() => {
    if (viewerOnly && !ed.readMode) {
      forcedRead.current = true;
      setEditor({ readMode: true, selection: null, editing: null });
    } else if (!viewerOnly && forcedRead.current) {
      forcedRead.current = false;
      setEditor({ readMode: false });
    }
  }, [viewerOnly, ed.readMode]);
  const flip = settings.pageMode === 'flip';
  const order = session?.order() ?? [];
  const curId = ed.currentPageId && order.includes(ed.currentPageId) ? ed.currentPageId : (active?.pageId && order.includes(active.pageId) ? active.pageId : order[0]) ?? null;
  const curIdx = curId ? order.indexOf(curId) : -1;
  const splitRef = useRef<HTMLDivElement>(null);

  // reset per-document editor state when switching tabs
  useEffect(() => {
    setEditor({ selection: null, editing: null, currentPageId: active?.pageId ?? null, play: null, fit: true });
    if (useEditor.getState().side?.notebookId === active?.notebookId) setEditor({ side: null });
  }, [active?.notebookId]); // eslint-disable-line react-hooks/exhaustive-deps

  // flush when leaving the editor
  useEffect(() => () => void session?.flush(), [session]);

  const goto = useCallback(
    (delta: number) => {
      if (!session || curIdx < 0) return;
      const next = order[Math.max(0, Math.min(order.length - 1, curIdx + delta))];
      if (next && next !== curId) {
        void session.flush();
        setEditor({ currentPageId: next, selection: null, editing: null });
        if (!flip) openPage(next);
      }
    },
    [session, curIdx, order, curId, flip, openPage],
  );

  /* ───────── keyboard ───────── */
  useEffect(() => {
    if (!session) return;
    const h = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || useApp.getState().dialogs.length || useApp.getState().studio || useApp.getState().searchOpen) return;
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (session.notebook?.kind === 'doc') {
        if (mod && (k === 'z' || k === 'y')) {
          e.preventDefault();
          if (k === 'y' || e.shiftKey) session.redo();
          else session.undo();
        }
        return;
      }
      if (mod && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) session.redo();
        else session.undo();
        setEditor({ selection: null });
      } else if (mod && k === 'y') {
        e.preventDefault();
        session.redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && useEditor.getState().selection) {
        e.preventDefault();
        deleteSelection(session);
      } else if (mod && k === 'c' && useEditor.getState().selection) {
        copySelection(session);
      } else if (mod && k === 'x' && useEditor.getState().selection) {
        copySelection(session);
        deleteSelection(session);
      } else if (mod && k === 'd' && useEditor.getState().selection) {
        e.preventDefault();
        const s = selectedObjects(session);
        if (s) pasteObjects(session, s.page.id, s.objs);
      } else if (mod && k === 'a' && curId) {
        e.preventDefault();
        const p = session.pages.get(curId);
        if (p) setEditor({ selection: { pageId: curId, ids: p.objects.map((o) => o.id) }, tool: 'lasso' });
      } else if (mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        setEditor({ zoom: Math.min(4, useEditor.getState().zoom * 1.2), fit: false });
      } else if (mod && e.key === '-') {
        e.preventDefault();
        setEditor({ zoom: Math.max(0.25, useEditor.getState().zoom / 1.2), fit: false });
      } else if (mod && e.key === '0') {
        e.preventDefault();
        setEditor({ fit: false });
        requestAnimationFrame(() => setEditor({ fit: true }));
      } else if (e.key === 'Enter' && !mod && !e.altKey && !useEditor.getState().readMode && !useEditor.getState().selection && !useEditor.getState().editing) {
        // Enter: start typing below the last thing on the page
        e.preventDefault();
        window.dispatchEvent(new Event('kim:append-text'));
      } else if (e.key === 'Escape') {
        const st = useEditor.getState();
        if (st.selection) setEditor({ selection: null });
        else if (st.focus) setEditor({ focus: false });
        else if (st.readMode) setEditor({ readMode: false });
      } else if (!mod && !e.altKey && TOOL_KEYS[k] && !useEditor.getState().readMode) {
        setEditor({ tool: TOOL_KEYS[k], selection: null });
      } else if (!mod && (e.key === 'PageDown' || (flip && e.key === 'ArrowRight'))) {
        e.preventDefault();
        goto(1);
      } else if (!mod && (e.key === 'PageUp' || (flip && e.key === 'ArrowLeft'))) {
        e.preventDefault();
        goto(-1);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [session, curId, flip, goto]);

  /* ───────── paste: images from the system clipboard, else in-app objects ───────── */
  useEffect(() => {
    if (!session) return;
    const h = (e: ClipboardEvent) => {
      if (isTypingTarget(e.target) || !curId || useEditor.getState().readMode || session.notebook?.kind === 'doc') return;
      const files = [...(e.clipboardData?.items ?? [])].filter((i) => i.kind === 'file' && i.type.startsWith('image/'));
      if (files.length) {
        e.preventDefault();
        const f = files[0].getAsFile();
        if (f) void insertImage(session, curId, f);
        return;
      }
      if (clip?.length) {
        e.preventDefault();
        pasteObjects(session, curId, clip);
      }
    };
    window.addEventListener('paste', h);
    return () => window.removeEventListener('paste', h);
  }, [session, curId]);

  if (active && nb && gated) {
    return (
      <div className="editor-empty lock-gate" data-testid="lock-gate">
        <IcLock size={44} />
        <h2>{t('lockPrivate')}</h2>
        <p>{t('lockGateDesc')}</p>
        <div className="actions">
          <button className="btn btn-primary" onClick={() => void ensureUnlocked(nb)}>
            {t('unlock')}
          </button>
          <button className="btn" onClick={() => closeTab(tabs.indexOf(active))}>
            {t('closeTab')}
          </button>
          <button className="btn btn-ghost" onClick={() => navigate({ name: 'library', folderId: null })}>
            {t('library')}
          </button>
        </div>
      </div>
    );
  }
  if (!active || !nb || !session) {
    return (
      <div className="editor-empty">
        <IcBook size={48} />
        <p>{t('emptyRecent')}</p>
        <button className="btn btn-primary" onClick={() => navigate({ name: 'library', folderId: null })}>
          {t('library')}
        </button>
      </div>
    );
  }

  const readOnly = ed.readMode || viewerOnly;
  const isDoc = nb.kind === 'doc';
  const side = ed.side;
  const mobileSide = narrow && side;

  const moreItems: MenuItem[] = [
    { label: t('readMode'), icon: <IcEye size={18} />, checked: ed.readMode, onClick: () => setEditor({ readMode: !ed.readMode, selection: null, editing: null }) },
    { label: t('focusMode'), icon: <IcFocus size={18} />, checked: ed.focus, onClick: () => setEditor({ focus: !ed.focus }) },
    { label: t('scrollMode'), checked: !flip, onClick: () => updateSettings({ pageMode: 'scroll' }) },
    { label: t('flipMode'), checked: flip, onClick: () => updateSettings({ pageMode: 'flip' }) },
    { label: t('fitWidth'), onClick: () => (setEditor({ fit: false }), requestAnimationFrame(() => setEditor({ fit: true }))) },
    { sep: true },
    { label: ed.thumbs ? t('hideThumbs') : t('showThumbs'), icon: <IcThumbs size={18} />, onClick: () => setEditor({ thumbs: !ed.thumbs }) },
    { label: t('outline'), icon: <IcBookmark size={18} />, checked: ed.panel === 'outline', onClick: () => setEditor({ panel: ed.panel === 'outline' ? null : 'outline' }) },
    { label: t('recordings'), icon: <IcMic size={18} />, checked: ed.panel === 'audio', onClick: () => setEditor({ panel: ed.panel === 'audio' ? null : 'audio' }) },
    { label: t('pageTrash'), icon: <IcTrash size={18} />, checked: ed.panel === 'trash', onClick: () => setEditor({ panel: ed.panel === 'trash' ? null : 'trash' }) },
    ...(kimOn ? [{ label: 'Kim AI', icon: <IcSpark size={18} />, checked: ed.panel === 'kim', onClick: () => setEditor({ panel: ed.panel === 'kim' ? null : 'kim' }) } as MenuItem] : []),
    ...(syncOn
      ? [
          { label: t('versionHistory'), icon: <IcHistory size={18} />, checked: ed.panel === 'history', onClick: () => setEditor({ panel: ed.panel === 'history' ? null : 'history' }) } as MenuItem,
          { label: t('shareBtn'), icon: <IcUsers size={18} />, onClick: () => openShare(nb.id) } as MenuItem,
        ]
      : []),
    { sep: true },
    side
      ? { label: t('closeSide'), icon: <IcSplit size={18} />, onClick: () => setEditor({ side: null }) }
      : {
          label: t('splitView'),
          icon: <IcSplit size={18} />,
          onClick: async () => {
            const id = await pickNotebook(t('splitView'), nb.id);
            if (id) setEditor({ side: { notebookId: id, split: 0.5, mobileTab: 'side' } });
          },
        },
    ...(session.orderedPages().some((p) => p.background)
      ? [{ label: t('selectText'), icon: <IcText size={18} />, checked: ed.tool === 'selectText', onClick: () => setEditor({ tool: ed.tool === 'selectText' ? 'lasso' : 'selectText' }) } as MenuItem]
      : []),
    { label: t('penOnly'), checked: settings.penOnly, onClick: () => updateSettings({ penOnly: !settings.penOnly }) },
    { sep: true },
    { label: t('editNotebook'), icon: <IcEdit size={18} />, onClick: () => useApp.setState({ studio: { mode: 'edit', notebookId: nb.id } }) },
  ];

  const docMoreItems: MenuItem[] = [
    { label: t('readMode'), icon: <IcEye size={18} />, checked: ed.readMode, onClick: () => setEditor({ readMode: !ed.readMode }) },
    { label: t('focusMode'), icon: <IcFocus size={18} />, checked: ed.focus, onClick: () => setEditor({ focus: !ed.focus }) },
    { label: t('docToc'), icon: <IcBookmark size={18} />, checked: ed.panel === null || ed.panel === 'outline', onClick: () => setEditor({ panel: ed.panel === null || ed.panel === 'outline' ? 'trash' : 'outline' }) },
    ...(kimOn ? [{ label: 'Kim AI', icon: <IcSpark size={18} />, checked: ed.panel === 'kim', onClick: () => setEditor({ panel: ed.panel === 'kim' ? null : 'kim' }) } as MenuItem] : []),
    ...(syncOn
      ? [
          { label: t('versionHistory'), icon: <IcHistory size={18} />, checked: ed.panel === 'history', onClick: () => setEditor({ panel: ed.panel === 'history' ? null : 'history' }) } as MenuItem,
          { label: t('shareBtn'), icon: <IcUsers size={18} />, onClick: () => openShare(nb.id) } as MenuItem,
        ]
      : []),
    { sep: true },
    side
      ? { label: t('closeSide'), icon: <IcSplit size={18} />, onClick: () => setEditor({ side: null }) }
      : {
          label: t('splitView'),
          icon: <IcSplit size={18} />,
          onClick: async () => {
            const id = await pickNotebook(t('splitView'), nb.id);
            if (id) setEditor({ side: { notebookId: id, split: 0.5, mobileTab: 'side' } });
          },
        },
    { sep: true },
    { label: t('editNotebook'), icon: <IcEdit size={18} />, onClick: () => useApp.setState({ studio: { mode: 'edit', notebookId: nb.id } }) },
  ];
  const docBlocks = () => session.orderedPages()[0]?.doc ?? [];

  const main = isDoc ? (
    <div className="editor-main doc-main">
      {/* 'trash' doubles as "outline hidden" for documents, which have no page trash */}
      <DocEditor session={session} readOnly={readOnly} showOutline={ed.panel !== 'trash' && ed.panel !== 'kim' && !ed.focus} />
      {ed.focus && (
        <button className="btn btn-ghost exit-focus" onClick={() => setEditor({ focus: false })}>
          {t('exitFocus')}
        </button>
      )}
    </div>
  ) : (
    <div className="editor-main">
      <EditorCanvas session={session} readOnly={readOnly} onlyPageId={flip ? curId : undefined} />
      <SelectionBar session={session} />
      {ed.tool === 'selectText' && !readOnly && <PdfSelectionBar session={session} />}
      {flip && (
        <>
          <button className="flip-btn prev" onClick={() => goto(-1)} disabled={curIdx <= 0} aria-label={t('flipPrev')}>
            <IcChevLeft size={24} />
          </button>
          <button className="flip-btn next" onClick={() => goto(1)} disabled={curIdx >= order.length - 1} aria-label={t('flipNext')}>
            <IcChevRight size={24} />
          </button>
        </>
      )}
      <div className="zoom-pill" role="group" aria-label={t('zoom')}>
        <button className="icon-btn sm" onClick={() => setEditor({ zoom: Math.max(0.25, ed.zoom / 1.2), fit: false })} aria-label={t('zoomOut')}>
          <IcZoomOut size={18} />
        </button>
        <button className="zoom-val" onClick={() => (setEditor({ fit: false }), requestAnimationFrame(() => setEditor({ fit: true })))} title={t('fitWidth')}>
          {Math.round(ed.zoom * 100)}%
        </button>
        <button className="icon-btn sm" onClick={() => setEditor({ zoom: Math.min(4, ed.zoom * 1.2), fit: false })} aria-label={t('zoomIn')}>
          <IcZoomIn size={18} />
        </button>
        <span className="page-ind" aria-live="polite">{t('pageOf', { a: curIdx + 1, b: order.length })}</span>
      </div>
      {ed.focus && (
        <button className="btn btn-ghost exit-focus" onClick={() => setEditor({ focus: false })}>
          {t('exitFocus')}
        </button>
      )}
    </div>
  );

  return (
    <div className={`editor ${ed.focus ? 'focus' : ''} ${readOnly ? 'read' : ''}`} data-testid="editor">
      {!ed.focus && (
        <header className="editor-top">
          <button className="icon-btn back-btn" onClick={() => navigate({ name: 'library', folderId: nb.folderId })} aria-label={t('back')}>
            <IcChevLeft size={22} />
          </button>
          <div className="dtabs" role="tablist" aria-label={t('openNotebook')}>
            {tabs.map((tb) => {
              const n = getNotebook(tb.notebookId)!;
              const isActive = tb.notebookId === active.notebookId;
              const realIdx = settings.tabs.findIndex((x) => x.notebookId === tb.notebookId);
              return (
                <div key={tb.notebookId} className={`dtab ${isActive ? 'active' : ''}`} role="presentation">
                  <button
                    role="tab"
                    aria-selected={isActive}
                    className="tab-btn"
                    onClick={() => {
                      void session.flush();
                      updateSettings({ activeTab: realIdx });
                    }}
                    onAuxClick={(e) => e.button === 1 && closeTab(realIdx)}
                  >
                    {n.kind === 'pdf' ? <IcPdf size={16} /> : n.kind === 'doc' ? <IcText size={16} /> : <IcDoc size={16} />}
                    <span className="tab-title">{n.title || t('untitled')}</span>
                  </button>
                  <button className="tab-close" onClick={() => (void getSession(tb.notebookId).flush(), closeTab(realIdx))} aria-label={`${t('closeTab')}: ${n.title}`}>
                    <IcClose size={14} />
                  </button>
                </div>
              );
            })}
            <button
              className="icon-btn sm tab-add"
              aria-label={t('newTab')}
              title={t('newTab')}
              onClick={async () => {
                const id = await pickNotebook(t('openNotebook'));
                if (id) openNotebook(id);
              }}
            >
              <IcPlus size={18} />
            </button>
          </div>
          <div className="editor-top-right">
            <RecorderBar notebookId={nb.id} />
            <SaveStatus session={session} />
            <button
              className="icon-btn"
              aria-label={t('share')}
              title={t('export')}
              onClick={(e) =>
                showMenu(e.currentTarget, isDoc ? [
                  { label: t('exportPdfPrint'), icon: <IcPdf size={18} />, onClick: () => void session.flush().then(() => printDoc(session.notebook, docBlocks())) },
                  { label: t('exportMarkdown'), icon: <IcDownload size={18} />, onClick: () => void exportDocMarkdown(session.notebook, docBlocks()) },
                  { label: t('exportHtml'), icon: <IcDownload size={18} />, onClick: () => void exportDocHtml(session.notebook, docBlocks()) },
                ] : [
                  { label: t('exportPdf'), icon: <IcPdf size={18} />, onClick: () => void session.flush().then(() => exportNotebookPdf(session.notebook, session.orderedPages())) },
                  {
                    label: t('exportPagePng'),
                    icon: <IcDownload size={18} />,
                    disabled: !curId,
                    onClick: () => curId && void exportPagePng(session.pages.get(curId)!, `${nb.title} - ${curIdx + 1}`),
                  },
                ])
              }
            >
              <IcShare size={20} />
            </button>
            <button className="icon-btn" aria-label={t('more')} onClick={(e) => showMenu(e.currentTarget, isDoc ? docMoreItems : moreItems)}>
              <IcMore size={20} />
            </button>
          </div>
        </header>
      )}
      {!readOnly && !ed.focus && !isDoc && <Toolbar session={session} pageId={curId} />}
      {mobileSide && (
        <div className="seg mobile-split-tabs" role="tablist">
          <button role="tab" aria-selected={side.mobileTab === 'main'} onClick={() => setEditor({ side: { ...side, mobileTab: 'main' } })}>
            {t('notebookTab')}
          </button>
          <button role="tab" aria-selected={side.mobileTab === 'side'} onClick={() => setEditor({ side: { ...side, mobileTab: 'side' } })}>
            {getNotebook(side.notebookId)?.kind === 'pdf' ? t('pdfTab') : getNotebook(side.notebookId)?.title}
          </button>
          <button className="icon-btn sm" onClick={() => setEditor({ side: null })} aria-label={t('closeSide')}>
            <IcClose size={16} />
          </button>
        </div>
      )}
      <div className="editor-body" ref={splitRef}>
        {ed.thumbs && !ed.focus && !narrow && !isDoc && <Thumbnails session={session} currentPageId={curId} onOpen={(id) => (flip ? setEditor({ currentPageId: id }) : openPage(id))} />}
        {(!mobileSide || side.mobileTab === 'main') && (
          <div className="editor-split-main" style={side && !narrow ? { flex: `${side.split} 1 0` } : undefined}>
            {main}
          </div>
        )}
        {side && !narrow && (
          <div
            className="splitter"
            role="separator"
            aria-orientation="vertical"
            aria-valuenow={Math.round(side.split * 100)}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') setEditor({ side: { ...side, split: Math.max(0.2, side.split - 0.05) } });
              if (e.key === 'ArrowRight') setEditor({ side: { ...side, split: Math.min(0.8, side.split + 0.05) } });
            }}
            onPointerDown={(e) => {
              const el = e.currentTarget;
              el.setPointerCapture(e.pointerId);
              const body = splitRef.current!.querySelector('.editor-split-main')!.parentElement!.getBoundingClientRect();
              const thumbsW = (splitRef.current!.querySelector('.thumbs') as HTMLElement | null)?.offsetWidth ?? 0;
              const move = (ev: PointerEvent) => {
                const x = ev.clientX - body.left - thumbsW;
                const s = Math.max(0.2, Math.min(0.8, x / (body.width - thumbsW)));
                setEditor({ side: { ...useEditor.getState().side!, split: s } });
              };
              const up = () => {
                el.removeEventListener('pointermove', move);
                el.removeEventListener('pointerup', up);
                el.removeEventListener('pointercancel', up);
              };
              el.addEventListener('pointermove', move);
              el.addEventListener('pointerup', up);
              el.addEventListener('pointercancel', up);
            }}
          />
        )}
        {side && (!narrow || side.mobileTab === 'side') && (
          <div className="editor-split-side" style={!narrow ? { flex: `${1 - side.split} 1 0` } : undefined}>
            {!isLockedNow(getNotebook(side.notebookId)) && <SideViewer notebookId={side.notebookId} />}
          </div>
        )}
        {ed.panel === 'outline' && !isDoc && <OutlinePanel session={session} onOpen={(id) => (flip ? setEditor({ currentPageId: id }) : openPage(id))} />}
        {ed.panel === 'trash' && !isDoc && <TrashPanel session={session} />}
        {ed.panel === 'audio' && !isDoc && <AudioPanel session={session} />}
        {ed.panel === 'history' && syncOn && <HistoryPanel session={session} pageId={isDoc ? (order[0] ?? null) : curId} readOnly={readOnly} />}
        {ed.panel === 'kim' && kimOn && <KimPanel session={session} pageId={curId} onOpenPage={(id) => (flip ? setEditor({ currentPageId: id }) : openPage(id))} />}
      </div>
      {narrow && !ed.focus && !isDoc && (
        <MobilePageBar session={session} curIdx={curIdx} total={order.length} onPrev={() => goto(-1)} onNext={() => goto(1)} />
      )}
    </div>
  );
}

/** On phones the thumbnail strip becomes a compact page bar. */
function MobilePageBar({ session, curIdx, total, onPrev, onNext }: { session: DocSession; curIdx: number; total: number; onPrev: () => void; onNext: () => void }) {
  const t = useT();
  const openPage = useOpenPage(session);
  return (
    <div className="mobile-pagebar">
      <button className="icon-btn" onClick={onPrev} disabled={curIdx <= 0} aria-label={t('flipPrev')}>
        <IcChevLeft size={20} />
      </button>
      <button
        className="btn btn-ghost"
        onClick={(e) =>
          showMenu(
            e.currentTarget,
            session.orderedPages().map((p: Page, i) => ({ label: `${i + 1}. ${p.title || tr('page') + ' ' + (i + 1)}`, checked: i === curIdx, onClick: () => openPage(p.id) })),
          )
        }
      >
        {t('pageOf', { a: curIdx + 1, b: total })}
      </button>
      <button className="icon-btn" onClick={onNext} disabled={curIdx >= total - 1} aria-label={t('flipNext')}>
        <IcChevRight size={20} />
      </button>
      <button className="icon-btn" onClick={() => openPage(session.addPage(session.order()[curIdx]).id)} aria-label={t('addPage')}>
        <IcPlus size={20} />
      </button>
    </div>
  );
}
