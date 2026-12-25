// Reading an outside .md file: straight into the preview, nothing written anywhere until
// "Lưu vào KimNotes". Edits stay in memory; the file on the device is never overwritten.
import { useEffect, useRef, useState } from 'react';
import { choiceDialog, navigate, toast, useApp, useT } from '../lib/store';
import { askMarkdownTitle, closeMarkdownFile, editFileText, exportMd, isDirty, openMarkdownPicker, useMdFile, type OpenFile } from '../lib/mdFile';
import { canShareFiles } from '../lib/markdown';
import { createMarkdownNote } from '../lib/notes';
import { filterFolder, useNotesUi } from '../lib/notesUi';
import { showMenu } from '../lib/ui';
import { MarkdownEditor } from './MarkdownEditor';
import { IcClose, IcDownload, IcFileOpen, IcMarkdown, IcMore, IcShare } from './Icons';

function fmtSize(n: number) {
  return n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function MdFileView() {
  const t = useT();
  const file = useMdFile((s) => s.file) as OpenFile;
  const route = useApp((s) => s.route);
  const notesFilter = useNotesUi((s) => s.filter);
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const dirty = isDirty(file);
  const share = canShareFiles();

  const save = async (): Promise<boolean> => {
    if (busy) return false;
    const name = await askMarkdownTitle(file.name);
    if (!name) return false;
    setBusy(true);
    try {
      const folderId = route.name === 'library' ? route.folderId : route.name === 'notes' ? filterFolder(notesFilter) : null;
      const nb = await createMarkdownNote(name, { ...file.original, text: file.text }, folderId);
      closeMarkdownFile();
      navigate({ name: 'notes', id: nb.id });
      toast(t('mdSaved', { name: nb.title }), 'success');
      return true;
    } catch (e) {
      toast(`${t('saveError')}: ${(e as Error).message}`, 'error', { label: t('retry'), run: () => void save() });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const exportNow = (sh = false) => exportMd(file.name, { text: file.text, bom: file.original.bom }, sh);

  const close = async () => {
    if (!dirty) return closeMarkdownFile();
    const c = await choiceDialog(t('mdCloseEditedTitle'), t('mdCloseEditedMsg', { name: file.name }), [
      { id: 'save', label: t('mdSaveCopy'), primary: true },
      { id: 'export', label: t('mdExport') },
      { id: 'discard', label: t('mdDiscard') },
      { id: 'keep', label: t('mdKeepEditing') },
    ]);
    if (c === 'save') await save();
    else if (c === 'export') {
      await exportNow();
      closeMarkdownFile();
    } else if (c === 'discard') closeMarkdownFile();
  };

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('.md-prev')?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Escape' && !document.querySelector('.menu, .backdrop')) {
        e.preventDefault();
        void close();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });
  // a browser close with unsaved in-memory edits asks first
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  return (
    <div className="mdfile" role="dialog" aria-modal="true" aria-label={file.name} ref={panel} data-testid="md-file">
      <header className="mdfile-top">
        <button className="icon-btn" onClick={() => void close()} aria-label={t('close')} title={`${t('close')} (Esc)`}>
          <IcClose size={20} />
        </button>
        <span className="mdfile-ic" aria-hidden="true"><IcMarkdown size={20} /></span>
        <div className="mdfile-name">
          <strong title={file.name}>{file.name}</strong>
          <span className={`mdfile-sub ${dirty ? 'edited' : ''}`}>
            {dirty ? t('mdEditedInMemory') : t('mdOutsideFile')} · {fmtSize(file.size)}
          </span>
        </div>
        <span className="spacer" />
        <button
          className="icon-btn"
          aria-label={t('more')}
          aria-haspopup="menu"
          onClick={(e) =>
            showMenu(e.currentTarget, [
              { label: t('mdExport'), icon: <IcDownload size={18} />, onClick: () => void exportNow() },
              ...(share ? [{ label: t('mdShareFile'), icon: <IcShare size={18} />, onClick: () => void exportNow(true) }] : []),
              { sep: true },
              { label: t('mdOpenOther'), icon: <IcFileOpen size={18} />, onClick: () => void openMarkdownPicker() },
            ])
          }
        >
          <IcMore size={20} />
        </button>
        <button className="btn btn-primary" onClick={() => void save()} disabled={busy} data-testid="md-save">
          {t('mdSaveToKim')}
        </button>
      </header>
      <MarkdownEditor text={file.text} onChange={editFileText} startMode="preview" label={file.name} />
    </div>
  );
}
