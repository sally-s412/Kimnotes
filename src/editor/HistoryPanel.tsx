// Version history of the current page, kept by the sync server. Restoring a version
// is an ordinary edit: one Undo goes back.
import { useEffect, useRef, useState } from 'react';
import { relativeDate } from '../lib/i18n';
import { toast, useApp, useT } from '../lib/store';
import { getVersion, listVersions, useSync } from '../lib/sync';
import { pageSearchText } from '../lib/text';
import type { Page } from '../lib/types';
import { syncErrorText } from '../components/Account';
import { IcRestore } from '../components/Icons';
import { PanelShell } from './Panels';
import { renderPageToCanvas } from './render';
import type { DocSession } from './session';
import { setEditor } from './state';

type V = { id: number; rev: number; createdAt: number; author: string | null };

export function HistoryPanel({ session, pageId, readOnly }: { session: DocSession; pageId: string | null; readOnly: boolean }) {
  const t = useT();
  const lang = useApp((s) => s.settings.lang);
  const user = useSync((s) => s.user);
  const lastSync = useSync((s) => s.lastSync);
  const [list, setList] = useState<V[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: number; page: Page } | null>(null);

  useEffect(() => {
    if (!user || !pageId) return;
    let live = true;
    setErr(null);
    listVersions(pageId)
      .then((r) => live && setList(r.versions))
      .catch((e) => {
        if (!live) return;
        // a page that has not reached the server yet simply has no history
        if (e?.status === 403) setList([]);
        else setErr(syncErrorText(e));
      });
    return () => {
      live = false;
    };
  }, [user, pageId, lastSync]);

  const preview = async (v: V) => {
    if (open?.id === v.id) return setOpen(null);
    try {
      const r = await getVersion(v.id);
      setOpen({ id: v.id, page: r.data });
    } catch (e) {
      toast(syncErrorText(e), 'error');
    }
  };

  const restore = (old: Page) => {
    const cur = pageId ? session.pages.get(pageId) : null;
    if (!cur || !pageId) return;
    if (cur.doc) session.setDoc(pageId, old.doc ?? [], cur.doc);
    else session.commitObjects(pageId, cur.objects, old.objects ?? []);
    toast(t('versionRestored'), 'success');
  };

  return (
    <PanelShell title={t('versionHistory')} onClose={() => setEditor({ panel: null })}>
      {!user ? (
        <p className="muted pad">{t('versionNeedSync')}</p>
      ) : err ? (
        <p className="muted pad" role="alert">{t('versionLoadFail')} {err}</p>
      ) : !list ? (
        <p className="muted pad" role="status">{t('syncing')}</p>
      ) : list.length === 0 ? (
        <p className="muted pad">{t('versionsEmpty')}</p>
      ) : (
        <ul className="version-list" data-testid="versions">
          {list.map((v) => (
            <li key={v.id} className={open?.id === v.id ? 'open' : ''}>
              <button className="version-item" aria-expanded={open?.id === v.id} onClick={() => void preview(v)}>
                <strong>{new Date(v.createdAt).toLocaleString(lang)}</strong>
                <span className="muted">{relativeDate(lang, v.createdAt)}{v.author ? ` · ${v.author}` : ''}</span>
              </button>
              {open?.id === v.id && (
                <div className="version-body">
                  <VersionPreview page={open.page} />
                  {!readOnly && (
                    <button className="btn btn-sm" onClick={() => restore(open.page)}>
                      <IcRestore size={16} /> {t('versionRestore')}
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </PanelShell>
  );
}

function VersionPreview({ page }: { page: Page }) {
  const ref = useRef<HTMLDivElement>(null);
  const lang = useApp((s) => s.settings.lang);
  useEffect(() => {
    if (page.doc) return;
    const box = ref.current;
    if (!box) return;
    let live = true;
    const scale = Math.min(1, 260 / Math.max(1, page.w));
    void renderPageToCanvas(page, scale * (window.devicePixelRatio || 1), { lang, background: true }).then((c) => {
      if (!live) return;
      c.style.width = `${Math.round(page.w * scale)}px`;
      c.className = 'version-canvas';
      box.replaceChildren(c);
    });
    return () => {
      live = false;
    };
  }, [page, lang]);
  if (page.doc) return <p className="version-text">{pageSearchText(page).slice(0, 400) || '—'}</p>;
  return <div ref={ref} className="version-preview" />;
}
