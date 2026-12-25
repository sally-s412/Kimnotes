// A quick-note draft for the document editor: same interface as an open notebook, but it
// lives only in memory (and in the device draft) until the person files it.
import { newBlock } from '../lib/doc';
import { newPage } from '../lib/store';
import type { DocBlock, Notebook, Page } from '../lib/types';
import type { DocLike } from './session';

const PAPER = { templateId: 'blank', size: 'A4', orientation: 'portrait' } as const;

export class DraftSession implements DocLike {
  readonly draft = true;
  pages = new Map<string, Page>();
  version = 0;
  private pageId: string;
  private undoStack: { before: DocBlock[]; after: DocBlock[] }[] = [];
  private redoStack: { before: DocBlock[]; after: DocBlock[] }[] = [];
  private listeners = new Set<() => void>();
  private nb: Notebook;
  /** called after every change (the host debounces writing the device draft) */
  onChange: (blocks: DocBlock[]) => void = () => {};

  constructor(blocks: DocBlock[] | null, title = '') {
    const page = { ...newPage('draft', PAPER), doc: blocks?.length ? blocks : [newBlock('p')] };
    this.pageId = page.id;
    this.pages.set(page.id, page);
    const now = Date.now();
    this.nb = {
      id: 'draft',
      kind: 'doc',
      title,
      folderId: null,
      cover: { kind: 'preset', presetId: 'ledger-3', title: { show: false, font: 'serif', color: '#000', position: 'center' } },
      paper: PAPER,
      pageOrder: [page.id],
      tags: [],
      pinned: false,
      favorite: false,
      createdAt: now,
      updatedAt: now,
      openedAt: now,
      autoTitle: true,
    };
  }

  get notebook() {
    return this.nb;
  }
  get blocks(): DocBlock[] {
    return this.pages.get(this.pageId)?.doc ?? [];
  }
  order() {
    return [this.pageId];
  }
  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }

  setDoc(pageId: string, doc: DocBlock[], before?: DocBlock[]) {
    const p = this.pages.get(pageId);
    if (!p) return;
    if (before && before !== doc) {
      this.undoStack.push({ before, after: doc });
      if (this.undoStack.length > 300) this.undoStack.shift();
      this.redoStack = [];
    }
    this.pages.set(pageId, { ...p, doc });
    this.emit();
    this.onChange(doc);
  }
  undo() {
    const c = this.undoStack.pop();
    if (!c) return;
    this.redoStack.push(c);
    this.replace(c.before);
  }
  redo() {
    const c = this.redoStack.pop();
    if (!c) return;
    this.undoStack.push(c);
    this.replace(c.after);
  }
  private replace(doc: DocBlock[]) {
    const p = this.pages.get(this.pageId)!;
    this.pages.set(this.pageId, { ...p, doc });
    this.emit();
    this.onChange(doc);
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private emit() {
    this.version++;
    for (const l of this.listeners) l();
  }
}
