/**
 * Quick note sheet. One tap (or ⌥N) puts the caret in the note: no title field, folder or
 * paper to pick. The first line becomes the title in lists; the content is kept whole.
 *
 * Lifecycle: an empty sheet closed is discarded. With text, a device draft (per account) is
 * written 300 ms after typing stops and at once on blur / app hidden / close, so an abrupt
 * exit can be continued. Closing normally, "Xong" or Mod+Enter files the note exactly once;
 * the draft is removed only after the note is written. A failed write keeps everything and
 * says "Chưa lưu · Thử lại".
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { openNotebook, quickNote, toast, useApp, useT, navigate } from '../lib/store';
import { docToText } from '../lib/doc';
import { clearDraft, loadDraft, writeDraft, draftOwner } from '../lib/drafts';
import { createNoteFromBlocks, hasContent, typedTextToBlocks } from '../lib/notes';
import { restoreFocus } from '../lib/compose';
import { filterFolder, useNotesUi } from '../lib/notesUi';
import { showMenu } from '../lib/ui';
import { DocEditor } from '../editor/DocEditor';
import { DraftSession } from '../editor/draftSession';
import type { DocBlock } from '../lib/types';
import { IcCopy, IcMore, IcNotes, IcPen } from './Icons';

export { openCompose } from '../lib/compose';

const DRAFT_DELAY = 300;
const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform);

/** Split typed text into a title (first non-empty line, whole) and the rest. */
export function splitNote(text: string) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const first = lines.findIndex((l) => l.trim());
  if (first < 0) return { title: '', body: '' };
  return { title: lines[first].trim(), body: lines.slice(first + 1).join('\n') };
}

/** File typed text as a note. Every line is kept, the first one too. */
export async function saveQuickText(text: string, folderId: string | null) {
  if (!splitNote(text).title) return null;
  return createNoteFromBlocks(typedTextToBlocks(text), folderId);
}

type DraftState = 'empty' | 'draft' | 'saving' | 'unsaved';

function useVisualViewport() {
  // phones: keep the sheet (and its toolbar) above the on-screen keyboard
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const apply = () => {
      root.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
      root.style.setProperty('--vvtop', `${Math.round(vv.offsetTop)}px`);
    };
    apply();
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);
    return () => {
      vv.removeEventListener('resize', apply);
      vv.removeEventListener('scroll', apply);
      root.style.removeProperty('--vvh');
      root.style.removeProperty('--vvtop');
    };
  }, []);
}

export function QuickCompose() {
  const t = useT();
  const route = useApp((s) => s.route);
  const notesFilter = useNotesUi((s) => s.filter);
  const folderId = route.name === 'library' ? (route.folderId ?? null) : route.name === 'notes' ? filterFolder(notesFilter) : null;
  const owner = useMemo(() => draftOwner(), []);
  const session = useMemo(() => new DraftSession(loadDraft('new')?.blocks ?? null), []);
  const [state, setState] = useState<DraftState>(() => (hasContent(session.blocks) ? 'draft' : 'empty'));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const done = useRef(false);
  const panel = useRef<HTMLElement>(null);
  useVisualViewport();

  /** Write the device draft now. False when storage refused it. */
  const flushDraft = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (done.current) return true;
    const blocks = session.blocks;
    try {
      if (hasContent(blocks)) writeDraft({ v: 1, blocks, folderId, updatedAt: Date.now() }, 'new', owner);
      else clearDraft('new', owner);
      return true;
    } catch {
      setState('unsaved');
      return false;
    }
  }, [session, folderId, owner]);

  useEffect(() => {
    session.onChange = (blocks) => {
      setState((s) => (s === 'saving' ? s : hasContent(blocks) ? 'draft' : 'empty'));
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flushDraft, DRAFT_DELAY);
    };
    const onHide = () => document.visibilityState === 'hidden' && flushDraft();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flushDraft);
    return () => {
      session.onChange = () => {};
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flushDraft);
      flushDraft();
    };
  }, [session, flushDraft]);

  const hide = () => {
    useApp.setState({ composeOpen: false });
    restoreFocus();
  };

  /** Close: empty → discard; otherwise file it once. */
  const finish = async (open: boolean) => {
    if (done.current || state === 'saving') return;
    const blocks = session.blocks;
    if (!hasContent(blocks)) {
      done.current = true;
      clearDraft('new', owner);
      hide();
      return;
    }
    if (!flushDraft()) {
      // the draft could not be kept on the device either: still try the library write
    }
    setState('saving');
    try {
      const nb = await createNoteFromBlocks(blocks as DocBlock[], folderId);
      done.current = true;
      clearDraft('new', owner);
      hide();
      useNotesUi.setState({ flashId: nb.id });
      if (open) {
        if (route.name === 'notes') navigate({ name: 'notes', id: nb.id });
        else openNotebook(nb.id);
      } else
        toast(t('quickSaved', { title: nb.title }), 'success', {
          label: t('open'),
          run: () => (useApp.getState().route.name === 'notes' ? navigate({ name: 'notes', id: nb.id }) : openNotebook(nb.id)),
        }, 'compose-saved');
    } catch (e) {
      console.error(e);
      setState('unsaved');
    }
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(docToText(session.blocks));
      toast(t('copied'), 'success');
    } catch {
      toast(t('copyFailed'), 'error');
    }
  };

  const handwriting = () => {
    flushDraft();
    useApp.setState({ composeOpen: false });
    void quickNote();
  };

  const onHostKey = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void finish(e.shiftKey);
      return true;
    }
    return false;
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape' && !document.querySelector('.menu, .backdrop')) {
        e.preventDefault();
        void finish(false);
      } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && panel.current?.contains(document.activeElement)) {
        e.preventDefault();
        void finish(e.shiftKey);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const status =
    state === 'unsaved' ? null : state === 'saving' ? t('saving') : state === 'draft' ? t('composeDraftKept') : t('composeNew');

  return (
    <section
      ref={panel}
      className="compose"
      role="dialog"
      aria-modal="false"
      aria-label={t('quickNote')}
      data-testid="compose"
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && flushDraft()}
    >
      <header className="compose-top">
        <div className="compose-heading">
          <strong>{t('composeNew')}</strong>
          {state === 'unsaved' ? (
            <span className="compose-status bad" role="alert">
              {t('noteUnsaved')} ·{' '}
              <button className="link-btn" onClick={() => void finish(false)}>{t('retry')}</button>
              {' · '}
              <button className="link-btn" onClick={() => void copyText()}>
                <IcCopy size={13} /> {t('copyText')}
              </button>
            </span>
          ) : (
            <span className="compose-status" aria-live="polite">{status}</span>
          )}
        </div>
        <button
          className="icon-btn"
          aria-label={t('more')}
          aria-haspopup="menu"
          onClick={(e) =>
            showMenu(e.currentTarget, [
              { label: t('composeSaveOpen'), icon: <IcNotes size={18} />, kbd: isMac ? '⌘⇧↵' : 'Ctrl+Shift+Enter', onClick: () => void finish(true) },
              { label: t('composeHandwrite'), icon: <IcPen size={18} />, onClick: handwriting },
              { label: t('copyText'), icon: <IcCopy size={18} />, onClick: () => void copyText() },
            ])
          }
        >
          <IcMore size={20} />
        </button>
        <button className="btn btn-primary compose-done" onClick={() => void finish(false)} disabled={state === 'saving'} data-testid="compose-save">
          {t('done')}
        </button>
      </header>
      <div className="compose-body">
        <DocEditor session={session} readOnly={false} showOutline={false} variant="note" autoFocus onHostKey={onHostKey} />
      </div>
      <footer className="compose-foot">
        <span className="muted">{t('composeHint2', { key: isMac ? '⌘↵' : 'Ctrl+Enter' })}</span>
        <button className="btn btn-sm btn-ghost" onClick={handwriting}>
          <IcPen size={16} /> {t('composeHandwrite')}
        </button>
      </footer>
    </section>
  );
}
