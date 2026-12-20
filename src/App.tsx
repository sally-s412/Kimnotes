import { lazy, Suspense, useEffect, useState } from 'react';
import { quickNote, t, useApp, useT } from './lib/store';
import { Sidebar } from './components/Sidebar';
import { LibraryView } from './components/Library';
import { DialogHost, MenuHost, PickerHost, ToastHost } from './components/Overlays';
import { SearchPanel } from './components/SearchPanel';
import { CoverStudio } from './components/CoverStudio';
import { LockHost } from './components/LockDialog';
import { ShareHost } from './components/ShareDialog';
import { LoginScreen } from './components/Login';
import { knownConfigured, useSync } from './lib/sync';
import { IcCloudOff } from './components/Icons';
import { LogoMark } from './components/Logo';

const SettingsView = lazy(() => import('./components/Settings').then((m) => ({ default: m.SettingsView })));
const EditorView = lazy(() => import('./editor/EditorView').then((m) => ({ default: m.EditorView })));

function useResolvedTheme() {
  const pref = useApp((s) => s.settings.theme);
  const [sys, setSys] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const h = () => setSys(mq.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);
  const theme = pref === 'system' ? (sys ? 'dark' : 'light') : pref;
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#07236A' : '#F7F8FB');
  }, [theme]);
  return theme;
}

/** Sapphire light streak. Pure SVG, slow drift; paused when the tab is hidden or in the editor. */
function Aurora({ editor }: { editor: boolean }) {
  const [hidden, setHidden] = useState(document.hidden);
  useEffect(() => {
    const h = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, []);
  return (
    <div className={`aurora ${editor ? 'editor-mode' : ''} ${hidden ? 'paused' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 1400 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <filter id="au-blur" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="46" />
          </filter>
          <filter id="au-soft" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="14" />
          </filter>
          <linearGradient id="au-a" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#076DD2" stopOpacity="0" />
            <stop offset=".45" stopColor="#3C93F0" stopOpacity=".75" />
            <stop offset=".7" stopColor="#A9DEFF" stopOpacity=".9" />
            <stop offset="1" stopColor="#0748BC" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="au-b" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#A9DEFF" stopOpacity="0" />
            <stop offset=".55" stopColor="#E6F6FF" stopOpacity=".85" />
            <stop offset="1" stopColor="#A9DEFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g className="drift">
          <ellipse cx="760" cy="250" rx="620" ry="110" fill="url(#au-a)" filter="url(#au-blur)" transform="rotate(-9 760 250)" />
          <ellipse cx="820" cy="240" rx="430" ry="22" fill="url(#au-b)" filter="url(#au-soft)" transform="rotate(-9 820 240)" />
          <ellipse cx="1180" cy="120" rx="260" ry="160" fill="#0748BC" opacity=".55" filter="url(#au-blur)" />
          <ellipse cx="300" cy="700" rx="380" ry="200" fill="#076DD2" opacity=".18" filter="url(#au-blur)" />
        </g>
      </svg>
    </div>
  );
}

function Splash() {
  return (
    <div className="splash" role="status" aria-label="KimNotes">
      <LogoMark size={64} />
    </div>
  );
}

export default function App() {
  const tt = useT();
  const ready = useApp((s) => s.ready);
  const route = useApp((s) => s.route);
  const online = useApp((s) => s.online);
  const studio = useApp((s) => s.studio);
  const searchOpen = useApp((s) => s.searchOpen);
  const lang = useApp((s) => s.settings.lang);
  const sideHidden = useApp((s) => s.sidebarCollapsed);
  // with accounts on this deployment, nothing of the library shows before signing in
  const needLogin = useSync((s) => (s.configured ?? knownConfigured()) === true && !s.user);
  useResolvedTheme();
  const editor = route.name === 'editor';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = 'KimNotes';
  }, [lang]);

  // global shortcuts: quick note (Alt/⌥+N) and search (Mod+K)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (e.altKey && !mod && e.code === 'KeyN') {
        e.preventDefault();
        if (!useApp.getState().studio) void quickNote();
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        useApp.setState({ searchOpen: true });
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  if (!ready) return <Splash />;
  if (needLogin)
    return (
      <>
        <Aurora editor={false} />
        <LoginScreen />
        <DialogHost />
        <ToastHost />
      </>
    );

  return (
    <div className={`app ${editor ? 'in-editor' : ''} ${editor && sideHidden ? 'side-hidden' : ''}`}>
      <Aurora editor={editor} />
      <Sidebar />
      <main className="app-main" id="main">
        {!online && (
          <div className="offline-bar" role="status">
            <IcCloudOff size={16} /> {tt('offline')}
          </div>
        )}
        <Suspense fallback={<div className="view-loading" aria-label={t('saving')} />}>
          {editor ? <EditorView /> : route.name === 'settings' ? <SettingsView /> : <LibraryView />}
        </Suspense>
      </main>
      {studio && <CoverStudio />}
      {searchOpen && <SearchPanel />}
      <PickerHost />
      <MenuHost />
      <DialogHost />
      <LockHost />
      <ShareHost />
      <ToastHost />
    </div>
  );
}
