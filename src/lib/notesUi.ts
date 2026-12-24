// View state of Ghi chú that survives leaving and coming back: filter, query, scroll.
import { create } from 'zustand';

export type NotesFilter = 'all' | 'pinned' | 'md' | { folder: string | null };

interface NotesUi {
  q: string;
  filter: NotesFilter;
  scrollTop: number;
  /** last note the list showed as selected (desktop) */
  lastId: string | null;
  /** the note just created from the quick-note sheet, highlighted once */
  flashId: string | null;
}

export const useNotesUi = create<NotesUi>(() => ({ q: '', filter: 'all', scrollTop: 0, lastId: null, flashId: null }));

export function filterFolder(f: NotesFilter): string | null {
  return typeof f === 'object' ? f.folder : null;
}
