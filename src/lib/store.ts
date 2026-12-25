import { create } from 'zustand';
import * as DB from './db';
import { translate, type Key } from './i18n';
import { pageSize } from './papers';
import { pageSearchText, uid } from './text';
import { ensureUnlocked, installAutoRelock, isLockedNow } from './lock';
import type { CoverSpec, Folder, Lang, Notebook, NotebookKind, Page, PaperSpec, Settings, TabState } from './types';

export const DEFAULT_COLORS = ['#1A3A8F', '#1F6FEB', '#E5484D', '#2F9E6A', '#9B6BDF', '#F2A33A', '#111827'];

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  lang: 'vi',
  penOnly: false,
  view: 'grid',
  sort: 'updated',
  tabs: [],
  activeTab: 0,
  defaultPaper: { templateId: 'dots-5', size: 'A4', orientation: 'portrait' },
  favoriteCovers: [],
  favoritePapers: [],
  penPresets: [],
  pageMode: 'scroll',
  userName: 'Sally',
  colors: DEFAULT_COLORS,
};

export type Route =
  | { name: 'library'; folderId: string | null }
  | { name: 'recent' }
  | { name: 'favorites' }
  | { name: 'trash' }
  | { name: 'settings' }
  | { name: 'calendar' }
  | { name: 'notes'; id?: string | null }
  | { name: 'editor' };

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface Toast {
  id: string;
  text: string;
  kind?: 'info' | 'error' | 'success';
  action?: { label: string; run: () => void };
}

export interface DialogReq {
  id: string;
  kind: 'confirm' | 'prompt' | 'choice';
  title: string;
  message?: string;
  value?: string;
  placeholder?: string;
  okLabel?: string;
  danger?: boolean;
  choices?: { id: string; label: string; primary?: boolean }[];
  resolve: (v: string | boolean | null) => void;
}

export type StudioReq = { mode: 'create'; folderId: string | null } | { mode: 'edit'; notebookId: string };

interface State {
  ready: boolean;
  settings: Settings;
  folders: Folder[];
  notebooks: Notebook[];
  route: Route;
  save: SaveState;
  saveError?: string;
  online: boolean;
  toasts: Toast[];
  dialogs: DialogReq[];
  studio: StudioReq | null;
  searchOpen: boolean;
  createMenuOpen: boolean;
  /** quick text capture sheet */
  composeOpen: boolean;
  /** request the editor to jump to a page after opening */
  jump: { notebookId: string; pageId: string; query?: string; nonce: number } | null;
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
}

export const useApp = create<State>(() => ({
  ready: false,
  settings: DEFAULT_SETTINGS,
  folders: [],
  notebooks: [],
  route: { name: 'library', folderId: null },
  save: 'idle',
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  toasts: [],
  dialogs: [],
  studio: null,
  searchOpen: false,
  createMenuOpen: false,
  composeOpen: false,
  jump: null,
  sidebarCollapsed: false,
  mobileNavOpen: false,
}));

const set = useApp.setState;
const get = useApp.getState;

export function t(key: Key, vars?: Record<string, string | number>) {
  return translate(get().settings.lang, key, vars);
}
export function useT() {
  const lang = useApp((s) => s.settings.lang);
  return (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars);
}

/* ───────── save tracking ───────── */
let pending = 0;
export async function tracked<T>(p: Promise<T>): Promise<T> {
  pending++;
  set({ save: 'saving' });
  try {
    const r = await p;
    pending--;
    if (pending === 0) set({ save: 'saved', saveError: undefined });
    // the sync engine (when signed in) sends local changes after a short pause
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('kim:local-change'));
    return r;
  } catch (e) {
    pending--;
    const err = e as DOMException;
    const msg = err?.name === 'QuotaExceededError' ? t('storageFull') : String(err?.message ?? e);
    set({ save: 'error', saveError: msg });
    throw e;
  }
}

/* ───────── toasts & dialogs ───────── */
/** `key`: a newer toast with the same key replaces the older one (e.g. one "Đã lưu" at a time). */
export function toast(text: string, kind: Toast['kind'] = 'info', action?: Toast['action'], key?: string) {
  const id = key ? `${key}:${uid()}` : uid();
  set((s) => ({ toasts: [...(key ? s.toasts.filter((x) => !x.id.startsWith(`${key}:`)) : s.toasts), { id, text, kind, action }] }));
  setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), action ? 6500 : 3800);
}
export function dismissToast(id: string) {
  set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));
}

function openDialog(d: Omit<DialogReq, 'id' | 'resolve'>): Promise<string | boolean | null> {
  return new Promise((resolve) => {
    const id = uid();
    set((s) => ({
      dialogs: [
        ...s.dialogs,
        {
          ...d,
          id,
          resolve: (v) => {
            set((st) => ({ dialogs: st.dialogs.filter((x) => x.id !== id) }));
            resolve(v);
          },
        },
      ],
    }));
  });
}
export async function confirmDialog(title: string, message?: string, opts: { okLabel?: string; danger?: boolean } = {}) {
  return (await openDialog({ kind: 'confirm', title, message, ...opts })) === true;
}
export async function promptDialog(title: string, value = '', placeholder?: string) {
  const v = await openDialog({ kind: 'prompt', title, value, placeholder });
  return typeof v === 'string' ? v : null;
}
export async function choiceDialog(title: string, message: string, choices: DialogReq['choices']) {
  const v = await openDialog({ kind: 'choice', title, message, choices });
  return typeof v === 'string' ? v : null;
}

/* ───────── settings ───────── */
export function updateSettings(patch: Partial<Settings>) {
  const next = { ...get().settings, ...patch };
  set({ settings: next });
  void tracked(DB.putSettings(next)).catch(() => {});
}

/* ───────── routing ───────── */
export function routeToHash(r: Route): string {
  switch (r.name) {
    case 'library':
      return r.folderId ? `#/folder/${r.folderId}` : '#/library';
    case 'editor':
      return '#/notebook';
    case 'notes':
      return r.id ? `#/notes/${r.id}` : '#/notes';
    default:
      return `#/${r.name}`;
  }
}
export function hashToRoute(h: string): Route {
  const parts = h.replace(/^#\/?/, '').split('?')[0].split('/');
  switch (parts[0]) {
    case 'folder':
      return { name: 'library', folderId: parts[1] ?? null };
    case 'recent':
    case 'favorites':
    case 'trash':
    case 'settings':
    case 'calendar':
      return { name: parts[0] };
    case 'notebook':
      return { name: 'editor' };
    case 'notes':
      return { name: 'notes', id: parts[1] || null };
    default:
      return { name: 'library', folderId: null };
  }
}
export function navigate(r: Route) {
  set({ route: r, mobileNavOpen: false });
  const h = routeToHash(r);
  if (location.hash !== h) history.pushState(null, '', h);
}

/* ───────── init ───────── */
export async function initApp() {
  const [stored, lib] = await Promise.all([DB.getSettings(), DB.loadLibrary()]);
  const settings: Settings = { ...DEFAULT_SETTINGS, ...(stored ?? {}) };
  if (!stored) {
    // first run: honour browser language
    const nav = navigator.language?.slice(0, 2);
    if (nav === 'ko' || nav === 'en') settings.lang = nav as Lang;
    if (nav === 'vi') settings.lang = 'vi';
  }
  // drop tabs that point to missing notebooks
  settings.tabs = settings.tabs.filter((tb) => lib.notebooks.some((n) => n.id === tb.notebookId && !n.trashedAt && n.kind !== 'md'));
  settings.activeTab = Math.min(settings.activeTab, Math.max(0, settings.tabs.length - 1));
  let route = hashToRoute(location.hash);
  if (route.name === 'editor' && settings.tabs.length === 0) route = { name: 'library', folderId: null };
  set({ settings, folders: lib.folders, notebooks: lib.notebooks, route });
  // accounts first: on a deployment with sign-in, the login screen comes before the library
  let accounts: boolean | null = null;
  try {
    const sync = await import('./sync');
    await Promise.race([sync.startSync(), new Promise((r) => setTimeout(r, 4000))]);
    accounts = sync.useSync.getState().configured ?? sync.knownConfigured();
  } catch (e) {
    console.warn('sync unavailable', e);
  }
  if (!stored) {
    await DB.putSettings(settings);
    // first run only: a user who later deletes everything does not get samples back.
    // With accounts, a new account gets them at sign-up instead (a second device must not add copies).
    if (lib.notebooks.length === 0 && accounts !== true) await seedLibrary().catch((e) => console.error('seed failed', e));
  }
  set({ ready: true });
  installAutoRelock();
  void import('./kim').then((m) => {
    void m.checkKim();
    window.addEventListener('online', () => void m.checkKim());
  });
  // calendar + meeting bot: pick up minutes that finished while the app was closed
  void import('./meetings').then(async (m) => {
    await m.checkMeet();
    const sync = await import('./sync');
    if (m.useMeet.getState().bot && sync.useSync.getState().user) m.startMeetPolling();
  });
  window.addEventListener('popstate', () => {
    let r = hashToRoute(location.hash);
    if (r.name === 'editor' && get().settings.tabs.length === 0) r = { name: 'library', folderId: null };
    set({ route: r });
  });
  window.addEventListener('online', () => set({ online: true }));
  window.addEventListener('offline', () => set({ online: false }));
}

/* ───────── library helpers ───────── */
export function isFolderTrashed(folderId: string | null, folders = get().folders): boolean {
  let cur = folderId;
  const seen = new Set<string>();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const f = folders.find((x) => x.id === cur);
    if (!f) return false;
    if (f.trashedAt) return true;
    cur = f.parentId;
  }
  return false;
}
export function isNotebookVisible(n: Notebook) {
  return !n.trashedAt && !isFolderTrashed(n.folderId);
}
export function folderPath(folderId: string | null): Folder[] {
  const out: Folder[] = [];
  const folders = get().folders;
  let cur = folderId;
  const seen = new Set<string>();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const f = folders.find((x) => x.id === cur);
    if (!f) break;
    out.unshift(f);
    cur = f.parentId;
  }
  return out;
}
/** true if `target` is `folderId` or one of its descendants */
export function isDescendant(target: string | null, folderId: string): boolean {
  if (!target) return false;
  return folderPath(target).some((f) => f.id === folderId);
}

/* ───────── folders ───────── */
export async function createFolder(parentId: string | null, name?: string) {
  const nm = name ?? (await promptDialog(t('newFolder'), '', t('folderName')));
  if (!nm?.trim()) return null;
  const f: Folder = { id: uid(), name: nm.trim(), parentId, createdAt: Date.now(), updatedAt: Date.now() };
  set((s) => ({ folders: [...s.folders, f] }));
  await tracked(DB.putFolder(f));
  return f;
}
export async function updateFolder(id: string, patch: Partial<Folder>) {
  const f = get().folders.find((x) => x.id === id);
  if (!f) return;
  const nf = { ...f, ...patch, updatedAt: Date.now() };
  set((s) => ({ folders: s.folders.map((x) => (x.id === id ? nf : x)) }));
  await tracked(DB.putFolder(nf));
}
export async function renameFolder(id: string) {
  const f = get().folders.find((x) => x.id === id);
  if (!f) return;
  const nm = await promptDialog(t('rename'), f.name);
  if (nm?.trim()) await updateFolder(id, { name: nm.trim() });
}
export async function moveFolder(id: string, parentId: string | null) {
  if (parentId === id || isDescendant(parentId, id)) {
    toast(t('cannotMoveIntoSelf'), 'error');
    return false;
  }
  await updateFolder(id, { parentId });
  return true;
}
export async function trashFolder(id: string) {
  await updateFolder(id, { trashedAt: Date.now() });
  toast(t('moveToTrash'), 'info', { label: t('undo'), run: () => void updateFolder(id, { trashedAt: null }) });
}

/* ───────── notebooks ───────── */
export function defaultCover(title = ''): CoverSpec {
  return { kind: 'preset', presetId: 'mist-1', title: { show: true, text: title ? undefined : undefined, font: 'serif', color: '#FFFFFF', position: 'top' } };
}

export function newPage(notebookId: string, paper: PaperSpec, title = ''): Page {
  const [w, h] = pageSize(paper.size, paper.orientation);
  return { id: uid(), notebookId, title, templateId: paper.templateId, w, h, objects: [], bookmarked: false, createdAt: Date.now(), updatedAt: Date.now(), rev: 1 };
}

export async function createNotebook(opts: { title: string; folderId: string | null; cover: CoverSpec; paper: PaperSpec; kind?: NotebookKind; pages?: Page[]; autoTitle?: boolean }) {
  const id = uid();
  const now = Date.now();
  const pages = opts.pages?.map((p) => ({ ...p, notebookId: id })) ?? [newPage(id, opts.paper)];
  const nb: Notebook = {
    id,
    kind: opts.kind ?? 'notebook',
    title: opts.title.trim() || t('untitled'),
    folderId: opts.folderId,
    cover: opts.cover,
    paper: opts.paper,
    pageOrder: pages.map((p) => p.id),
    tags: [],
    pinned: false,
    favorite: false,
    createdAt: now,
    updatedAt: now,
    openedAt: now,
    ...(opts.autoTitle ? { autoTitle: true } : {}),
  };
  await tracked(DB.createNotebookWithPages(nb, pages, pages.map((p) => ({ pageId: p.id, notebookId: id, text: pageSearchText(p) }))));
  set((s) => ({ notebooks: [...s.notebooks, nb] }));
  return nb;
}

export function getNotebook(id: string) {
  return get().notebooks.find((n) => n.id === id);
}

export async function updateNotebook(id: string, patch: Partial<Notebook>, touch = true) {
  const n = getNotebook(id);
  if (!n) return;
  const nn = { ...n, ...patch, ...(touch ? { updatedAt: Date.now() } : {}) };
  set((s) => ({ notebooks: s.notebooks.map((x) => (x.id === id ? nn : x)) }));
  await tracked(DB.putNotebook(nn));
  return nn;
}
/** Replace notebook in memory without writing (used after DB transaction). */
export function setNotebookLocal(nb: Notebook) {
  set((s) => ({ notebooks: s.notebooks.map((x) => (x.id === nb.id ? nb : x)) }));
}

export async function renameNotebook(id: string) {
  const n = getNotebook(id);
  if (!n) return;
  const nm = await promptDialog(t('rename'), n.title);
  if (nm?.trim()) await updateNotebook(id, { title: nm.trim() });
}

export async function editTags(id: string) {
  const n = getNotebook(id);
  if (!n) return;
  const v = await promptDialog(`${t('tags')} — ${t('tagsHint')}`, n.tags.join(', '));
  if (v === null) return;
  const tags = [...new Set(v.split(',').map((x) => x.trim()).filter(Boolean))];
  await updateNotebook(id, { tags });
}

export async function duplicateNotebook(id: string) {
  const n = getNotebook(id);
  if (!n || !(await ensureUnlocked(n))) return;
  const pages = await DB.getPages(n.id);
  const order = n.pageOrder.filter((pid) => pages.some((p) => p.id === pid));
  const newId = uid();
  const map = new Map<string, string>();
  const copies: Page[] = pages.map((p) => {
    const nid = uid();
    map.set(p.id, nid);
    // deep clone objects with fresh ids so edits are independent
    return { ...structuredClone(p), id: nid, notebookId: newId, rev: 1, objects: structuredClone(p.objects).map((o) => ({ ...o, id: uid() })) };
  });
  const now = Date.now();
  const nb: Notebook = {
    ...structuredClone(n),
    id: newId,
    title: `${n.title} ${t('copySuffix')}`,
    pageOrder: order.map((pid) => map.get(pid)!),
    pinned: false,
    createdAt: now,
    updatedAt: now,
    openedAt: now,
  };
  await tracked(DB.createNotebookWithPages(nb, copies, copies.map((p) => ({ pageId: p.id, notebookId: newId, text: pageSearchText(p) }))));
  set((s) => ({ notebooks: [...s.notebooks, nb] }));
  toast(t('duplicated'), 'success');
  return nb;
}

export async function trashNotebook(id: string) {
  await updateNotebook(id, { trashedAt: Date.now() }, false);
  closeTabsFor(id);
  toast(t('moveToTrash'), 'info', { label: t('undo'), run: () => void updateNotebook(id, { trashedAt: null }, false) });
}
export async function restoreNotebook(id: string) {
  const n = getNotebook(id);
  if (!n) return;
  // if its folder was purged or is trashed, restore to root
  const folderOk = !n.folderId || (get().folders.some((f) => f.id === n.folderId) && !isFolderTrashed(n.folderId));
  await updateNotebook(id, { trashedAt: null, folderId: folderOk ? n.folderId : null }, false);
  toast(t('restoredTo'), 'success');
}
export async function purgeNotebook(id: string) {
  const n = getNotebook(id);
  if (!n) return;
  await tracked(DB.purgeNotebook(n));
  set((s) => ({ notebooks: s.notebooks.filter((x) => x.id !== id) }));
  closeTabsFor(id);
}
export async function purgeFolder(id: string) {
  // purge folder subtree and notebooks inside
  const all = get().folders;
  const ids = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of all) if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) (ids.add(f.id), (grew = true));
  }
  for (const n of get().notebooks.filter((x) => x.folderId && ids.has(x.folderId))) await purgeNotebook(n.id);
  for (const fid of ids) await tracked(DB.deleteFolderRecord(fid));
  set((s) => ({ folders: s.folders.filter((f) => !ids.has(f.id)) }));
}
export async function emptyTrash() {
  if (!(await confirmDialog(t('emptyTrash'), t('confirmEmptyTrash'), { danger: true, okLabel: t('deleteForever') }))) return;
  for (const n of get().notebooks.filter((x) => x.trashedAt)) await purgeNotebook(n.id);
  for (const f of get().folders.filter((x) => x.trashedAt)) await purgeFolder(f.id);
}

export async function moveNotebook(id: string, folderId: string | null) {
  await updateNotebook(id, { folderId });
  const f = get().folders.find((x) => x.id === folderId);
  toast(t('movedTo', { name: f?.name ?? t('root') }), 'success');
}

/* ───────── tabs / editor ───────── */
export function openNotebook(id: string, pageId?: string, query?: string) {
  const target = getNotebook(id);
  if (isLockedNow(target)) {
    void ensureUnlocked(target).then((ok) => ok && openNotebook(id, pageId, query));
    return;
  }
  // Markdown has its own reader/editor in Ghi chú; the canvas editor cannot show it
  if (target?.kind === 'md') {
    void updateNotebook(id, { openedAt: Date.now() }, false);
    if (query) set({ jump: { notebookId: id, pageId: pageId ?? target.pageOrder[0] ?? '', query, nonce: Date.now() } });
    navigate({ name: 'notes', id });
    return;
  }
  const s = get().settings;
  const tabs = [...s.tabs];
  let idx = tabs.findIndex((x) => x.notebookId === id);
  if (idx < 0) {
    tabs.push({ notebookId: id, pageId });
    idx = tabs.length - 1;
  } else if (pageId) tabs[idx] = { ...tabs[idx], pageId };
  updateSettings({ tabs, activeTab: idx });
  if (pageId) set({ jump: { notebookId: id, pageId, query, nonce: Date.now() } });
  void updateNotebook(id, { openedAt: Date.now() }, false);
  navigate({ name: 'editor' });
}
export function updateTab(notebookId: string, patch: Partial<TabState>) {
  const s = get().settings;
  const tabs = s.tabs.map((x) => (x.notebookId === notebookId ? { ...x, ...patch } : x));
  // avoid churn: only write when something changed
  if (JSON.stringify(tabs) !== JSON.stringify(s.tabs)) updateSettings({ tabs });
}
export function closeTab(idx: number) {
  const s = get().settings;
  const tabs = s.tabs.filter((_, i) => i !== idx);
  const activeTab = Math.max(0, Math.min(s.activeTab > idx ? s.activeTab - 1 : s.activeTab, tabs.length - 1));
  updateSettings({ tabs, activeTab });
  if (tabs.length === 0 && get().route.name === 'editor') navigate({ name: 'library', folderId: null });
}
export function closeTabsFor(notebookId: string) {
  const s = get().settings;
  const idx = s.tabs.findIndex((x) => x.notebookId === notebookId);
  if (idx >= 0) closeTab(idx);
}

/* ───────── quick note ───────── */
export async function quickNote(initial?: (page: Page) => Page['objects']) {
  let qn = get().notebooks.find((n) => n.kind === 'quick' && !n.trashedAt);
  const paper: PaperSpec = { templateId: 'blank', size: 'A4', orientation: 'portrait' };
  if (!qn) {
    qn = await createNotebook({
      title: t('quickNotesBook'),
      folderId: null,
      kind: 'quick',
      paper,
      cover: { kind: 'preset', presetId: 'pinstripe-1', title: { show: true, font: 'sans', color: '#14244A', position: 'top' } },
      pages: [],
    });
  }
  const pages = await DB.getPages(qn.id);
  const page = newPage(qn.id, qn.paper, new Intl.DateTimeFormat(get().settings.lang, { dateStyle: 'medium', timeStyle: 'short' }).format(Date.now()));
  if (initial) page.objects = initial(page);
  const nb = { ...qn, pageOrder: [...qn.pageOrder.filter((id) => pages.some((p) => p.id === id)), page.id], updatedAt: Date.now() };
  await tracked(DB.writePagesAndNotebook(nb, [page]));
  setNotebookLocal(nb);
  set({ createMenuOpen: false });
  openNotebook(nb.id, page.id);
  return { nb, page };
}

/* ───────── first run sample content ───────── */
export async function seedLibrary() {
  const lang = get().settings.lang;
  const folderNames: Record<Lang, string[]> = { vi: ['Công việc', 'Học tập'], en: ['Work', 'Study'], ko: ['업무', '공부'] };
  for (const nm of folderNames[lang]) await createFolder(null, nm);
  const names: Record<Lang, string[]> = {
    vi: ['Dự án', 'Ý tưởng', 'Nghiên cứu', 'Cá nhân'],
    en: ['Projects', 'Ideas', 'Research', 'Personal'],
    ko: ['프로젝트', '아이디어', '리서치', '개인'],
  };
  const covers: [string, string, string][] = [
    ['fern-1', 'FORM', 'BOTANICAL\nSTUDIES\nVOL. 01'],
    ['bauhaus-1', 'IDEA', 'BAUHAUS\nSTUDIES\n1923 — 1933'],
    ['arch-1', 'STUDIO', 'ARCHITECTURE\nMUSEUM\nRESEARCH'],
    ['glass-1', 'NOTES', 'MATERIALS\nLIGHT\nLAYERS'],
  ];
  const { getPreset } = await import('./covers');
  const { samplePage } = await import('./sample');
  // newest first in 'date modified' order: create in reverse so FORM (Dự án) leads
  for (let i = 3; i >= 0; i--) {
    const [presetId, label, sub] = covers[i];
    await new Promise((r) => setTimeout(r, 3));
    const p = getPreset(presetId)!;
    const paper: PaperSpec = { templateId: i === 0 ? 'dots-5' : i === 1 ? 'grid-5' : i === 2 ? 'cornell' : 'lined-college', size: 'A4', orientation: 'portrait' };
    const pages = i === 0 ? samplePage(paper, lang) : undefined;
    await createNotebook({
      title: names[lang][i],
      folderId: null,
      cover: { kind: 'preset', presetId, title: { show: true, text: label, subtitle: sub, font: i === 1 ? 'sans' : 'serif', color: p.ink, position: 'top' } },
      paper,
      pages,
    });
  }
}
