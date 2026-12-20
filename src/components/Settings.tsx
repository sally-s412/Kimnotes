import { useEffect, useState } from 'react';
import { applyBackup, exportLibrary, readBackup, type BackupPreview } from '../lib/backup';
import { coverStats } from '../lib/covers';
import { loadLibrary, storageEstimate } from '../lib/db';
import { pickFile } from '../lib/importers';
import { paperStats } from '../lib/papers';
import { choiceDialog, toast, updateSettings, useApp, useT } from '../lib/store';
import type { Lang, ThemePref } from '../lib/types';
import { downloadBlob } from '../editor/render';
import { checkKim, getKimCode, setKimCode, useKim } from '../lib/kim';
import { bioAvailable, changePin, disableBio, enrollBio, relockAll, removePin, setupPin, useLock, verifyOwner } from '../lib/lock';
import { AccountCard } from './Account';
import { useSync } from '../lib/sync';
import { IcCloudOff, IcDownload, IcKeyboard, IcLock, IcMenu, IcUpload } from './Icons';

function fmtBytes(n?: number) {
  if (!n && n !== 0) return '—';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) (n /= 1024), i++;
  return `${n.toFixed(i ? 1 : 0)} ${u[i]}`;
}

export function SettingsView() {
  const t = useT();
  const s = useApp((st) => st.settings);
  const [est, setEst] = useState<StorageEstimate | undefined>();
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const cs = coverStats();
  const ps = paperStats();

  const [bio, setBio] = useState(false);
  const kim = useKim();
  const sync = useSync((x) => x.configured);
  const [code, setCode] = useState(getKimCode);
  useEffect(() => void checkKim(), []);
  const unlockedCount = useLock((x) => x.unlocked.length);
  const privateCount = useApp((st) => st.notebooks.filter((n) => n.locked && !n.trashedAt).length);
  useEffect(() => void bioAvailable().then(setBio), []);

  useEffect(() => {
    void storageEstimate().then(setEst);
    void navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  }, []);

  const doExport = async () => {
    if (useApp.getState().notebooks.some((n) => n.locked) && !(await verifyOwner(t('exportLibrary')))) return;
    setBusy(t('exporting', { p: 0 }));
    try {
      const blob = await exportLibrary((p) => setBusy(t('exporting', { p: Math.round(p * 100) })));
      const d = new Date();
      downloadBlob(blob, `KimNotes-backup-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.kimnotes.zip`);
      toast(t('exportDone'), 'success');
    } catch (e) {
      toast(`${t('exportFailed')}: ${(e as Error).message}`, 'error', { label: t('retry'), run: () => void doExport() });
    } finally {
      setBusy(null);
    }
  };

  const doImport = async () => {
    const file = await pickFile('.zip,.kimnotes,application/zip');
    if (!file) return;
    setBusy(t('backupChecking'));
    let pv: BackupPreview;
    try {
      pv = await readBackup(file);
    } catch (e) {
      setBusy(null);
      toast(t('backupInvalid', { e: (e as Error).message }), 'error');
      return;
    }
    setBusy(null);
    const c = pv.manifest.counts;
    const dups = pv.duplicates.notebooks.length + pv.duplicates.folders.length;
    const msg = t('backupSummary', { nb: c.notebooks, pg: c.pages, fd: c.folders, as: c.assets }) + (dups ? ' ' + t('backupDuplicates', { n: dups }) : '');
    const choice = await choiceDialog(
      t('importLibrary'),
      msg,
      dups
        ? [
            { id: 'skip', label: t('skipDuplicates') },
            { id: 'copy', label: t('copyDuplicates'), primary: true },
          ]
        : [{ id: 'skip', label: t('restore'), primary: true }],
    );
    if (!choice) return;
    setBusy(t('importing', { p: 50 }));
    try {
      const r = await applyBackup(pv, choice as 'skip' | 'copy');
      // a backup from another device brings the PIN hash that protects its private notebooks
      if (r.lock && !useApp.getState().settings.lock) updateSettings({ lock: r.lock });
      const lib = await loadLibrary();
      useApp.setState({ folders: lib.folders, notebooks: lib.notebooks });
      toast(t('restoreDone', { nb: r.notebooks }), 'success');
    } catch (e) {
      toast(`${t('importFailed')}: ${(e as Error).message}`, 'error');
    } finally {
      setBusy(null);
    }
  };

  const themes: [ThemePref, string][] = [
    ['light', t('themeLight')],
    ['dark', t('themeDark')],
    ['system', t('themeSystem')],
  ];
  const langs: [Lang, string][] = [
    ['vi', 'Tiếng Việt'],
    ['en', 'English'],
    ['ko', '한국어'],
  ];
  const mod = navigator.platform.toLowerCase().includes('mac') ? '⌘' : 'Ctrl';

  return (
    <div className="lib settings">
      <div className="lib-head">
        <button className="icon-btn mobile-only" aria-label={t('menu')} onClick={() => useApp.setState({ mobileNavOpen: true })}>
          <IcMenu />
        </button>
        <h1 className="lib-title">{t('settings')}</h1>
      </div>

      <section className="set-card">
        <h2>{t('profile')}</h2>
        <label className="field-label" htmlFor="uname">{t('yourName')}</label>
        <input id="uname" className="input" style={{ maxWidth: 320 }} value={s.userName} onChange={(e) => updateSettings({ userName: e.target.value.slice(0, 40) })} />
      </section>

      <section className="set-card">
        <h2>{t('theme')}</h2>
        <div className="seg" role="radiogroup" aria-label={t('theme')}>
          {themes.map(([v, l]) => (
            <button key={v} role="radio" aria-checked={s.theme === v} aria-pressed={s.theme === v} onClick={() => updateSettings({ theme: v })}>
              {l}
            </button>
          ))}
        </div>
        <h2 style={{ marginTop: 22 }}>{t('language')}</h2>
        <div className="seg" role="radiogroup" aria-label={t('language')}>
          {langs.map(([v, l]) => (
            <button key={v} role="radio" aria-checked={s.lang === v} aria-pressed={s.lang === v} onClick={() => updateSettings({ lang: v })} lang={v}>
              {l}
            </button>
          ))}
        </div>
        <label className="check-row">
          <input type="checkbox" checked={s.penOnly} onChange={(e) => updateSettings({ penOnly: e.target.checked })} />
          {t('penOnly')}
        </label>
      </section>

      <AccountCard />

      <section className="set-card" data-testid="privacy">
        <h2><IcLock size={20} /> {t('privacy')}</h2>
        <p className="muted">{t('privacyDesc')}</p>
        {!s.lock ? (
          <button className="btn" onClick={() => void setupPin()}>{t('lockSetPin')}</button>
        ) : (
          <>
            <p className="muted">{t('lockStatus', { n: privateCount })}</p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn" onClick={() => void changePin()}>{t('lockChangePin')}</button>
              <button className="btn" onClick={() => relockAll()} disabled={!unlockedCount}>{t('lockNow')}</button>
              <button className="btn btn-ghost" onClick={() => void removePin()}>{t('lockRemovePin')}</button>
            </div>
            {bio && (
              <label className="check-row">
                <input type="checkbox" checked={!!s.lock.bio} onChange={(e) => void (e.target.checked ? enrollBio() : disableBio())} />
                {t('lockBio')}
              </label>
            )}
          </>
        )}
        <p className="muted" style={{ marginTop: 12, fontSize: 13 }}>{t('privacyNote')}</p>
      </section>

      <section className="set-card">
        <h2>{t('backup')}</h2>
        <p className="muted">{t('backupDesc')}</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => void doExport()} disabled={!!busy}>
            <IcDownload size={18} /> {t('exportLibrary')}
          </button>
          <button className="btn" onClick={() => void doImport()} disabled={!!busy}>
            <IcUpload size={18} /> {t('importLibrary')}
          </button>
        </div>
        {busy && <p className="muted" role="status" style={{ marginTop: 12 }}>{busy}</p>}
      </section>

      <section className="set-card">
        <h2>{t('storage')}</h2>
        <p className="muted">{t('storageUsed', { u: fmtBytes(est?.usage), q: fmtBytes(est?.quota) })}</p>
        <p className="muted">{persisted ? t('persisted') : t('notPersisted')}</p>
        {!persisted && navigator.storage?.persist && (
          <button className="btn btn-sm" onClick={() => void navigator.storage.persist().then(setPersisted)}>
            {t('persistStorage')}
          </button>
        )}
      </section>

      <section className="set-card">
        <h2>{t('services')}</h2>
        <p className="muted">{t('servicesDesc')}</p>
        <ul className="svc">
          <li data-testid="svc-ai">
            <IcCloudOff size={18} /> <span>{t('aiService')}</span>{' '}
            <em className={kim.configured ? 'ok' : ''}>{kim.configured === null ? t('kimChecking') : kim.configured ? t('kimReady') : t('notConfigured')}</em>
          </li>
          <li>
            <IcCloudOff size={18} /> <span>{t('syncService')}</span> <em className={sync ? 'ok' : ''}>{sync === null ? t('kimChecking') : sync ? t('kimReady') : t('notConfigured')}</em>
          </li>
        </ul>
        {kim.configured === false && <p className="muted" style={{ fontSize: 13 }}>{t('kimSetupHint')}</p>}
        {kim.configured && kim.needsCode && (
          <>
            <label className="field-label" htmlFor="kimcode">{t('kimCode')}</label>
            <input id="kimcode" className="input" type="password" autoComplete="off" style={{ maxWidth: 320 }} value={code} onChange={(e) => (setCode(e.target.value), setKimCode(e.target.value))} />
            <p className="muted" style={{ fontSize: 13 }}>{t('kimCodeDesc')}</p>
          </>
        )}
      </section>

      <section className="set-card">
        <h2><IcKeyboard size={20} /> {t('keyboardShortcuts')}</h2>
        <dl className="kbd-list">
          <dt>{mod === '⌘' ? '⌥' : 'Alt'}+N</dt><dd>{t('scShortcutQuick')}</dd>
          <dt>{mod}+K</dt><dd>{t('scShortcutSearch')}</dd>
          <dt>{mod}+Z / {mod}+Shift+Z</dt><dd>{t('scShortcutUndo')}</dd>
          <dt>P H E L T S</dt><dd>{t('scTools')}</dd>
        </dl>
      </section>

      <section className="set-card">
        <h2>{t('about')}</h2>
        <p className="muted">
          KimNotes 1.0 · {cs.colorways} {t('covers')} ({cs.designs} designs × colorways) · {ps.layouts} {t('paperTemplate').toLowerCase()} × {ps.colors} colors
        </p>
      </section>
    </div>
  );
}
