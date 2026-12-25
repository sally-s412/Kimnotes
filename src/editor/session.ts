// A DocSession holds one open notebook: its pages, undo/redo history and the
// persistence queue. React components subscribe via `useSessionVersion`.
import { useSyncExternalStore } from 'react';
import * as DB from '../lib/db';
import { getNotebook, newPage, setNotebookLocal, t, toast, tracked, useApp } from '../lib/store';
import { pageSearchText, uid } from '../lib/text';
import { transformObj } from './geometry';
import type { DocBlock, Notebook, Page, PageObject } from '../lib/types';

type Cmd =
  | { kind: 'objects'; pageId: string; before: PageObject[]; after: PageObject[] }
  | { kind: 'doc'; pageId: string; before: DocBlock[]; after: DocBlock[] }
  | { kind: 'structure'; beforeOrder: string[]; afterOrder: string[]; before: Page[]; after: Page[]; label?: string };

const SAVE_DELAY = 450;
const NOTE_SAVE_DELAY = 300;
const tabId = uid();
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('kimnotes') : null;

export class DocSession {
  notebookId: string;
  pages = new Map<string, Page>();
  private baseRev = new Map<string, number>();
  private undoStack: Cmd[] = [];
  private redoStack: Cmd[] = [];
  private dirty = new Set<string>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private listeners = new Set<() => void>();
  version = 0;
  loaded = false;
  error: string | null = null;

  constructor(id: string) {
    this.notebookId = id;
  }

  get notebook(): Notebook {
    return getNotebook(this.notebookId)!;
  }

  async load() {
    const pages = await DB.getPages(this.notebookId);
    for (const p of pages) {
      this.pages.set(p.id, p);
      this.baseRev.set(p.id, p.rev ?? 1);
    }
    // repair: pages that exist but are missing from order (e.g. crash mid-write)
    const nb = this.notebook;
    const missing = pages.filter((p) => !p.trashedAt && !nb.pageOrder.includes(p.id)).sort((a, b) => a.createdAt - b.createdAt);
    const order = nb.pageOrder.filter((id) => this.pages.has(id) && !this.pages.get(id)!.trashedAt);
    if (missing.length || order.length !== nb.pageOrder.length) {
      await this.writeOrder([...order, ...missing.map((p) => p.id)]);
    }
    if (this.order().length === 0) {
      const p = newPage(this.notebookId, nb.paper, '');
      this.pages.set(p.id, p);
      this.baseRev.set(p.id, p.rev);
      await tracked(DB.writePagesAndNotebook({ ...this.notebook, pageOrder: [p.id] }, [p]));
      setNotebookLocal({ ...this.notebook, pageOrder: [p.id] });
    }
    this.loaded = true;
    this.emit();
  }

  /** Reload pages from DB (e.g. another tab saved, or paper replaced). Keeps unsaved local edits. */
  async refresh(pageIds?: string[]) {
    const pages = await DB.getPages(this.notebookId);
    for (const p of pages) {
      if (pageIds && !pageIds.includes(p.id)) continue;
      if (this.dirty.has(p.id)) continue;
      const cur = this.pages.get(p.id);
      if (!cur || cur.rev !== p.rev) {
        this.pages.set(p.id, p);
        this.baseRev.set(p.id, p.rev);
      }
    }
    this.emit();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  emit() {
    this.version++;
    for (const l of this.listeners) l();
  }

  order(): string[] {
    return this.notebook?.pageOrder.filter((id) => this.pages.has(id)) ?? [];
  }
  orderedPages(): Page[] {
    return this.order().map((id) => this.pages.get(id)!);
  }
  trashedPages(): Page[] {
    const order = new Set(this.order());
    return [...this.pages.values()].filter((p) => p.trashedAt && !order.has(p.id)).sort((a, b) => (b.trashedAt ?? 0) - (a.trashedAt ?? 0));
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }

  /* ───────── object edits ───────── */
  setObjects(pageId: string, objects: PageObject[], record = true) {
    const p = this.pages.get(pageId);
    if (!p) return;
    if (record) {
      this.undoStack.push({ kind: 'objects', pageId, before: p.objects, after: objects });
      if (this.undoStack.length > 300) this.undoStack.shift();
      this.redoStack = [];
    }
    this.pages.set(pageId, { ...p, objects, updatedAt: Date.now() });
    this.markDirty(pageId);
  }
  /** Record one undo step from an explicit earlier snapshot (used by text editing). */
  commitObjects(pageId: string, before: PageObject[], after: PageObject[]) {
    const p = this.pages.get(pageId);
    if (!p) return;
    this.undoStack.push({ kind: 'objects', pageId, before, after });
    this.redoStack = [];
    this.pages.set(pageId, { ...p, objects: after, updatedAt: Date.now() });
    this.markDirty(pageId);
  }
  /* ───────── Markdown source ───────── */
  /** Replace the Markdown source of a page. Undo is the text field's own history. */
  setMd(pageId: string, text: string) {
    const p = this.pages.get(pageId);
    if (!p || !p.md || p.md.text === text) return;
    this.pages.set(pageId, { ...p, md: { ...p.md, text }, updatedAt: Date.now() });
    this.markDirty(pageId);
  }
  /* ───────── long-form document edits ───────── */
  /** Update document blocks. With `before`, records one undo step from that snapshot. */
  setDoc(pageId: string, doc: DocBlock[], before?: DocBlock[]) {
    const p = this.pages.get(pageId);
    if (!p) return;
    if (before && before !== doc) {
      this.undoStack.push({ kind: 'doc', pageId, before, after: doc });
      if (this.undoStack.length > 300) this.undoStack.shift();
      this.redoStack = [];
    }
    this.pages.set(pageId, { ...p, doc, updatedAt: Date.now() });
    this.markDirty(pageId);
  }
  /**
   * Grow a whiteboard towards the top/left: move every object (and the undo
   * history of this page) by (dx,dy) so undo keeps working in the new frame.
   */
  shiftPage(pageId: string, dx: number, dy: number, w: number, h: number) {
    const p = this.pages.get(pageId);
    if (!p) return;
    const memo = new Map<PageObject[], PageObject[]>();
    const mv = (a: PageObject[]) => {
      let r = memo.get(a);
      if (!r) memo.set(a, (r = a.map((o) => transformObj(o, dx, dy))));
      return r;
    };
    for (const c of [...this.undoStack, ...this.redoStack]) {
      if (c.kind === 'objects' && c.pageId === pageId) {
        c.before = mv(c.before);
        c.after = mv(c.after);
      }
    }
    this.pages.set(pageId, { ...p, objects: mv(p.objects), w, h });
    this.markDirty(pageId);
  }
  /** Resize page (whiteboard growth) without an undo step. */
  resizePage(pageId: string, w: number, h: number) {
    const p = this.pages.get(pageId);
    if (!p) return;
    this.pages.set(pageId, { ...p, w, h });
    this.markDirty(pageId);
  }

  undo() {
    const c = this.undoStack.pop();
    if (!c) return;
    this.apply(c, true);
    this.redoStack.push(c);
  }
  redo() {
    const c = this.redoStack.pop();
    if (!c) return;
    this.apply(c, false);
    this.undoStack.push(c);
  }
  private apply(c: Cmd, reverse: boolean) {
    if (c.kind === 'doc') {
      const p = this.pages.get(c.pageId);
      if (!p) return;
      this.pages.set(c.pageId, { ...p, doc: reverse ? c.before : c.after, updatedAt: Date.now() });
      this.markDirty(c.pageId);
    } else if (c.kind === 'objects') {
      const p = this.pages.get(c.pageId);
      if (!p) return;
      this.pages.set(c.pageId, { ...p, objects: reverse ? c.before : c.after, updatedAt: Date.now() });
      this.markDirty(c.pageId);
    } else {
      const pages = reverse ? c.before : c.after;
      for (const pg of pages) {
        // structure undo only touches page metadata; ink edits have their own history
        const cur = this.pages.get(pg.id);
        this.pages.set(pg.id, { ...pg, objects: cur ? cur.objects : pg.objects, doc: cur ? cur.doc : pg.doc, rev: cur?.rev ?? pg.rev });
        this.dirty.add(pg.id);
      }
      void this.writeOrder(reverse ? c.beforeOrder : c.afterOrder);
      this.scheduleSave();
      this.emit();
    }
  }

  /* ───────── structure edits ───────── */
  private structure(afterOrder: string[], changed: Page[], label?: string) {
    const beforeOrder = this.order();
    const before = changed.map((p) => this.pages.get(p.id)).filter(Boolean) as Page[];
    // new pages have no "before": mark them trashed in the before-state so undo hides them
    const beforeFull = changed.map((p) => before.find((b) => b.id === p.id) ?? { ...p, trashedAt: Date.now() });
    this.undoStack.push({ kind: 'structure', beforeOrder, afterOrder, before: beforeFull, after: changed, label });
    this.redoStack = [];
    for (const p of changed) {
      this.pages.set(p.id, p);
      if (!this.baseRev.has(p.id)) this.baseRev.set(p.id, p.rev);
      this.dirty.add(p.id);
    }
    void this.writeOrder(afterOrder);
    this.scheduleSave();
    this.emit();
  }

  addPage(afterId?: string, templateId?: string): Page {
    const nb = this.notebook;
    const order = this.order();
    const ref = afterId ? this.pages.get(afterId) : undefined;
    const p = newPage(this.notebookId, { ...nb.paper, templateId: templateId ?? nb.paper.templateId });
    if (nb.kind === 'pdf' && ref) {
      p.w = ref.w;
      p.h = ref.h;
    }
    const at = afterId ? order.indexOf(afterId) + 1 : order.length;
    const next = [...order];
    next.splice(at, 0, p.id);
    this.structure(next, [p]);
    return p;
  }

  duplicatePage(id: string): Page | null {
    const src = this.pages.get(id);
    if (!src) return null;
    const copy: Page = {
      ...structuredClone(src),
      id: uid(),
      rev: 1,
      bookmarked: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      objects: structuredClone(src.objects).map((o) => ({ ...o, id: uid() })),
      title: src.title ? `${src.title} ${t('copySuffix')}` : '',
    };
    const order = this.order();
    const next = [...order];
    next.splice(order.indexOf(id) + 1, 0, copy.id);
    this.structure(next, [copy]);
    return copy;
  }

  deletePage(id: string) {
    const p = this.pages.get(id);
    if (!p) return;
    const order = this.order().filter((x) => x !== id);
    if (order.length === 0) {
      // keep at least one page
      const np = newPage(this.notebookId, this.notebook.paper);
      this.structure([np.id], [{ ...p, trashedAt: Date.now() }, np]);
      return;
    }
    this.structure(order, [{ ...p, trashedAt: Date.now() }]);
  }

  restorePage(id: string) {
    const p = this.pages.get(id);
    if (!p) return;
    this.structure([...this.order(), id], [{ ...p, trashedAt: null }]);
  }

  movePage(id: string, toIndex: number) {
    const order = this.order().filter((x) => x !== id);
    order.splice(Math.max(0, Math.min(order.length, toIndex)), 0, id);
    this.structure(order, []);
  }

  updatePageMeta(id: string, patch: Partial<Pick<Page, 'title' | 'bookmarked' | 'templateId'>>) {
    const p = this.pages.get(id);
    if (!p) return;
    this.structure(this.order(), [{ ...p, ...patch, updatedAt: Date.now() }]);
  }

  /** Move a page to another notebook (keeps ink + background). */
  async movePageTo(id: string, targetNotebookId: string) {
    const p = this.pages.get(id);
    const target = getNotebook(targetNotebookId);
    if (!p || !target) return;
    await this.flush();
    const moved: Page = { ...p, notebookId: targetNotebookId, rev: (p.rev ?? 1) + 1, updatedAt: Date.now() };
    const targetOrder = [...target.pageOrder, moved.id];
    const myOrder = this.order().filter((x) => x !== id);
    const keep = myOrder.length ? null : newPage(this.notebookId, this.notebook.paper);
    const d = await DB.db();
    const tx = d.transaction(['pages', 'notebooks', 'pageText'], 'readwrite');
    await Promise.all([
      tx.objectStore('pages').put(moved),
      tx.objectStore('pageText').put({ pageId: moved.id, notebookId: targetNotebookId, text: pageSearchText(moved) }),
      tx.objectStore('notebooks').put({ ...target, pageOrder: targetOrder, updatedAt: Date.now() }),
      tx.objectStore('notebooks').put({ ...this.notebook, pageOrder: keep ? [keep.id] : myOrder, updatedAt: Date.now() }),
      ...(keep ? [tx.objectStore('pages').put(keep)] : []),
      tx.done,
    ]);
    setNotebookLocal({ ...target, pageOrder: targetOrder, updatedAt: Date.now() });
    setNotebookLocal({ ...this.notebook, pageOrder: keep ? [keep.id] : myOrder, updatedAt: Date.now() });
    this.pages.delete(id);
    if (keep) this.pages.set(keep.id, keep);
    // drop history entries that reference the moved page
    this.undoStack = this.undoStack.filter((c) => (c.kind === 'objects' ? c.pageId !== id : !c.after.some((x) => x.id === id)));
    this.redoStack = [];
    sessions.get(targetNotebookId)?.refresh();
    this.emit();
  }

  private async writeOrder(order: string[]) {
    const nb = { ...this.notebook, pageOrder: order, updatedAt: Date.now() };
    setNotebookLocal(nb);
    this.chain = this.chain.then(() => tracked(DB.putNotebook(nb))).catch((e) => this.fail(e));
    await this.chain;
  }

  /* ───────── persistence ───────── */
  private markDirty(pageId: string) {
    this.dirty.add(pageId);
    this.scheduleSave();
    this.emit();
  }
  private scheduleSave() {
    useApp.setState({ save: 'saving' });
    if (this.saveTimer) clearTimeout(this.saveTimer);
    // notes save sooner: typing there is the whole content
    const kind = this.notebook?.kind;
    this.saveTimer = setTimeout(() => void this.flush(), kind === 'doc' || kind === 'md' ? NOTE_SAVE_DELAY : SAVE_DELAY);
  }

  private fail(e: unknown) {
    const err = e as DOMException;
    this.error = err?.name === 'QuotaExceededError' ? t('storageFull') : String(err?.message ?? e);
    useApp.setState({ save: 'error', saveError: this.error });
  }

  /** Write every dirty page now. Safe to call repeatedly (serialized). */
  flush(): Promise<void> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    const ids = [...this.dirty];
    if (!ids.length) return this.chain.then(() => undefined);
    this.dirty.clear();
    const run = async () => {
      for (const id of ids) {
        const page = this.pages.get(id);
        if (!page) continue;
        try {
          const res = await tracked(DB.savePageSafe(page, this.baseRev.get(id) ?? page.rev, pageSearchText(page), t('conflictTitle', { title: page.title || `${t('page')} ${this.order().indexOf(id) + 1}` })));
          this.baseRev.set(id, res.page.rev);
          if (res.conflict) {
            // keep the other version as the page, ours as a copy right after it
            this.pages.set(id, res.page);
            this.pages.set(res.conflict.id, res.conflict);
            this.baseRev.set(res.conflict.id, res.conflict.rev);
            const nb = await DB.db().then((d) => d.get('notebooks', this.notebookId));
            if (nb) setNotebookLocal(nb);
            toast(t('conflictNotice'), 'info');
            this.emit();
          } else {
            const cur = this.pages.get(id);
            if (cur) this.pages.set(id, { ...cur, rev: res.page.rev });
          }
          channel?.postMessage({ type: 'page-saved', tab: tabId, notebookId: this.notebookId, pageId: id, rev: res.page.rev });
        } catch (e) {
          this.dirty.add(id); // keep for retry
          this.fail(e);
        }
      }
      if (!this.error) await tracked(DB.putNotebook({ ...this.notebook, updatedAt: Date.now() })).catch((e) => this.fail(e));
    };
    this.chain = this.chain.then(run, run);
    return this.chain.then(() => undefined);
  }

  retry() {
    this.error = null;
    for (const id of this.pages.keys()) this.dirty.add(id);
    return this.flush();
  }
  hasUnsaved() {
    return this.dirty.size > 0 || !!this.saveTimer;
  }
}

/* ───────── registry ───────── */
export const sessions = new Map<string, DocSession>();

export function getSession(id: string): DocSession {
  let s = sessions.get(id);
  if (!s) {
    s = new DocSession(id);
    sessions.set(id, s);
    void s.load().catch((e) => {
      s!.error = String(e);
      s!.emit();
    });
  }
  return s;
}

/** What the document editor needs from a session: an open notebook or an unsaved draft. */
export interface DocLike {
  pages: Map<string, Page>;
  readonly notebook: Notebook;
  /** true for a quick-note draft that is not in the library yet */
  readonly draft?: boolean;
  order(): string[];
  setDoc(pageId: string, doc: DocBlock[], before?: DocBlock[]): void;
  undo(): void;
  redo(): void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  subscribe(fn: () => void): () => void;
  version: number;
}

export function useSessionVersion(s: DocLike | null) {
  return useSyncExternalStore(
    (fn) => (s ? s.subscribe(fn) : () => {}),
    () => (s ? s.version : 0),
  );
}

export function flushAll() {
  return Promise.all([...sessions.values()].map((s) => s.flush()));
}

export function retryAll() {
  useApp.setState({ save: 'saving', saveError: undefined });
  return Promise.all([...sessions.values()].map((s) => s.retry()));
}

// cross-tab updates: reload pages another tab saved (when we have no local edits)
channel?.addEventListener('message', (e: MessageEvent) => {
  const m = e.data;
  if (m?.type === 'page-saved' && m.tab !== tabId) {
    const s = sessions.get(m.notebookId);
    void s?.refresh([m.pageId]);
    void DB.db()
      .then((d) => d.get('notebooks', m.notebookId))
      .then((nb) => nb && setNotebookLocal(nb));
  }
});

window.addEventListener('kim:pages-changed', ((e: CustomEvent) => {
  void sessions.get(e.detail.notebookId)?.refresh();
}) as EventListener);

// flush on hide / close so nothing is lost when switching apps
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void flushAll();
});
window.addEventListener('pagehide', () => void flushAll());
window.addEventListener('beforeunload', (e) => {
  if ([...sessions.values()].some((s) => s.hasUnsaved())) {
    void flushAll();
    e.preventDefault();
  }
});
