import { useEffect, useRef, useState } from 'react';
import * as DB from '../lib/db';
import { confirmDialog, useApp, useT } from '../lib/store';
import { formatDuration } from '../lib/text';
import type { Recording } from '../lib/types';
import { IcBookmarkFill, IcClose, IcMic, IcPause, IcPlay, IcRestore, IcStop, IcTrash } from '../components/Icons';
import { assetUrl } from './render';
import { pauseRecording, resumeRecording, startRecording, stopRecording, useRec } from './audio';
import type { DocSession } from './session';
import { useSessionVersion } from './session';
import { setEditor, useEditor } from './state';

export function PanelShell({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  const t = useT();
  return (
    <aside className="side-panel" aria-label={title}>
      <header>
        <h2>{title}</h2>
        <button className="icon-btn sm" onClick={onClose} aria-label={t('close')}>
          <IcClose size={18} />
        </button>
      </header>
      <div className="side-panel-body">{children}</div>
    </aside>
  );
}

export function OutlinePanel({ session, onOpen }: { session: DocSession; onOpen: (id: string) => void }) {
  const t = useT();
  useSessionVersion(session);
  const pages = session.orderedPages();
  const items = pages.map((p, i) => ({ p, i })).filter(({ p }) => p.bookmarked || p.title);
  return (
    <PanelShell title={t('outline')} onClose={() => setEditor({ panel: null })}>
      {items.length === 0 && <p className="muted pad">{t('noBookmarks')}</p>}
      <ul className="outline-list">
        {items.map(({ p, i }) => (
          <li key={p.id}>
            <button className="outline-item" onClick={() => onOpen(p.id)}>
              <span className="ol-no">{i + 1}</span>
              <span className="ol-title">{p.title || `${t('page')} ${i + 1}`}</span>
              {p.bookmarked && <IcBookmarkFill size={14} />}
            </button>
          </li>
        ))}
      </ul>
    </PanelShell>
  );
}

export function TrashPanel({ session }: { session: DocSession }) {
  const t = useT();
  useSessionVersion(session);
  const pages = session.trashedPages();
  return (
    <PanelShell title={t('pageTrash')} onClose={() => setEditor({ panel: null })}>
      {pages.length === 0 && <p className="muted pad">{t('noDeletedPages')}</p>}
      <ul className="outline-list">
        {pages.map((p) => (
          <li key={p.id} className="trash-row">
            <span className="ol-title">{p.title || t('untitled')}</span>
            <button className="btn btn-sm" onClick={() => session.restorePage(p.id)}>
              <IcRestore size={16} /> {t('restore')}
            </button>
          </li>
        ))}
      </ul>
    </PanelShell>
  );
}

export function RecorderBar({ notebookId }: { notebookId: string }) {
  const t = useT();
  const rec = useRec();
  if (rec.status === 'idle' || rec.notebookId !== notebookId) return null;
  return (
    <div className="rec-bar" role="status" aria-live="polite">
      <span className={`rec-dot ${rec.status === 'recording' ? 'on' : ''}`} style={{ transform: `scale(${1 + rec.level * 0.8})` }} />
      <span className="rec-label">{rec.status === 'paused' ? t('paused') : t('recording')}</span>
      <span className="rec-time">{formatDuration(rec.elapsed)}</span>
      {rec.status === 'recording' ? (
        <button className="icon-btn sm" onClick={pauseRecording} aria-label={t('pause')}>
          <IcPause size={18} />
        </button>
      ) : (
        <button className="icon-btn sm" onClick={resumeRecording} aria-label={t('resume')} disabled={rec.status === 'saving'}>
          <IcPlay size={18} />
        </button>
      )}
      <button className="icon-btn sm" onClick={() => void stopRecording(true)} aria-label={t('stopSave')} disabled={rec.status === 'saving'}>
        <IcStop size={18} />
      </button>
      <button
        className="icon-btn sm"
        aria-label={t('discard')}
        disabled={rec.status === 'saving'}
        onClick={async () => {
          if (await confirmDialog(t('discard'), undefined, { danger: true })) void stopRecording(false);
        }}
      >
        <IcTrash size={18} />
      </button>
    </div>
  );
}

/** Audio list + player. Playback drives `play.t` so later ink is dimmed; tapping ink seeks. */
export function AudioPanel({ session }: { session: DocSession }) {
  const t = useT();
  const [list, setList] = useState<Recording[] | null>(null);
  const [cur, setCur] = useState<Recording | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const play = useEditor((s) => s.play);
  const seekByInk = useEditor((s) => s.seekByInk);
  const rec = useRec();
  const lang = useApp((s) => s.settings.lang);
  void lang;

  useEffect(() => {
    let live = true;
    const load = () => DB.getRecordings(session.notebookId).then((r) => live && setList(r.sort((a, b) => b.createdAt - a.createdAt)));
    load();
    const h = (e: Event) => (e as CustomEvent).detail?.notebookId === session.notebookId && load();
    window.addEventListener('kim:recordings-changed', h);
    return () => {
      live = false;
      window.removeEventListener('kim:recordings-changed', h);
    };
  }, [session.notebookId]);

  const select = async (r: Recording, at = 0) => {
    const el = audio.current;
    if (!el) return;
    if (cur?.id !== r.id) {
      const url = await assetUrl(r.assetId);
      if (!url) return;
      el.src = url;
      setCur(r);
    }
    el.currentTime = at / 1000;
    setEditor({ play: { recId: r.id, t: at, playing: true }, seekByInk: true });
    try {
      await el.play();
    } catch {
      /* autoplay blocked */
    }
  };

  // seek-by-ink
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<{ recId: string; t: number }>).detail;
      const r = list?.find((x) => x.id === d.recId);
      if (r && useEditor.getState().seekByInk) void select(r, Math.max(0, d.t - 1500));
    };
    window.addEventListener('kim:seek', h);
    return () => window.removeEventListener('kim:seek', h);
  });

  useEffect(() => () => setEditor({ play: null }), []);

  return (
    <PanelShell title={t('recordings')} onClose={() => setEditor({ panel: null, play: null })}>
      <div className="audio-actions">
        {rec.status === 'idle' ? (
          <button className="btn btn-primary" onClick={() => void startRecording(session.notebookId)}>
            <IcMic size={18} /> {t('record')}
          </button>
        ) : (
          <RecorderBar notebookId={session.notebookId} />
        )}
      </div>
      <audio
        ref={audio}
        className="sr-only"
        onTimeUpdate={(e) => {
          const p = useEditor.getState().play;
          if (p && cur) setEditor({ play: { ...p, t: e.currentTarget.currentTime * 1000 } });
        }}
        onPlay={() => {
          const p = useEditor.getState().play;
          if (p) setEditor({ play: { ...p, playing: true } });
        }}
        onPause={() => {
          const p = useEditor.getState().play;
          if (p) setEditor({ play: { ...p, playing: false } });
        }}
        onEnded={() => setEditor({ play: null })}
      />
      {cur && play?.recId === cur.id && (
        <div className="player">
          <button
            className="icon-btn"
            aria-label={play.playing ? t('pause') : t('play')}
            onClick={() => (play.playing ? audio.current?.pause() : void audio.current?.play())}
          >
            {play.playing ? <IcPause size={20} /> : <IcPlay size={20} />}
          </button>
          <input
            type="range"
            min={0}
            max={cur.duration}
            value={Math.min(play.t, cur.duration)}
            aria-label={cur.title}
            onChange={(e) => {
              const v = +e.target.value;
              if (audio.current) audio.current.currentTime = v / 1000;
              setEditor({ play: { ...play, t: v } });
            }}
          />
          <span className="rec-time">{formatDuration(play.t)} / {formatDuration(cur.duration)}</span>
        </div>
      )}
      <label className="check-row">
        <input type="checkbox" checked={seekByInk} onChange={(e) => setEditor({ seekByInk: e.target.checked })} />
        {t('tapStrokeToPlay')}
      </label>
      {list && list.length === 0 && <p className="muted pad">{t('replayHint')}</p>}
      <ul className="outline-list">
        {list?.map((r) => (
          <li key={r.id} className={`rec-row ${cur?.id === r.id ? 'active' : ''}`}>
            <button className="outline-item" onClick={() => void select(r)}>
              <IcPlay size={16} />
              <span className="ol-title">{r.title}</span>
              <span className="muted">{formatDuration(r.duration)}</span>
            </button>
            <button
              className="icon-btn sm"
              aria-label={`${t('delete')} ${r.title}`}
              onClick={async () => {
                if (!(await confirmDialog(t('confirmPurge'), r.title, { danger: true }))) return;
                if (cur?.id === r.id) {
                  audio.current?.pause();
                  setCur(null);
                  setEditor({ play: null });
                }
                await DB.deleteRecording(r);
                setList((l) => l?.filter((x) => x.id !== r.id) ?? null);
              }}
            >
              <IcTrash size={16} />
            </button>
          </li>
        ))}
      </ul>
    </PanelShell>
  );
}
