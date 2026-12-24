import { lazy, Suspense, useEffect, useState } from 'react';
import { t, useApp, useT } from './lib/store';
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
import { openCompose, preloadCompose } from './lib/compose';
import { useMdFile } from './lib/mdFile';

const SettingsView = lazy(() => import('./components/Settings').then((m) => ({ default: m.SettingsView })));
const CalendarView = lazy(() => import('./components/CalendarView').then((m) => ({ default: m.CalendarView })));
const NotesView = lazy(() => import('./components/NotesView').then((m) => ({ default: m.NotesView })));
const QuickCompose = lazy(() => import('./components/QuickCompose').then((m) => ({ default: m.QuickCompose })));
const MdFileView = lazy(() => import('./components/MdFileView').then((m) => ({ default: m.MdFileView })));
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
/*
 * The aurora is an SVG with large Gaussian blurs. Drawn inline and animated, browsers (Safari
 * on iPhone/iPad especially) re-run the blur every frame, and every frosted panel above it
 * re-blurs too. As an <img> it is rasterized once and the drift only moves a bitmap.
 */
const AURORA_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1400 900" preserveAspectRatio="xMidYMid slice"><defs><filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="46"/></filter><filter id="s" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14"/></filter><linearGradient id="a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#076DD2" stop-opacity="0"/><stop offset=".45" stop-color="#3C93F0" stop-opacity=".75"/><stop offset=".7" stop-color="#A9DEFF" stop-opacity=".9"/><stop offset="1" stop-color="#0748BC" stop-opacity="0"/></linearGradient><linearGradient id="c" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#A9DEFF" stop-opacity="0"/><stop offset=".55" stop-color="#E6F6FF" stop-opacity=".85"/><stop offset="1" stop-color="#A9DEFF" stop-opacity="0"/></linearGradient></defs><ellipse cx="760" cy="250" rx="620" ry="110" fill="url(#a)" filter="url(#b)" transform="rotate(-9 760 250)"/><ellipse cx="820" cy="240" rx="430" ry="22" fill="url(#c)" filter="url(#s)" transform="rotate(-9 820 240)"/><ellipse cx="1180" cy="120" rx="260" ry="160" fill="#0748BC" opacity=".55" filter="url(#b)"/><ellipse cx="300" cy="700" rx="380" ry="200" fill="#076DD2" opacity=".18" filter="url(#b)"/></svg>`;
const AURORA_SRC = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(AURORA_SVG)}`;

function Aurora({ editor }: { editor: boolean }) {
  const [hidden, setHidden] = useState(document.hidden);
  useEffect(() => {
    const h = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, []);
  return (
    <div className={`aurora ${editor ? 'editor-mode' : ''} ${hidden ? 'paused' : ''}`} aria-hidden="true">
      <img className="drift" src={AURORA_SRC} alt="" decoding="async" draggable={false} />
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
  const composeOpen = useApp((s) => s.composeOpen);
  const lang = useApp((s) => s.settings.lang);
  const sideHidden = useApp((s) => s.sidebarCollapsed);
  const mdFile = useMdFile((s) => s.file);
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
        openCompose();
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        useApp.setState({ searchOpen: true });
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  // the quick-note sheet loads in the background so ⌥N / the pen button open it at once
  // (on phones the keyboard only rises when focus happens inside the tap)
  useEffect(() => {
    if (!ready) return;
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 600));
    ric(() => void preloadCompose());
  }, [ready]);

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
    <div className={`app ${editor ? 'in-editor' : ''} ${route.name === 'notes' ? 'in-notes' : ''} ${(editor || route.name === 'notes') && sideHidden ? 'side-hidden' : ''}`}>
      <Aurora editor={editor} />
      <Sidebar />
      <main className="app-main" id="main">
        {!online && (
          <div className="offline-bar" role="status">
            <IcCloudOff size={16} /> {tt('offline')}
          </div>
        )}
        <Suspense fallback={<div className="view-loading" aria-label={t('saving')} />}>
          {editor ? <EditorView /> : route.name === 'settings' ? <SettingsView /> : route.name === 'calendar' ? <CalendarView /> : route.name === 'notes' ? <NotesView /> : <LibraryView />}
        </Suspense>
      </main>
      {studio && <CoverStudio />}
      {searchOpen && <SearchPanel />}
      {composeOpen && (
        <Suspense fallback={null}>
          <QuickCompose />
        </Suspense>
      )}
      {mdFile && (
        <Suspense fallback={null}>
          <MdFileView />
        </Suspense>
      )}
      <PickerHost />
      <MenuHost />
      <DialogHost />
      <LockHost />
      <ShareHost />
      <ToastHost />
    </div>
  );
}
