import { useState } from 'react';
import {
  createFolder,
  isDescendant,
  isFolderTrashed,
  moveFolder,
  moveNotebook,
  navigate,
  updateSettings,
  useApp,
  useT,
} from '../lib/store';
import { showMenu } from '../lib/ui';
import type { Folder, Lang, ThemePref } from '../lib/types';
import { IcNotes } from './Icons';
import { IcBook, IcCalendar, IcChevDown, IcChevRight, IcClock, IcFolder, IcGear, IcGlobe, IcHeart, IcMoon, IcPlus, IcSun, IcTrash } from './Icons';
import { Wordmark } from './Logo';
import { SyncStatusLine } from './Account';
import { useMeet } from '../lib/meetings';
import { useNotesUi } from '../lib/notesUi';

/** On wide screens Ghi chú reopens the note last read; phones start at the list. */
function lastNoteId() {
  const id = useNotesUi.getState().lastId;
  return window.innerWidth > 760 && id && useApp.getState().notebooks.some((n) => n.id === id && !n.trashedAt) ? id : null;
}

export const DND = 'application/x-kimnotes';

export function readDrag(e: React.DragEvent): { type: 'notebook' | 'folder'; id: string } | null {
  try {
    return JSON.parse(e.dataTransfer.getData(DND));
  } catch {
    return null;
  }
}

export async function dropInto(folderId: string | null, data: { type: 'notebook' | 'folder'; id: string } | null) {
  if (!data) return;
  if (data.type === 'notebook') await moveNotebook(data.id, folderId);
  else if (data.id !== folderId) await moveFolder(data.id, folderId);
}

function TreeNode({ f, depth, all, current }: { f: Folder; depth: number; all: Folder[]; current: string | null }) {
  const [open, setOpen] = useState(() => isDescendant(current, f.id) && current !== f.id);
  const [over, setOver] = useState(false);
  const kids = all.filter((x) => x.parentId === f.id);
  return (
    <>
      <button
        className={`tree-item ${current === f.id ? 'active' : ''} ${over ? 'drop' : ''}`}
        style={{ paddingLeft: 8 + depth * 14 }}
        onClick={() => navigate({ name: 'library', folderId: f.id })}
        aria-current={current === f.id ? 'page' : undefined}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(DND)) {
            e.preventDefault();
            setOver(true);
          }
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void dropInto(f.id, readDrag(e));
        }}
      >
        <span
          role="button"
          tabIndex={-1}
          aria-label={open ? 'Collapse' : 'Expand'}
          style={{ visibility: kids.length ? 'visible' : 'hidden', display: 'inline-grid' }}
          onClick={(e) => {
            e.stopPropagation();
            setOpen(!open);
          }}
        >
          {open ? <IcChevDown size={14} /> : <IcChevRight size={14} />}
        </span>
        <IcFolder size={17} />
        <span className="nm">{f.name}</span>
      </button>
      {open && kids.sort((a, b) => a.name.localeCompare(b.name)).map((k) => <TreeNode key={k.id} f={k} depth={depth + 1} all={all} current={current} />)}
    </>
  );
}

export function Sidebar() {
  const t = useT();
  const route = useApp((s) => s.route);
  const folders = useApp((s) => s.folders);
  const notebooks = useApp((s) => s.notebooks);
  const settings = useApp((s) => s.settings);
  const collapsed = useApp((s) => s.sidebarCollapsed);
  const mobileOpen = useApp((s) => s.mobileNavOpen);
  const visible = folders.filter((f) => !f.trashedAt && !isFolderTrashed(f.id));
  const roots = visible.filter((f) => !f.parentId).sort((a, b) => a.name.localeCompare(b.name));
  const curFolder = route.name === 'library' ? route.folderId : null;
  const trashCount = notebooks.filter((n) => n.trashedAt).length + folders.filter((f) => f.trashedAt).length;
  const [overRoot, setOverRoot] = useState(false);
  const meetOn = useMeet((m) => m.calendar || m.bot);

  const nav = (name: 'recent' | 'favorites' | 'trash') => () => navigate({ name });
  const cur = (n: string) => (route.name === n ? 'page' : undefined);

  const profileMenu = (el: HTMLElement) => {
    const themes: [ThemePref, string, React.ReactNode][] = [
      ['light', t('themeLight'), <IcSun size={18} />],
      ['dark', t('themeDark'), <IcMoon size={18} />],
      ['system', t('themeSystem'), <IcGear size={18} />],
    ];
    const langs: [Lang, string][] = [
      ['vi', 'Tiếng Việt'],
      ['en', 'English'],
      ['ko', '한국어'],
    ];
    showMenu(el, [
      { heading: t('theme') },
      ...themes.map(([v, l, ic]) => ({ label: l, icon: ic, checked: settings.theme === v, onClick: () => updateSettings({ theme: v }) })),
      { sep: true },
      { heading: t('language') },
      ...langs.map(([v, l]) => ({ label: l, icon: <IcGlobe size={18} />, checked: settings.lang === v, onClick: () => updateSettings({ lang: v }) })),
      { sep: true },
      { label: t('settings'), icon: <IcGear size={18} />, onClick: () => navigate({ name: 'settings' }) },
    ]);
  };

  return (
    <>
      {mobileOpen && <div className="scrim" onClick={() => useApp.setState({ mobileNavOpen: false })} />}
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'open' : ''}`} aria-label={t('sidebar')}>
        <div className="sidebar-brand">
          <Wordmark size={34} />
        </div>
        <nav className="nav">
          <button
            className={`nav-item ${overRoot ? 'drop' : ''}`}
            aria-current={route.name === 'library' || route.name === 'editor' ? 'page' : undefined}
            onClick={() => navigate({ name: 'library', folderId: null })}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes(DND)) {
                e.preventDefault();
                setOverRoot(true);
              }
            }}
            onDragLeave={() => setOverRoot(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOverRoot(false);
              void dropInto(null, readDrag(e));
            }}
          >
            <span className="nav-lib-ic"><IcFolder className="ic-light" /><IcBook className="ic-dark" /></span>
            {t('library')}
          </button>
          <button className="nav-item" aria-current={cur('notes')} onClick={() => navigate({ name: 'notes', id: lastNoteId() })} data-testid="nav-notes">
            <IcNotes /> {t('notes')}
          </button>
          <button className="nav-item" aria-current={cur('recent')} onClick={nav('recent')}>
            <IcClock /> {t('recent')}
          </button>
          <button className="nav-item" aria-current={cur('favorites')} onClick={nav('favorites')}>
            <IcHeart /> {t('favorites')}
          </button>
          {meetOn && (
            <button className="nav-item" aria-current={cur('calendar')} onClick={() => navigate({ name: 'calendar' })} data-testid="nav-calendar">
              <IcCalendar /> {t('calendar')}
            </button>
          )}
          <button className="nav-item" aria-current={cur('trash')} onClick={nav('trash')}>
            <IcTrash /> {t('trash')}
            {trashCount > 0 && <span className="nav-count">{trashCount}</span>}
          </button>
        </nav>
        <div className="sidebar-tree">
          {roots.length > 0 && (
            <div className="tree-label">
              <span>{t('folders')}</span>
              <button className="icon-btn sm" aria-label={t('newFolder')} title={t('newFolder')} onClick={() => void createFolder(curFolder)}>
                <IcPlus size={16} />
              </button>
            </div>
          )}
          {roots.map((f) => (
            <TreeNode key={f.id} f={f} depth={0} all={visible} current={curFolder} />
          ))}
        </div>
        <div className="sidebar-foot">
          <SyncStatusLine />
          <button className="profile-btn" onClick={(e) => profileMenu(e.currentTarget)} aria-haspopup="menu" aria-label={`${t('profile')}: ${settings.userName}`}>
            <span className="avatar" aria-hidden="true">{settings.userName.slice(0, 1).toUpperCase()}</span>
            <span>{settings.userName}</span>
            <IcChevDown className="chev" size={18} />
          </button>
        </div>
      </aside>
    </>
  );
}
