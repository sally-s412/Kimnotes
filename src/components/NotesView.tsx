// Ghi chú: a list + reading pane over the same library. Documents and imported Markdown keep
// their notebook id, so a note opened from here, the library or search is the same record.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { allPageTexts } from '../lib/db';
import { fold } from '../lib/text';
import { isLockedNow, useLock, ensureUnlocked } from '../lib/lock';
import { isNote, noteSnippet } from '../lib/notes';
import { useNotesUi, type NotesFilter } from '../lib/notesUi';
import { openCompose } from '../lib/compose';
import { openMarkdownFile, openMarkdownPicker } from '../lib/mdFile';
import { isMarkdownName } from '../lib/markdown';
import { isNotebookVisible, navigate, trashNotebook, useApp, useT } from '../lib/store';
import { showMenu } from '../lib/ui';
import type { Notebook } from '../lib/types';
import { NoteDetail } from './NoteDetail';
import { DAY, noteMenu, noteTime, startOfDay } from './noteMenu';
import { IcClose, IcCompose, IcFileOpen, IcLock, IcMarkdown, IcMenu, IcMore, IcNotes, IcPin, IcSearch, IcUsers, IcChevDown } from './Icons';

interface Row {
  n: Notebook;
  snippet: string;
  hidden: boolean;
}

const NoteRow = memo(function NoteRow({ row, selected, flash, folderName, lang, onOpen }: { row: Row; selected: boolean; flash: boolean; folderName: string | null; lang: string; onOpen: (id: string) => void }) {
  const t = useT();
  const { n } = row;
  return (
    <div
      className={`note-row ${selected ? 'sel' : ''} ${flash ? 'flash' : ''}`}
      onContextMenu={(e) => {
        e.preventDefault();
        showMenu(e, noteMenu(n));
      }}
      data-testid="note-row"
      data-id={n.id}
    >
      <button className="note-open" onClick={() => onOpen(n.id)} aria-current={selected ? 'true' : undefined} data-note-id={n.id}>
        <span className="note-row-title">
          {n.kind === 'md' && (
            <span className="md-badge" title="Markdown" aria-label="Markdown">
              <IcMarkdown size={15} />
            </span>
          )}
          <span className="tt">{n.title || t('noteUntitled')}</span>
        </span>
        <span className="note-row-snip">{row.hidden ? t('notePrivate') : row.snippet || t('noteNoText')}</span>
        <span className="note-row-meta">
          <time dateTime={new Date(n.updatedAt).toISOString()}>{noteTime(lang, n.updatedAt)}</time>
          {folderName && <span className="fold">· {folderName}</span>}
          {n.locked && <IcLock size={13} aria-label={t('lockPrivate')} />}
          {n.shared && <IcUsers size={13} aria-label={t('shared')} />}
          {n.pinned && <IcPin size={13} className="pin" aria-label={t('pinned')} />}
        </span>
      </button>
      <button className="icon-btn sm note-more" aria-label={`${t('more')}: ${n.title}`} onClick={(e) => showMenu(e.currentTarget, noteMenu(n))}>
        <IcMore size={18} />
      </button>
    </div>
  );
});

function useNoteTexts(notes: Notebook[]) {
  const [texts, setTexts] = useState<Map<string, string>>(new Map());
  const key = notes.map((n) => `${n.id}:${n.updatedAt}`).join('|');
  useEffect(() => {
    let live = true;
    const timer = setTimeout(async () => {
      const all = await allPageTexts();
      const byPage = new Map(all.map((x) => [x.pageId, x.text]));
      const m = new Map<string, string>();
      for (const n of notes) m.set(n.id, n.pageOrder.map((pid) => byPage.get(pid) ?? '').join('\n'));
      if (live) setTexts(m);
    }, 60);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return texts;
}

const filterKey = (f: NotesFilter) => (typeof f === 'string' ? f : `folder:${f.folder ?? ''}`);

export function NotesView() {
  const t = useT();
  const route = useApp((s) => s.route);
  const notebooks = useApp((s) => s.notebooks);
  const folders = useApp((s) => s.folders);
  const lang = useApp((s) => s.settings.lang);
  const unlocked = useLock((s) => s.unlocked);
  const { q, filter, flashId } = useNotesUi();
  const selectedId = route.name === 'notes' ? (route.id ?? null) : null;
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [dropping, setDropping] = useState(false);
  const [room, setRoom] = useState(false);

  const all = useMemo(() => notebooks.filter((n) => isNote(n) && isNotebookVisible(n)), [notebooks, folders]); // eslint-disable-line react-hooks/exhaustive-deps
  const texts = useNoteTexts(all);
  const folderName = useCallback((id: string | null) => (id ? (folders.find((f) => f.id === id)?.name ?? null) : null), [folders]);

  const rows = useMemo<Row[]>(() => {
    const query = fold(q.trim());
    return all
      .filter((n) => (filter === 'pinned' ? n.pinned : filter === 'md' ? n.kind === 'md' : typeof filter === 'object' ? n.folderId === filter.folder : true))
      .map((n) => {
        const hidden = isLockedNow(n, unlocked);
        const text = hidden ? '' : (texts.get(n.id) ?? '');
        return { n, hidden, snippet: hidden ? '' : noteSnippet(n, text), text };
      })
      .filter((r) => !query || fold(r.n.title).includes(query) || (!r.hidden && fold(r.text).includes(query)))
      .sort((a, b) => b.n.updatedAt - a.n.updatedAt)
      .map(({ n, hidden, snippet }) => ({ n, hidden, snippet }));
  }, [all, texts, q, filter, unlocked]);

  const groups = useMemo(() => {
    const today = startOfDay(Date.now());
    const g: { key: string; label: string; rows: Row[] }[] = [
      { key: 'pinned', label: t('pinned'), rows: [] },
      { key: 'today', label: t('today'), rows: [] },
      { key: 'yesterday', label: t('yesterday'), rows: [] },
      { key: 'earlier', label: t('earlier'), rows: [] },
    ];
    for (const r of rows) {
      if (r.n.pinned && filter !== 'pinned') g[0].rows.push(r);
      else if (r.n.updatedAt >= today) g[1].rows.push(r);
      else if (r.n.updatedAt >= today - DAY) g[2].rows.push(r);
      else g[3].rows.push(r);
    }
    return g.filter((x) => x.rows.length);
  }, [rows, t, filter]);
  const flat = useMemo(() => groups.flatMap((g) => g.rows), [groups]);

  // keep the scroll position across visits
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = useNotesUi.getState().scrollTop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId === null]);
  useEffect(() => {
    if (!flashId) return;
    const timer = setTimeout(() => useNotesUi.setState({ flashId: null }), 1600);
    listRef.current?.querySelector(`[data-id="${CSS.escape(flashId)}"]`)?.scrollIntoView({ block: 'nearest' });
    return () => clearTimeout(timer);
  }, [flashId]);
  useEffect(() => {
    if (selectedId) useNotesUi.setState({ lastId: selectedId });
  }, [selectedId]);

  // split view on a mid-size window: the list (and on smaller ones the sidebar) steps aside
  useEffect(() => {
    if (!room) return;
    const prev = useApp.getState().sidebarCollapsed;
    if (window.innerWidth < 1320) useApp.setState({ sidebarCollapsed: true });
    return () => useApp.setState({ sidebarCollapsed: prev });
  }, [room]);

  const open = useCallback(
    (id: string) => {
      const n = useApp.getState().notebooks.find((x) => x.id === id);
      if (n && isLockedNow(n)) {
        void ensureUnlocked(n).then((ok) => ok && navigate({ name: 'notes', id }));
        return;
      }
      navigate({ name: 'notes', id });
    },
    [],
  );

  const onListKey = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input')) return;
    const i = flat.findIndex((r) => r.n.id === selectedId);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = flat[Math.max(0, Math.min(flat.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (next) {
        open(next.n.id);
        requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-note-id="${CSS.escape(next.n.id)}"]`)?.focus());
      }
    } else if ((e.key === 'Backspace' || e.key === 'Delete') && (e.metaKey || e.ctrlKey) && i >= 0) {
      e.preventDefault();
      const after = flat[i + 1] ?? flat[i - 1];
      void trashNotebook(flat[i].n.id);
      navigate({ name: 'notes', id: after?.n.id ?? null });
    }
  };

  const hasFilter = !!q.trim() || filter !== 'all';
  const clearFilter = () => useNotesUi.setState({ q: '', filter: 'all' });
  const roots = folders.filter((f) => !f.trashedAt).sort((a, b) => a.name.localeCompare(b.name, lang));
  const curFolder = typeof filter === 'object' ? filter : null;

  const onDrop = (e: React.DragEvent) => {
    setDropping(false);
    const f = [...e.dataTransfer.files].find((x) => isMarkdownName(x.name)) ?? e.dataTransfer.files[0];
    if (!f) return;
    e.preventDefault();
    void openMarkdownFile(f);
  };

  return (
    <div className={`notes ${selectedId ? 'has-detail' : ''} ${room ? 'room' : ''}`} data-testid="notes">
      <section
        className={`notes-list-pane ${dropping ? 'dropping' : ''}`}
        aria-label={t('notes')}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault();
            setDropping(true);
          }
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDropping(false)}
        onDrop={onDrop}
      >
        <header className="notes-head">
          <button className="icon-btn mobile-only" aria-label={t('menu')} onClick={() => useApp.setState({ mobileNavOpen: true })}>
            <IcMenu />
          </button>
          <h1 className="notes-title">{t('notes')}</h1>
          <span className="notes-count" aria-label={t('noteCount', { n: rows.length })}>{rows.length}</span>
          <span className="spacer" />
          <button className="icon-btn" onClick={() => void openMarkdownPicker()} aria-label={t('mdOpen')} title={t('mdOpen')} data-testid="md-open">
            <IcFileOpen size={20} />
          </button>
          <button className="icon-btn primary-ic desktop-only" onClick={openCompose} aria-label={t('writeNote')} title={`${t('writeNote')} (⌥N)`} data-testid="notes-compose">
            <IcCompose size={21} />
          </button>
        </header>
        <div className="notes-search" role="search">
          <IcSearch size={17} />
          <input
            ref={searchRef}
            value={q}
            onChange={(e) => useNotesUi.setState({ q: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && q) {
                e.preventDefault();
                useNotesUi.setState({ q: '' });
              } else if (e.key === 'ArrowDown' && flat[0]) {
                e.preventDefault();
                open(flat[0].n.id);
                requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>('.note-open')?.focus());
              }
            }}
            placeholder={t('noteSearchPh')}
            aria-label={t('noteSearchPh')}
            enterKeyHint="search"
            data-testid="notes-search"
          />
          {q && (
            <button className="icon-btn sm" aria-label={t('clearSearch')} onClick={() => useNotesUi.setState({ q: '' })}>
              <IcClose size={16} />
            </button>
          )}
        </div>
        <div className="notes-filters" role="tablist" aria-label={t('noteFilter')}>
          {(['all', 'pinned', 'md'] as const).map((f) => (
            <button key={f} role="tab" aria-selected={filterKey(filter) === f} className="chip" onClick={() => useNotesUi.setState({ filter: f })}>
              {f === 'all' ? t('all') : f === 'pinned' ? t('pinned') : 'Markdown'}
            </button>
          ))}
          <button
            role="tab"
            aria-selected={!!curFolder}
            className="chip"
            aria-haspopup="menu"
            onClick={(e) =>
              showMenu(e.currentTarget, [
                { label: t('root'), checked: curFolder?.folder === null, onClick: () => useNotesUi.setState({ filter: { folder: null } }) },
                ...roots.map((f) => ({ label: f.name, checked: curFolder?.folder === f.id, onClick: () => useNotesUi.setState({ filter: { folder: f.id } }) })),
              ])
            }
          >
            {curFolder ? (folderName(curFolder.folder) ?? t('root')) : t('folder')} <IcChevDown size={14} />
          </button>
        </div>
        <div
          className="notes-list"
          ref={listRef}
          onScroll={(e) => useNotesUi.setState({ scrollTop: e.currentTarget.scrollTop })}
          onKeyDown={onListKey}
          role="list"
          aria-label={t('notes')}
        >
          {groups.map((g) => (
            <div key={g.key} className="note-group" role="presentation">
              <h2 className="note-group-h">{g.label}</h2>
              {g.rows.map((r) => (
                <div role="listitem" key={r.n.id}>
                  <NoteRow row={r} selected={r.n.id === selectedId} flash={r.n.id === flashId} folderName={filter === 'all' ? folderName(r.n.folderId) : null} lang={lang} onOpen={open} />
                </div>
              ))}
            </div>
          ))}
          {flat.length === 0 &&
            (hasFilter && all.length > 0 ? (
              <div className="notes-empty">
                <IcSearch size={26} />
                <strong>{q.trim() ? t('noResults', { q: q.trim() }) : t('noteFilterEmpty')}</strong>
                <button className="btn btn-sm" onClick={clearFilter}>{t('clearFilter')}</button>
              </div>
            ) : (
              <div className="notes-empty">
                <span className="notes-empty-art" aria-hidden="true"><IcNotes size={30} /></span>
                <strong>{t('notesEmptyTitle')}</strong>
                <p>{t('notesEmptyMsg')}</p>
                <div className="row-btns">
                  <button className="btn btn-primary" onClick={openCompose}>
                    <IcCompose size={18} /> {t('writeNote')}
                  </button>
                  <button className="btn" onClick={() => void openMarkdownPicker()}>
                    <IcFileOpen size={18} /> {t('mdOpen')}
                  </button>
                </div>
              </div>
            ))}
          <div className="notes-list-end" aria-hidden="true" />
        </div>
        {dropping && (
          <div className="notes-drop" aria-hidden="true">
            <IcMarkdown size={28} />
            <span>{t('mdDropHere')}</span>
          </div>
        )}
        <button className="notes-fab mobile-only" onClick={openCompose} aria-label={t('writeNote')} data-testid="notes-fab">
          <IcCompose size={24} />
        </button>
      </section>
      <section className="notes-detail-pane" aria-label={t('noteDetail')}>
        {selectedId ? (
          <NoteDetail key={selectedId} id={selectedId} onWantsRoom={setRoom} />
        ) : (
          <div className="notes-placeholder">
            <span className="notes-empty-art" aria-hidden="true"><IcNotes size={30} /></span>
            <strong>{all.length ? t('notePickOne') : t('notesEmptyTitle')}</strong>
            <p className="muted">{t('notePickHint')}</p>
            <div className="row-btns">
              <button className="btn btn-primary" onClick={openCompose}>
                <IcCompose size={18} /> {t('writeNote')}
              </button>
              <button className="btn" onClick={() => void openMarkdownPicker()}>
                <IcFileOpen size={18} /> {t('mdOpen')}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
