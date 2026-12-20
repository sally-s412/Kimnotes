// Account & sync: the Settings card, the small status line in the sidebar, and
// human-readable errors from the sync server.
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { confirmDialog, t, toast, useApp, useT } from '../lib/store';
import { changePassword, deleteAccount, signIn, signOut, signUp, syncBeforeSignOut, syncNow, SyncError, useSync } from '../lib/sync';
import { IcCloud, IcCloudOff } from './Icons';

export function syncErrorText(e: unknown): string {
  if (e instanceof SyncError) {
    if (e.code === 'locked') return t('err_locked', { s: Number(e.body.retryAfter ?? 900) });
    const key = `err_${e.code}`;
    const known = ['err_bad_login', 'err_email_taken', 'err_weak_password', 'err_bad_email', 'err_bad_signup_code', 'err_self_share'] as const;
    if ((known as readonly string[]).includes(key)) return t(key as (typeof known)[number]);
    return t('err_generic', { code: e.code });
  }
  return t('err_network');
}

export function ago(ts: number) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return t('justNow');
  if (s < 3600) return t('minutesAgo', { n: Math.floor(s / 60) });
  return t('hoursAgo', { n: Math.floor(s / 3600) });
}

/** Re-render every 30 s so "2 min ago" stays current. */
function useTick(ms = 30_000) {
  const [, set] = useState(0);
  useEffect(() => {
    const h = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(h);
  }, [ms]);
}

export function syncLine(st: ReturnType<typeof useSync.getState>, online: boolean) {
  if (!online) return t('syncOffline');
  if (st.status === 'syncing') return t('syncing');
  if (st.status === 'error') return t('syncErrorShort');
  return st.lastSync ? t('syncIdle', { time: ago(st.lastSync) }) : t('syncing');
}

/** Compact status for the sidebar; only shown when signed in. */
export function SyncStatusLine() {
  const st = useSync();
  const online = useApp((s) => s.online);
  useTick();
  if (!st.user) return null;
  const bad = st.status === 'error' || !online;
  return (
    <button className={`sync-line ${bad ? 'bad' : ''}`} data-testid="sync-line" title={st.error ?? st.user.email} onClick={() => void syncNow()}>
      {bad ? <IcCloudOff size={16} /> : <IcCloud size={16} />} <span>{syncLine(st, online)}</span>
    </button>
  );
}

export function AccountCard() {
  const tt = useT();
  const st = useSync();
  const online = useApp((s) => s.online);
  useTick();

  if (st.configured === null) return null;
  if (st.configured === false) {
    return (
      <section className="set-card" data-testid="account">
        <h2><IcCloud size={20} /> {tt('account')}</h2>
        <p className="muted">{tt('syncNotConfigured')}</p>
      </section>
    );
  }

  if (!st.user) {
    return (
      <section className="set-card" data-testid="account">
        <h2><IcCloud size={20} /> {tt('account')}</h2>
        <p className="muted">{tt('accountDesc')}</p>
        <AuthForm />
        <p className="muted" style={{ marginTop: 12, fontSize: 13 }}>{tt('accountPrivacy')}</p>
      </section>
    );
  }

  const askPassword = async (title: string, message: string, danger = false) => {
    // a dedicated password field: the generic prompt dialog would show the text
    return new Promise<string | null>((resolve) => useAccountPrompt.setState({ req: { title, message, danger, resolve } }));
  };
  const doChangePw = async () => {
    const cur = await askPassword(tt('changePassword'), tt('password'));
    if (!cur) return;
    const next = await askPassword(tt('changePassword'), tt('newPassword'));
    if (!next) return;
    try {
      await changePassword(cur, next);
      toast(tt('passwordChanged'), 'success');
    } catch (e) {
      toast(syncErrorText(e), 'error');
    }
  };
  const doSignOut = async () => {
    if (!(await confirmDialog(tt('signOut'), tt('signOutMsg'), { okLabel: tt('signOut') }))) return;
    // everything must reach the account first: this device's copy is removed
    if (!(await syncBeforeSignOut()) && !(await confirmDialog(tt('signOut'), tt('signOutUnsynced'), { okLabel: tt('signOut'), danger: true }))) return;
    await signOut();
  };
  const doDelete = async () => {
    const pwd = await askPassword(tt('deleteAccount'), tt('deleteAccountMsg'), true);
    if (!pwd) return;
    try {
      await deleteAccount(pwd);
    } catch (e) {
      toast(syncErrorText(e), 'error');
    }
  };

  return (
    <section className="set-card" data-testid="account">
      <h2><IcCloud size={20} /> {tt('account')}</h2>
      <p>{tt('signedInAs', { email: st.user.email })}</p>
      <p className="muted" role="status" data-testid="account-status">{syncLine(st, online)}{st.status === 'error' && st.error ? ` (${st.error})` : ''}</p>
      {st.skipped > 0 && <p className="muted" style={{ fontSize: 13 }}>{tt('syncSkipped', { n: st.skipped })}</p>}
      <div className="account-actions">
        <button className="btn" onClick={() => void syncNow()} disabled={st.status === 'syncing' || !online}>{tt('syncNow')}</button>
        <button className="btn" onClick={() => void doChangePw()}>{tt('changePassword')}</button>
        <button className="btn btn-ghost" onClick={() => void doSignOut()}>{tt('signOut')}</button>
        <button className="btn btn-ghost danger-text" onClick={() => void doDelete()}>{tt('deleteAccount')}</button>
      </div>
      <p className="muted" style={{ marginTop: 12, fontSize: 13 }}>{tt('accountPrivacy')}</p>
      <AccountPromptHost />
    </section>
  );
}

/* password prompt (masked) */
interface PwReq {
  title: string;
  message: string;
  danger: boolean;
  resolve: (v: string | null) => void;
}
const useAccountPrompt = create<{ req: PwReq | null }>(() => ({ req: null }));

function AccountPromptHost() {
  const req = useAccountPrompt((s) => s.req);
  const tt = useT();
  const [v, setV] = useState('');
  if (!req) return null;
  const done = (x: string | null) => {
    useAccountPrompt.setState({ req: null });
    setV('');
    req.resolve(x);
  };
  return (
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && done(null)} onKeyDown={(e) => e.key === 'Escape' && done(null)}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pw-title"
        onSubmit={(e) => {
          e.preventDefault();
          if (v) done(v);
        }}
      >
        <h2 id="pw-title">{req.title}</h2>
        <p className="muted">{req.message}</p>
        <input className="input" type="password" autoFocus autoComplete="current-password" aria-label={tt('password')} value={v} onChange={(e) => setV(e.target.value)} />
        <div className="actions">
          <button type="button" className="btn btn-ghost" onClick={() => done(null)}>{tt('cancel')}</button>
          <button type="submit" className={`btn ${req.danger ? 'btn-danger' : 'btn-primary'}`} disabled={!v}>{tt('ok')}</button>
        </div>
      </form>
    </div>
  );
}

/** Email + password sign-in / sign-up, used by the login screen and Settings. */
export function AuthForm({ autoFocus = false }: { autoFocus?: boolean }) {
  const tt = useT();
  const st = useSync();
  const online = useApp((s) => s.online);
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr(null);
    setBusy(true);
    try {
      if (mode === 'in') await signIn(email, pw);
      else await signUp(email, pw, st.signupNeedsCode ? code : undefined);
      setPw('');
    } catch (e) {
      setErr(syncErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="account-form"
      data-testid="auth-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label className="field-label" htmlFor="acc-email">{tt('email')}</label>
      <input id="acc-email" className="input" type="email" autoComplete="email" autoFocus={autoFocus} required value={email} onChange={(e) => setEmail(e.target.value)} />
      <label className="field-label" htmlFor="acc-pw">{tt('password')}</label>
      <input id="acc-pw" className="input" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} required minLength={mode === 'up' ? 8 : undefined} value={pw} onChange={(e) => setPw(e.target.value)} />
      {mode === 'up' && st.signupNeedsCode && (
        <>
          <label className="field-label" htmlFor="acc-code">{tt('signupCode')}</label>
          <input id="acc-code" className="input" autoComplete="off" required value={code} onChange={(e) => setCode(e.target.value)} />
        </>
      )}
      {err && <p className="lock-err" role="alert">{err}</p>}
      <button type="submit" className="btn btn-primary auth-submit" disabled={busy || !online}>{mode === 'in' ? tt('signIn') : tt('signUp')}</button>
      <button type="button" className="link-btn auth-switch" onClick={() => (setMode(mode === 'in' ? 'up' : 'in'), setErr(null))}>
        {mode === 'in' ? tt('noAccount') : tt('haveAccount')}
      </button>
    </form>
  );
}
