import { useMemo, useState } from 'react';
import { relativeDate } from '../lib/i18n';
import { exportMd } from '../lib/mdFile';
import { getPage } from '../lib/db';
import type { Notebook as NB } from '../lib/types';

/** Markdown notes export their own source, byte for byte. */
async function exportMdNotebook(n: NB) {
  const page = n.pageOrder[0] ? await getPage(n.pageOrder[0]) : undefined;
  if (page?.md) await exportMd(n.title, page.md);
}
import {
  confirmDialog,
  createFolder,
  duplicateNotebook,
  editTags,
  emptyTrash,
  folderPath,
  isFolderTrashed,
  isNotebookVisible,
  moveFolder,
  moveNotebook,
  navigate,
  openNotebook,
  purgeFolder,
  purgeNotebook,
  renameFolder,
  renameNotebook,
  restoreNotebook,
  t as tr,
  trashFolder,
  trashNotebook,
  updateFolder,
  updateNotebook,
  updateSettings,
  useApp,
  useT,
} from '../lib/store';
import type { Folder, Notebook } from '../lib/types';
import { pickFolder, showMenu, type MenuItem } from '../lib/ui';
import { Cover } from './Cover';
import { CreateButton } from './CreateMenu';
import {
  IcChevRight,
  IcCopy,
  IcEdit,
  IcFolderFill,
  IcGrid,
  IcHeart,
  IcHeartFill,
  IcList,
  IcLock,
  IcUnlock,
  IcMenu,
  IcMore,
  IcMove,
  IcPin,
  IcPlus,
  IcRestore,
  IcSearch,
  IcSort,
  IcTag,
  IcTrash,
} from './Icons';
import { DND, dropInto, readDrag } from './Sidebar';
import { exportNotebookPdf } from '../editor/exporter';
import { isLockedNow, relockAll, toggleNotebookLock, useLockedNow } from '../lib/lock';
import { useSync } from '../lib/sync';
import { openShare } from './ShareDialog';
import { IcUsers } from './Icons';

export function notebookMenu(n: Notebook): MenuItem[] {
  return [
    { label: tr('open'), icon: <IcChevRight size={18} />, onClick: () => openNotebook(n.id) },
    { label: tr('editNotebook'), icon: <IcEdit size={18} />, onClick: () => useApp.setState({ studio: { mode: 'edit', notebookId: n.id } }) },
    { label: tr('rename'), icon: <IcEdit size={18} />, onClick: () => void renameNotebook(n.id) },
    { label: tr('tags'), icon: <IcTag size={18} />, onClick: () => void editTags(n.id) },
    { sep: true },
    { label: n.pinned ? tr('unpin') : tr('pin'), icon: <IcPin size={18} />, onClick: () => void updateNotebook(n.id, { pinned: !n.pinned }, false) },
    { label: n.favorite ? tr('unfavorite') : tr('favorite'), icon: n.favorite ? <IcHeartFill size={18} /> : <IcHeart size={18} />, onClick: () => void updateNotebook(n.id, { favorite: !n.favorite }, false) },
    { label: tr('duplicate'), icon: <IcCopy size={18} />, onClick: () => void duplicateNotebook(n.id) },
    {
      label: tr('moveTo'),
      icon: <IcMove size={18} />,
      onClick: async () => {
        const dest = await pickFolder(tr('moveTo'));
        if (dest !== undefined) await moveNotebook(n.id, dest);
      },
    },
    n.kind === 'md'
      ? { label: tr('mdExport'), icon: <IcMove size={18} style={{ transform: 'rotate(-90deg)' }} />, onClick: () => void exportMdNotebook(n) }
      : { label: tr('exportPdf'), icon: <IcMove size={18} style={{ transform: 'rotate(-90deg)' }} />, onClick: () => void exportNotebookPdf(n) },
    ...(useSync.getState().configured ? [{ label: tr('shareBtn'), icon: <IcUsers size={18} />, onClick: () => openShare(n.id) } as MenuItem] : []),
    { sep: true },
    { label: n.locked ? tr('lockMakePublic') : tr('lockMakePrivate'), icon: n.locked ? <IcUnlock size={18} /> : <IcLock size={18} />, onClick: () => void toggleNotebookLock(n) },
    ...(n.locked && !isLockedNow(n) ? [{ label: tr('lockNow'), icon: <IcLock size={18} />, onClick: () => relockAll() }] : []),
    { sep: true },
    { label: tr('moveToTrash'), icon: <IcTrash size={18} />, danger: true, onClick: () => void trashNotebook(n.id) },
  ];
}

function folderMenu(f: Folder): MenuItem[] {
  return [
    { label: tr('open'), icon: <IcChevRight size={18} />, onClick: () => navigate({ name: 'library', folderId: f.id }) },
    { label: tr('rename'), icon: <IcEdit size={18} />, onClick: () => void renameFolder(f.id) },
    { label: tr('newFolder'), icon: <IcPlus size={18} />, onClick: () => void createFolder(f.id) },
    {
      label: tr('moveTo'),
      icon: <IcMove size={18} />,
      onClick: async () => {
        const all = useApp.getState().folders;
        // disable self + descendants
        const dis = all.filter((x) => x.id === f.id || folderPath(x.id).some((p) => p.id === f.id)).map((x) => x.id);
        const dest = await pickFolder(tr('moveTo'), dis);
        if (dest !== undefined) await moveFolder(f.id, dest);
      },
    },
    { sep: true },
    { label: tr('moveToTrash'), icon: <IcTrash size={18} />, danger: true, onClick: () => void trashFolder(f.id) },
  ];
}

function FolderChip({ f }: { f: Folder }) {
  const [over, setOver] = useState(false);
  return (
    <div
      className={`folder-chip ${over ? 'drop' : ''}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(DND, JSON.stringify({ type: 'folder', id: f.id }));
        e.dataTransfer.effectAllowed = 'move';
      }}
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
      onContextMenu={(e) => {
        e.preventDefault();
        showMenu(e, folderMenu(f));
      }}
    >
      <button className="btn-reset" style={{ display: 'contents' }} onClick={() => navigate({ name: 'library', folderId: f.id })} aria-label={f.name}>
        <IcFolderFill size={32} />
        <span className="nm">{f.name}</span>
      </button>
      <button className="icon-btn sm more" aria-label={`${tr('more')}: ${f.name}`} onClick={(e) => showMenu(e.currentTarget, folderMenu(f))}>
        <IcMore size={18} />
      </button>
    </div>
  );
}

function NotebookCard({ n, trash }: { n: Notebook; trash?: boolean }) {
  const lang = useApp((s) => s.settings.lang);
  const t = useT();
  const hidden = useLockedNow(n);
  const [drag, setDrag] = useState(false);
  const menu = trash
    ? [
        { label: t('restore'), icon: <IcRestore size={18} />, onClick: () => void restoreNotebook(n.id) },
        {
          label: t('deleteForever'),
          icon: <IcTrash size={18} />,
          danger: true,
          onClick: async () => {
            if (await confirmDialog(t('deleteForever'), t('confirmPurge', { name: n.title }), { danger: true, okLabel: t('deleteForever') })) await purgeNotebook(n.id);
          },
        },
      ]
    : notebookMenu(n);
  return (
    <div
      className={`nb-card ${drag ? 'dragging' : ''}`}
      draggable={!trash}
      onDragStart={(e) => {
        e.dataTransfer.setData(DND, JSON.stringify({ type: 'notebook', id: n.id }));
        e.dataTransfer.effectAllowed = 'move';
        setDrag(true);
      }}
      onDragEnd={() => setDrag(false)}
      onContextMenu={(e) => {
        e.preventDefault();
        showMenu(e, menu);
      }}
      data-testid="nb-card"
    >
      <button className={`cover-btn ${hidden ? 'private' : ''}`} onClick={() => (trash ? showMenu(document.activeElement as HTMLElement, menu) : openNotebook(n.id))} aria-label={`${t('open')}: ${n.title}${n.locked ? ` (${t('lockPrivate')})` : ''}`}>
        <Cover cover={n.cover} title={n.title} />
        {hidden && (
          <span className="private-veil" aria-hidden="true">
            <span><IcLock size={22} /></span>
          </span>
        )}
        {(n.pinned || n.favorite) && (
          <span className="badge-row" aria-hidden="true">
            {n.pinned && <span className="badge"><IcPin size={15} /></span>}
            {n.favorite && <span className="badge"><IcHeartFill size={15} /></span>}
          </span>
        )}
      </button>
      <div className="nb-meta">
        <span className="nb-name" title={n.title}>{n.title}</span>
        <button className="icon-btn sm" aria-label={`${t('more')}: ${n.title}`} onClick={(e) => showMenu(e.currentTarget, menu)}>
          <IcMore size={20} />
        </button>
      </div>
      {((n.tags.length > 0 && !hidden) || trash) && (
        <div className="nb-sub">
          {trash ? relativeDate(lang, n.trashedAt ?? n.updatedAt) : n.tags.map((tg) => <span key={tg} className="tag">{tg}</span>)}
        </div>
      )}
    </div>
  );
}

function NotebookRow({ n, trash }: { n: Notebook; trash?: boolean }) {
  const lang = useApp((s) => s.settings.lang);
  const t = useT();
  const hidden = useLockedNow(n);
  const menu = trash
    ? [
        { label: t('restore'), icon: <IcRestore size={18} />, onClick: () => void restoreNotebook(n.id) },
        { label: t('deleteForever'), icon: <IcTrash size={18} />, danger: true, onClick: () => void purgeNotebook(n.id) },
      ]
    : notebookMenu(n);
  return (
    <div className="nb-row" draggable={!trash} onDragStart={(e) => e.dataTransfer.setData(DND, JSON.stringify({ type: 'notebook', id: n.id }))} onContextMenu={(e) => (e.preventDefault(), showMenu(e, menu))}>
      <button className="open" onClick={() => !trash && openNotebook(n.id)}>
        <span className={`mini-cover ${hidden ? 'private' : ''}`}><Cover cover={{ ...n.cover, title: { ...n.cover.title, show: false } }} title={n.title} /></span>
        <span style={{ minWidth: 0 }}>
          <div className="t">{n.title}</div>
          <div className="s">
            {t('pageCount', { n: n.pageOrder.length })} · {t('edited', { d: relativeDate(lang, n.updatedAt) })}
            {n.tags.length > 0 && !hidden && ' · ' + n.tags.join(', ')}
          </div>
        </span>
      </button>
      {n.locked && <IcLock size={16} aria-label={t('lockPrivate')} />}
      {n.shared && (
        <span className="nb-shared-badge" title={t('sharedBy', { who: n.shared.ownerEmail ?? '' })}>
          <IcUsers size={16} aria-label={t('shared')} />
        </span>
      )}
      {n.pinned && <IcPin size={16} />}
      {n.favorite && <IcHeartFill size={16} />}
      <button className="icon-btn sm" aria-label={`${t('more')}: ${n.title}`} onClick={(e) => showMenu(e.currentTarget, menu)}>
        <IcMore size={20} />
      </button>
    </div>
  );
}

function sortNotebooks(list: Notebook[], sort: 'updated' | 'name', lang: string) {
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return sort === 'name' ? a.title.localeCompare(b.title, lang) : b.updatedAt - a.updatedAt;
  });
}

export function EmptyArt() {
  return (
    <svg className="art" viewBox="0 0 120 100" aria-hidden="true">
      <rect x="22" y="14" width="56" height="74" rx="5" fill="var(--select)" stroke="var(--line-strong)" />
      <rect x="40" y="10" width="58" height="76" rx="5" fill="var(--surface)" stroke="var(--line-strong)" />
      <path d="M50 30h36M50 40h30M50 50h34" stroke="var(--line-strong)" strokeWidth="3" strokeLinecap="round" />
      <path d="M84 62l10-10 6 6-10 10-8 2z" fill="var(--primary)" />
    </svg>
  );
}

export function LibraryView() {
  const t = useT();
  const route = useApp((s) => s.route);
  const folders = useApp((s) => s.folders);
  const notebooks = useApp((s) => s.notebooks);
  const settings = useApp((s) => s.settings);
  const { view, sort, lang } = settings;

  const folderId = route.name === 'library' ? route.folderId : null;
  const title =
    route.name === 'recent' ? t('recent') : route.name === 'favorites' ? t('favorites') : route.name === 'trash' ? t('trash') : folderId ? folders.find((f) => f.id === folderId)?.name ?? t('library') : t('library');

  const subFolders = useMemo(
    () => (route.name === 'library' ? folders.filter((f) => f.parentId === folderId && !f.trashedAt && !isFolderTrashed(f.id)).sort((a, b) => a.name.localeCompare(b.name, lang)) : []),
    [folders, folderId, route.name, lang],
  );
  const trashedFolders = route.name === 'trash' ? folders.filter((f) => f.trashedAt) : [];

  const list = useMemo(() => {
    switch (route.name) {
      case 'recent':
        return [...notebooks].filter(isNotebookVisible).sort((a, b) => b.openedAt - a.openedAt).slice(0, 30);
      case 'favorites':
        return sortNotebooks(notebooks.filter((n) => n.favorite && isNotebookVisible(n)), sort, lang);
      case 'trash':
        return [...notebooks.filter((n) => n.trashedAt)].sort((a, b) => (b.trashedAt ?? 0) - (a.trashedAt ?? 0));
      default:
        return sortNotebooks(notebooks.filter((n) => n.folderId === folderId && isNotebookVisible(n)), sort, lang);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notebooks, folders, route, folderId, sort, lang]);

  const path = folderPath(folderId);
  const trash = route.name === 'trash';
  const emptyMsg = trash ? t('trashEmpty') : route.name === 'recent' ? t('emptyRecent') : route.name === 'favorites' ? t('emptyFavorites') : folderId ? t('emptyFolder') : t('emptyLibrary');

  return (
    <div className="lib">
      <div className="lib-head">
        <button className="icon-btn mobile-only" aria-label={t('menu')} onClick={() => useApp.setState({ mobileNavOpen: true })}>
          <IcMenu />
        </button>
        <h1 className="lib-title">{title}</h1>
        <div className="search-wrap" role="search">
          <IcSearch size={20} />
          <input
            className="search-input"
            placeholder={t('searchPlaceholder')}
            aria-label={t('search')}
            readOnly
            onFocus={(e) => {
              e.currentTarget.blur();
              useApp.setState({ searchOpen: true });
            }}
            onClick={() => useApp.setState({ searchOpen: true })}
          />
        </div>
        {!trash && <CreateButton folderId={folderId} />}
      </div>

      {route.name === 'library' && folderId && (
        <nav className="crumbs" aria-label={t('path')}>
          <button onClick={() => navigate({ name: 'library', folderId: null })}>{t('library')}</button>
          {path.map((f, i) => (
            <span key={f.id} style={{ display: 'contents' }}>
              <IcChevRight size={14} />
              {i === path.length - 1 ? <span className="cur">{f.name}</span> : <button onClick={() => navigate({ name: 'library', folderId: f.id })}>{f.name}</button>}
            </span>
          ))}
        </nav>
      )}

      {route.name === 'library' && subFolders.length > 0 && (
        <div className="folder-row" aria-label={t('folders')}>
          {subFolders.map((f) => (
            <FolderChip key={f.id} f={f} />
          ))}
        </div>
      )}

      {(list.length > 0 || trashedFolders.length > 0) && (
        <div className="lib-tools">
          {trash ? (
            <button className="btn btn-sm btn-danger" onClick={() => void emptyTrash()}>
              <IcTrash size={18} /> {t('emptyTrash')}
            </button>
          ) : (
            <span className="section-label" style={{ margin: 0 }}>{t('notebooks')} · {list.length}</span>
          )}
          <span className="spacer" />
          {!trash && route.name !== 'recent' && (
            <button
              className="btn btn-sm btn-ghost"
              aria-label={t('sortBy')}
              onClick={(e) =>
                showMenu(e.currentTarget, [
                  { label: t('sortUpdated'), checked: sort === 'updated', onClick: () => updateSettings({ sort: 'updated' }) },
                  { label: t('sortName'), checked: sort === 'name', onClick: () => updateSettings({ sort: 'name' }) },
                ])
              }
            >
              <IcSort size={18} /> {sort === 'name' ? t('sortName') : t('sortUpdated')}
            </button>
          )}
          <div className="seg" role="group" aria-label={`${t('grid')} / ${t('list')}`}>
            <button aria-pressed={view === 'grid'} onClick={() => updateSettings({ view: 'grid' })} aria-label={t('grid')} title={t('grid')}>
              <IcGrid size={18} />
            </button>
            <button aria-pressed={view === 'list'} onClick={() => updateSettings({ view: 'list' })} aria-label={t('list')} title={t('list')}>
              <IcList size={18} />
            </button>
          </div>
        </div>
      )}

      {trashedFolders.length > 0 && (
        <div className="folder-row">
          {trashedFolders.map((f) => (
            <div key={f.id} className="folder-chip">
              <IcFolderFill size={32} />
              <span className="nm">{f.name}</span>
              <button className="icon-btn sm" aria-label={`${t('restore')}: ${f.name}`} title={t('restore')} onClick={() => void updateFolder(f.id, { trashedAt: null })}>
                <IcRestore size={18} />
              </button>
              <button
                className="icon-btn sm"
                aria-label={`${t('deleteForever')}: ${f.name}`}
                title={t('deleteForever')}
                onClick={async () => {
                  if (await confirmDialog(t('deleteForever'), t('confirmPurge', { name: f.name }), { danger: true, okLabel: t('deleteForever') })) await purgeFolder(f.id);
                }}
              >
                <IcTrash size={18} />
              </button>
            </div>
          ))}
        </div>
      )}

      {list.length === 0 && trashedFolders.length === 0 && subFolders.length === 0 ? (
        <div className="empty">
          <EmptyArt />
          <h3>{t('empty')}</h3>
          <p>{emptyMsg}</p>
        </div>
      ) : list.length === 0 ? null : view === 'grid' ? (
        <div className="nb-grid">
          {list.map((n) => (
            <NotebookCard key={n.id} n={n} trash={trash} />
          ))}
        </div>
      ) : (
        <div className="nb-list">
          {list.map((n) => (
            <NotebookRow key={n.id} n={n} trash={trash} />
          ))}
        </div>
      )}
    </div>
  );
}
