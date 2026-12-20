// Shown before the library on a deployment that has accounts, until the person signs in.
import { updateSettings, useApp, useT } from '../lib/store';
import { checkAccount, useSync } from '../lib/sync';
import type { Lang } from '../lib/types';
import { AuthForm } from './Account';

const LANGS: [Lang, string][] = [
  ['vi', 'Tiếng Việt'],
  ['en', 'English'],
  ['ko', '한국어'],
];

export function LoginScreen() {
  const t = useT();
  const lang = useApp((s) => s.settings.lang);
  const unreachable = useSync((s) => s.unreachable && s.configured !== true);
  return (
    <main className="login" data-testid="login">
      <div className="login-card">
        <img className="login-mark" src="/icons/icon.svg" alt="" width={88} height={88} />
        <h1>{t('loginTitle')}</h1>
        <p className="muted login-tagline">{t('loginTagline')}</p>
        {unreachable ? (
          <div className="login-offline" role="alert">
            <p>{t('loginOffline')}</p>
            <button className="btn btn-primary" onClick={() => void checkAccount()}>{t('retry')}</button>
          </div>
        ) : (
          <AuthForm autoFocus />
        )}
        <p className="muted login-note">{t('loginPrivacy')}</p>
      </div>
      <div className="seg login-lang" role="radiogroup" aria-label={t('language')}>
        {LANGS.map(([v, l]) => (
          <button key={v} role="radio" aria-checked={lang === v} aria-pressed={lang === v} lang={v} onClick={() => updateSettings({ lang: v })}>
            {l}
          </button>
        ))}
      </div>
    </main>
  );
}
