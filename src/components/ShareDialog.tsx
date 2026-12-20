// Share a notebook: invite people by email (view or edit) and manage a view-only link.
import { useCallback, useEffect, useState } from 'react';
import { create } from 'zustand';
import { getNotebook, navigate, toast, useT } from '../lib/store';
import { createLink, ensureUploaded, listShares, removeShare, revokeLink, setShare, useSync, type ShareList } from '../lib/sync';
import { syncErrorText } from './Account';
import { IcClose, IcCopy, IcLink, IcUsers } from './Icons';

const useShareReq = create<{ id: string | null }>(() => ({ id: null }));
export const openShare = (notebookId: string) => useShareReq.setState({ id: notebookId });
const close = () => useShareReq.setState({ id: null });

export function ShareHost() {
  const id = useShareReq((s) => s.id);
  return id ? <ShareDialog key={id} id={id} /> : null;
}

function ShareDialog({ id }: { id: string }) {
  const t = useT();
  const user = useSync((s) => s.user);
  const nb = getNotebook(id);
  const [list, setList] = useState<ShareList | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'viewer' | 'editor'>('editor');
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      if (!nb?.shared) await ensureUploaded(id);
      setList(await listShares(id));
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error && e.message === 'not_synced' ? t('shareNotSynced') : syncErrorText(e));
    }
  }, [id, nb?.shared, t]);

  useEffect(() => {
    if (user && nb && !nb.locked) void load();
  }, [user, nb, load]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await load();
    } catch (e) {
      toast(syncErrorText(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const invite = () =>
    run(async () => {
      const em = email.trim();
      await setShare(id, em, role);
      setEmail('');
      toast(t('shareInvited', { email: em }), 'success');
    });

  const makeLink = () =>
    run(async () => {
      const { token } = await createLink(id);
      setLink(`${location.origin}${location.pathname}#/view/${token}`);
    });

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast(t('linkCopied'), 'success');
    } catch {
      /* the field stays selectable */
    }
  };

  const owner = list?.role === 'owner';
  let body: React.ReactNode;
  if (!nb) body = null;
  else if (!user)
    body = (
      <>
        <p className="muted">{t('shareNeedAccount')}</p>
        <div className="actions">
          <button className="btn btn-primary" onClick={() => (close(), navigate({ name: 'settings' }))}>{t('settings')}</button>
        </div>
      </>
    );
  else if (nb.locked) body = <p className="muted">{t('shareLocked')}</p>;
  else if (err)
    body = (
      <>
        <p className="lock-err" role="alert">{err}</p>
        <div className="actions">
          <button className="btn" onClick={() => void load()}>{t('retry')}</button>
        </div>
      </>
    );
  else if (!list) body = <p className="muted" role="status">{t('syncing')}</p>;
  else
    body = (
      <>
        {owner && (
          <form
            className="share-invite"
            onSubmit={(e) => {
              e.preventDefault();
              void invite();
            }}
          >
            <label className="field-label" htmlFor="share-email">{t('shareInvite')}</label>
            <div className="share-row">
              <input id="share-email" className="input" type="email" required autoComplete="off" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              <select className="input share-role" aria-label={t('roleEditor')} value={role} onChange={(e) => setRole(e.target.value as 'viewer' | 'editor')}>
                <option value="editor">{t('roleEditor')}</option>
                <option value="viewer">{t('roleViewer')}</option>
              </select>
              <button className="btn btn-primary" type="submit" disabled={busy || !email.trim()}>{t('invite')}</button>
            </div>
            <p className="muted share-note">{t('shareEditorNote')}</p>
          </form>
        )}
        <h3 className="share-h">{t('shareMembers')}</h3>
        <ul className="share-members" data-testid="share-members">
          <li>
            <span className="share-email">{list.owner}</span>
            <em>{t('roleOwner')}</em>
          </li>
          {list.members.map((m) => (
            <li key={m.email}>
              <span className="share-email">{m.email}</span>
              {owner ? (
                <>
                  <select className="input share-role sm" aria-label={m.email} value={m.role} disabled={busy} onChange={(e) => void run(() => setShare(id, m.email, e.target.value as 'viewer' | 'editor'))}>
                    <option value="editor">{t('roleEditor')}</option>
                    <option value="viewer">{t('roleViewer')}</option>
                  </select>
                  <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run(() => removeShare(id, m.email))}>{t('removeAccess')}</button>
                </>
              ) : (
                <em>{m.role === 'editor' ? t('roleEditor') : t('roleViewer')}</em>
              )}
            </li>
          ))}
        </ul>
        {owner && (
          <>
            <h3 className="share-h"><IcLink size={18} /> {t('viewLink')}</h3>
            <p className="muted share-note">{t('linkNote')}</p>
            {link ? (
              <div className="share-row">
                <input className="input" readOnly value={link} aria-label={t('viewLink')} data-testid="share-link" onFocus={(e) => e.currentTarget.select()} />
                <button className="btn" onClick={() => void copy()}><IcCopy size={16} /> {t('copyLink')}</button>
              </div>
            ) : (
              list.hasLink && <p className="muted share-note">{t('linkActive')}</p>
            )}
            <div className="account-actions">
              <button className="btn" disabled={busy} onClick={() => void makeLink()}>{t('createLink')}</button>
              {(list.hasLink || link) && (
                <button className="btn btn-ghost danger-text" disabled={busy} onClick={() => void run(async () => (await revokeLink(id), setLink(null)))}>{t('revokeLink')}</button>
              )}
            </div>
          </>
        )}
      </>
    );

  return (
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="dialog share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-title">
        <button className="icon-btn sm dialog-x" aria-label={t('close')} onClick={close}>
          <IcClose size={18} />
        </button>
        <h2 id="share-title"><IcUsers size={22} /> {t('shareTitle', { title: nb?.title ?? '' })}</h2>
        {body}
      </div>
    </div>
  );
}
