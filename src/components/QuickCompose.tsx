/**
 * Quick text capture. Opens straight into a text box (keyboard up on phones), the first line
 * becomes the title, and saving files it as a "Văn bản" note in the library. The draft is kept
 * on the device while typing, so closing the sheet or the app loses nothing.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createNotebook, newPage, openNotebook, quickNote, toast, useApp, useT } from '../lib/store';
import { textToBlocks, newBlock } from '../lib/doc';
import { IcClose, IcPen } from './Icons';

const DRAFT_KEY = 'kimnotes.quickDraft';
const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform);

export function openCompose() {
  if (useApp.getState().studio) return;
  useApp.setState({ composeOpen: true, createMenuOpen: false });
}

/** Split typed text into a title (first non-empty line) and the body. */
export function splitNote(text: string) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const first = lines.findIndex((l) => l.trim());
  if (first < 0) return { title: '', body: '' };
  const title = lines[first].trim().replace(/^#{1,3}\s+/, '').replace(/^[-*•]\s+(\[[ x]\]\s+)?/i, '').slice(0, 120);
  return { title, body: lines.slice(first + 1).join('\n') };
}

export async function saveQuickText(text: string, folderId: string | null) {
  const { title, body } = splitNote(text);
  if (!title) return null;
  const blocks = textToBlocks(body);
  const paper = { templateId: 'blank', size: 'A4', orientation: 'portrait' } as const;
  const nb = await createNotebook({
    title,
    folderId,
    kind: 'doc',
    paper,
    cover: { kind: 'preset', presetId: 'ledger-3', title: { show: true, font: 'serif', color: '#14203A', position: 'center' } },
    // createNotebook re-homes the page onto the new notebook's id
    pages: [{ ...newPage('', paper), doc: blocks.length ? blocks : [newBlock('p')] }],
  });
  return nb;
}

export function QuickCompose() {
  const t = useT();
  const route = useApp((s) => s.route);
  const [text, setText] = useState(() => localStorage.getItem(DRAFT_KEY) ?? '');
  const [busy, setBusy] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const folderId = route.name === 'library' ? (route.folderId ?? null) : null;

  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  useEffect(() => {
    if (text) localStorage.setItem(DRAFT_KEY, text);
    else localStorage.removeItem(DRAFT_KEY);
  }, [text]);

  const close = () => useApp.setState({ composeOpen: false });
  const save = async (open: boolean) => {
    if (busy) return;
    if (!splitNote(text).title) return close();
    setBusy(true);
    try {
      const nb = await saveQuickText(text, folderId);
      setText('');
      localStorage.removeItem(DRAFT_KEY);
      close();
      if (!nb) return;
      if (open) openNotebook(nb.id);
      else toast(t('quickSaved', { title: nb.title }), 'success', { label: t('open'), run: () => openNotebook(nb.id) });
    } catch (e) {
      toast(`${t('saveError')}: ${(e as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void save(e.shiftKey);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };
  const handwriting = () => {
    close();
    void quickNote();
  };

  return (
    <div className="compose-scrim" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <section className="compose" role="dialog" aria-modal="true" aria-label={t('quickNote')} data-testid="compose">
        <header className="compose-top">
          <button className="btn btn-ghost btn-icon" onClick={close} aria-label={t('close')}>
            <IcClose size={20} />
          </button>
          <strong>{t('quickNote')}</strong>
          <button className="btn btn-primary" onClick={() => void save(false)} disabled={busy} data-testid="compose-save">
            {t('save')}
          </button>
        </header>
        <textarea
          ref={ta}
          className="compose-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          placeholder={t('composePh')}
          aria-label={t('quickNote')}
          spellCheck
          autoCapitalize="sentences"
          enterKeyHint="enter"
        />
        <footer className="compose-foot">
          <span className="muted">{t('composeHint', { key: isMac ? '⌘↵' : 'Ctrl+Enter' })}</span>
          <button className="btn btn-sm btn-ghost" onClick={handwriting}>
            <IcPen size={16} /> {t('composeHandwrite')}
          </button>
        </footer>
      </section>
    </div>
  );
}
