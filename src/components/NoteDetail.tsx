// The reading/editing pane of Ghi chú. Documents use the document editor (quiet toolbar);
// Markdown uses the source/preview editor. Both save by note id through the same session the
// full editor uses, so nothing diverges between screens or tabs.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSession, useSessionVersion, type DocSession } from '../editor/session';
import { DocEditor } from '../editor/DocEditor';
const MarkdownEditor = lazy(() => import('./MarkdownEditor').then((m) => ({ default: m.MarkdownEditor })));
import { ensureUnlocked, useLockedNow } from '../lib/lock';
import { navigate, openNotebook, updateNotebook, useApp, useT, toast, t as tr, createNotebook, newPage } from '../lib/store';
import { notebookPending, syncNow, useSync } from '../lib/sync';
import { canShareFiles } from '../lib/markdown';
import { docBodyMarkdown, docToMarkdown, markdownToBlocks } from '../lib/doc';
import { showMenu } from '../lib/ui';
import { exportMd } from '../lib/mdFile';
import { noteMenu, noteTime } from './noteMenu';
import type { DocBlock, Notebook } from '../lib/types';
import { IcAlert, IcBack, IcCloudCheck, IcDevice, IcDownload, IcLock, IcMore, IcPin, IcShare, IcSyncing, IcExternal, IcCloudOff, IcDoc, IcMarkdown } from './Icons';

/* ───────── Văn bản ⇄ Markdown for document notes ───────── */
const VIEW_KEY = 'kimnotes.noteMdView';
function mdViewIds(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(VIEW_KEY) || '[]') as string[]);
  } catch {
    return new Set();
  }
}
function setMdView(id: string, on: boolean) {
  const ids = mdViewIds();
  if (on) ids.add(id);
  else ids.delete(id);
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify([...ids].slice(-500)));
  } catch {
    /* ignore */
  }
}

/**
 * A document note shown as Markdown. The text is made from the blocks when the view opens and
 * then belongs to the text field; edits go back into the blocks a moment later, so the
 * document view shows them too.
 */
function DocAsMarkdown({ session, pageId, doc, readOnly, head, actions, onWantsRoom, label, jumpQuery }: {
  session: DocSession;
  pageId: string;
  doc: DocBlock[];
  readOnly: boolean;
  head: React.ReactNode;
  actions: React.ReactNode;
  onWantsRoom: (b: boolean) => void;
  label: string;
  jumpQuery?: string | null;
}) {
  const [text, setText] = useState(() => docBodyMarkdown(doc));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<string | null>(null);
  const write = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const md = latest.current;
    latest.current = null;
    if (md === null) return;
    const cur = session.pages.get(pageId)?.doc ?? [];
    session.setDoc(pageId, markdownToBlocks(md, cur), cur);
  }, [session, pageId]);
  // leaving the view (or the note) writes what was typed at once
  useEffect(() => write, [write]);
  return (
    <Suspense fallback={<div className="view-loading" aria-busy="true" />}>
      <MarkdownEditor
        text={text}
        readOnly={readOnly}
        onChange={(md) => {
          setText(md);
          latest.current = md;
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(write, 400);
        }}
        jumpQuery={jumpQuery}
        barStart={<div className="note-head-in">{head}</div>}
        barEnd={<div className="note-actions">{actions}</div>}
        onWantsRoom={onWantsRoom}
        label={label}
      />
    </Suspense>
  );
}

type SyncView = { kind: 'saving' | 'unsaved' | 'local' | 'syncing' | 'synced' | 'pending'; label: string };

/** The note's real state: written on this device, being sent, confirmed by the server, or not. */
function useNoteSync(n: Notebook, session: DocSession): SyncView {
  const t = useT();
  const v = useSessionVersion(session);
  const sync = useSync();
  const online = useApp((s) => s.online);
  const appSave = useApp((s) => s.save);
  const [pending, setPending] = useState<boolean | null>(null);
  useEffect(() => {
    if (!sync.user) return;
    let live = true;
    const timer = setTimeout(() => void notebookPending(n.id).then((p) => live && setPending(p)), 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [n.id, n.updatedAt, v, sync.user, sync.status, sync.lastSync, appSave]);
  if (session.error) return { kind: 'unsaved', label: t('noteUnsaved') };
  if (session.hasUnsaved()) return { kind: 'saving', label: t('saving') };
  if (!sync.configured || !sync.user) return { kind: 'local', label: t('noteSavedLocal') };
  if (pending === false) return { kind: 'synced', label: t('noteSynced') };
  if (pending === null) return { kind: 'local', label: t('noteSavedLocal') };
  if (!online || sync.status === 'error' || sync.unreachable) return { kind: 'pending', label: t('noteNotSynced') };
  return { kind: 'syncing', label: t('noteSyncing') };
}

function SyncLine({ n, session }: { n: Notebook; session: DocSession }) {
  const t = useT();
  const s = useNoteSync(n, session);
  const lang = useApp((x) => x.settings.lang);
  const icon =
    s.kind === 'synced' ? <IcCloudCheck size={15} /> : s.kind === 'syncing' || s.kind === 'saving' ? <IcSyncing size={15} className="spin-slow" /> : s.kind === 'local' ? <IcDevice size={15} /> : s.kind === 'pending' ? <IcCloudOff size={15} /> : <IcAlert size={15} />;
  return (
    <span className={`note-sync ${s.kind}`} role="status" aria-live="polite" data-testid="note-sync" data-state={s.kind}>
      <span className="when">{t('noteEdited', { d: noteTime(lang, n.updatedAt) })}</span>
      <span className="dot" aria-hidden="true">·</span>
      {icon}
      <span>{s.label}</span>
      {(s.kind === 'unsaved' || s.kind === 'pending') && (
        <>
          <span aria-hidden="true">·</span>
          <button className="link-btn" onClick={() => (s.kind === 'unsaved' ? void session.retry() : void syncNow())}>
            {t('retry')}
          </button>
        </>
      )}
    </span>
  );
}

/** A second version made by a conflict (two devices or two tabs edited at once). */
function ConflictBar({ n, session }: { n: Notebook; session: DocSession }) {
  const t = useT();
  const extra = session.order().slice(1);
  if (!extra.length) return null;
  const split = async () => {
    for (const pid of extra) {
      const p = session.pages.get(pid);
      if (!p) continue;
      const copy = await createNotebook({
        title: p.title || tr('conflictTitle', { title: n.title }),
        folderId: n.folderId,
        kind: n.kind,
        paper: n.paper,
        cover: n.cover,
        pages: [{ ...newPage('', n.paper), doc: p.doc, md: p.md }],
        autoTitle: n.autoTitle,
      });
      session.deletePage(pid);
      toast(t('noteConflictSplit', { title: copy.title }), 'success', { label: t('open'), run: () => navigate({ name: 'notes', id: copy.id }) });
    }
  };
  return (
    <div className="note-conflict" role="alert">
      <IcAlert size={17} />
      <span>{t('noteConflict', { n: extra.length })}</span>
      <span className="spacer" />
      <button className="btn btn-sm" onClick={() => void split()}>{t('noteConflictSplitBtn')}</button>
      {n.kind === 'doc' && (
        <button className="btn btn-sm btn-ghost" onClick={() => openNotebook(n.id)}>{t('noteOpenFull')}</button>
      )}
    </div>
  );
}

export function NoteDetail({ id, onWantsRoom }: { id: string; onWantsRoom: (b: boolean) => void }) {
  const t = useT();
  const n = useApp((s) => s.notebooks.find((x) => x.id === id));
  const jump = useApp((s) => s.jump);
  const locked = useLockedNow(n);
  const session = useMemo(() => (n && !locked ? getSession(id) : null), [id, !!n, locked]); // eslint-disable-line react-hooks/exhaustive-deps
  useSessionVersion(session);
  const [editing, setEditing] = useState(false);
  const [mdView, setMdViewState] = useState(() => mdViewIds().has(id));
  useEffect(() => setMdViewState(mdViewIds().has(id)), [id]);
  const pane = useRef<HTMLDivElement>(null);

  // trashed or gone (another device): back to the list
  useEffect(() => {
    if (!n || n.trashedAt) navigate({ name: 'notes', id: null });
  }, [n]);
  // leaving the note writes it at once
  useEffect(() => () => void session?.flush(), [session]);

  const exitMobile = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    void session?.flush();
    navigate({ name: 'notes', id: null });
  }, [session]);

  if (!n) return null;
  if (locked)
    return (
      <div className="notes-placeholder">
        <span className="notes-empty-art" aria-hidden="true"><IcLock size={28} /></span>
        <strong>{t('notePrivate')}</strong>
        <button className="btn btn-primary" onClick={() => void ensureUnlocked(n)}>{t('lockUnlock')}</button>
      </div>
    );
  if (!session || !session.loaded) return <div className="view-loading" aria-busy="true" />;

  const viewer = n.shared?.role === 'viewer';
  const pageId = session.order()[0];
  const page = pageId ? session.pages.get(pageId) : undefined;
  const isMd = n.kind === 'md';
  const share = canShareFiles();

  const exportNote = (sh = false) => {
    if (!page) return;
    if (isMd && page.md) return void exportMd(n.title, page.md, sh);
    // documents: the existing "Văn bản" Markdown export
    const md = docToMarkdown(n.title, page.doc ?? [], (a) => `${a}.png`);
    return void exportMd(n.title, { text: md }, sh);
  };

  const menu = () => [
    ...(n.kind === 'doc' ? [{ label: t('noteOpenFull'), icon: <IcExternal size={18} />, onClick: () => openNotebook(n.id) }] : []),
    { label: t('mdExport'), icon: <IcDownload size={18} />, onClick: () => exportNote() },
    ...(share ? [{ label: t('mdShareFile'), icon: <IcShare size={18} />, onClick: () => exportNote(true) }] : []),
    { sep: true as const },
    ...noteMenu(n, { afterTrash: () => navigate({ name: 'notes', id: null }) }),
  ];

  const head = (
    <>
      <button className="icon-btn note-back" onClick={exitMobile} aria-label={t('back')}>
        <IcBack size={22} />
      </button>
      <SyncLine n={n} session={session} />
    </>
  );
  const asMd = !isMd && mdView;
  const pickView = (md: boolean) => {
    if (md === mdView) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    setMdView(n.id, md);
    setMdViewState(md);
  };
  const actions = (
    <>
      {!isMd && (
        <div className="seg note-view" role="radiogroup" aria-label={t('noteViewAs')}>
          <button role="radio" aria-checked={!mdView} className={!mdView ? 'on' : ''} onClick={() => pickView(false)} title={t('noteViewDoc')} data-testid="note-view-doc">
            <IcDoc size={16} /> <span className="lbl">{t('noteViewDoc')}</span>
          </button>
          <button role="radio" aria-checked={mdView} className={mdView ? 'on' : ''} onClick={() => pickView(true)} title={t('noteViewMdHint')} data-testid="note-view-md">
            <IcMarkdown size={16} /> <span className="lbl">Markdown</span>
          </button>
        </div>
      )}
      <button className={`icon-btn sm ${n.pinned ? 'on' : ''}`} aria-pressed={n.pinned} onClick={() => void updateNotebook(n.id, { pinned: !n.pinned }, false)} aria-label={n.pinned ? t('unpin') : t('pin')} title={n.pinned ? t('unpin') : t('pin')}>
        <IcPin size={18} />
      </button>
      <button className="icon-btn sm" aria-haspopup="menu" aria-label={t('more')} onClick={(e) => showMenu(e.currentTarget, menu())} data-testid="note-menu">
        <IcMore size={19} />
      </button>
      {editing && (
        <button className="btn btn-sm btn-primary note-done" onClick={exitMobile}>
          {t('done')}
        </button>
      )}
    </>
  );

  return (
    <div
      className={`note-detail ${isMd || asMd ? 'is-md' : 'is-doc'}`}
      ref={pane}
      onFocus={(e) => setEditing((e.target as HTMLElement).isContentEditable || (e.target as HTMLElement).tagName === 'TEXTAREA')}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && (setEditing(false), void session.flush())}
      data-testid="note-detail"
    >
      <ConflictBar n={n} session={session} />
      {asMd && page ? (
        <DocAsMarkdown
          key={n.id}
          session={session}
          pageId={page.id}
          doc={page.doc ?? []}
          readOnly={viewer}
          head={head}
          actions={actions}
          onWantsRoom={onWantsRoom}
          label={n.title}
          jumpQuery={jump?.notebookId === n.id ? jump.query : null}
        />
      ) : isMd && page?.md ? (
        <Suspense fallback={<div className="view-loading" aria-busy="true" />}>
        <MarkdownEditor
          key={n.id}
          text={page.md.text}
          readOnly={viewer}
          onChange={(text) => session.setMd(page.id, text)}
          jumpQuery={jump?.notebookId === n.id ? jump.query : null}
          barStart={<div className="note-head-in">{head}</div>}
          barEnd={<div className="note-actions">{actions}</div>}
          onWantsRoom={onWantsRoom}
          label={n.title}
        />
        </Suspense>
      ) : (
        <>
          <div className="note-head">
            <div className="note-head-in">{head}</div>
            <span className="spacer" />
            <div className="note-actions">{actions}</div>
          </div>
          <div className="note-doc">
            <DocEditor session={session} readOnly={viewer} showOutline={false} variant="note" />
          </div>
        </>
      )}
    </div>
  );
}
