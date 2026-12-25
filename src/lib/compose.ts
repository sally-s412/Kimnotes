// Opening the quick-note sheet. Kept apart from the sheet itself so the main bundle stays
// small: the sheet (and the document editor it uses) loads in the background after start.
import { useApp } from './store';
import { useLock } from './lock';

let returnFocus: HTMLElement | null = null;

/** One tap or ⌥N: the caret lands in the note. Not while a cover studio or PIN prompt is open. */
export function openCompose() {
  const s = useApp.getState();
  if (s.studio || s.composeOpen || useLock.getState().req) return;
  const el = document.activeElement;
  returnFocus = el instanceof HTMLElement && el !== document.body ? el : null;
  useApp.setState({ composeOpen: true, createMenuOpen: false });
}

/** Put focus back where it was before the sheet opened (the PDF, the list, the button). */
export function restoreFocus() {
  const el = returnFocus;
  returnFocus = null;
  if (el && el.isConnected) el.focus({ preventScroll: true });
}

let preload: Promise<unknown> | null = null;
export function preloadCompose() {
  preload ??= import('../components/QuickCompose');
  return preload;
}
