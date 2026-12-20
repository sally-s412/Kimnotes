// Audio recording synced with ink. Each stroke/text created while recording
// stores {recId, t} so playback can replay ink and tapping ink seeks audio.
import { create } from 'zustand';
import * as DB from '../lib/db';
import { t, toast } from '../lib/store';
import { uid } from '../lib/text';

interface RecState {
  status: 'idle' | 'recording' | 'paused' | 'saving';
  recId: string | null;
  notebookId: string | null;
  elapsed: number;
  level: number;
}

export const useRec = create<RecState>(() => ({ status: 'idle', recId: null, notebookId: null, elapsed: 0, level: 0 }));

let media: MediaRecorder | null = null;
let stream: MediaStream | null = null;
let chunks: Blob[] = [];
let startedAt = 0;
let pausedTotal = 0;
let pausedAt = 0;
let tick: ReturnType<typeof setInterval> | null = null;
let analyser: AnalyserNode | null = null;
let audioCtx: AudioContext | null = null;
let interrupted = false;

function elapsedNow() {
  const s = useRec.getState().status;
  if (s === 'paused') return pausedAt - startedAt - pausedTotal;
  return Date.now() - startedAt - pausedTotal;
}

/** Ink timestamp for the current recording, if any. */
export function currentRecRef(notebookId: string) {
  const s = useRec.getState();
  if (s.status !== 'recording' || s.notebookId !== notebookId || !s.recId) return undefined;
  return { recId: s.recId, t: elapsedNow() };
}

function pickMime() {
  const cands = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'];
  for (const c of cands) if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(c)) return c;
  return '';
}

export async function startRecording(notebookId: string) {
  if (useRec.getState().status !== 'idle') return;
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    toast(t('micUnavailable'), 'error');
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (e) {
    const name = (e as DOMException).name;
    toast(name === 'NotAllowedError' || name === 'SecurityError' ? t('micDenied') : t('micUnavailable'), 'error');
    return;
  }
  const mime = pickMime();
  chunks = [];
  interrupted = false;
  media = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  media.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
  media.onerror = () => {
    interrupted = true;
    void stopRecording(true);
  };
  // phone call / device unplugged ends the track: save what we have
  stream.getAudioTracks().forEach((tr) => (tr.onended = () => ((interrupted = true), void stopRecording(true))));
  media.start(1000); // 1s chunks so an interruption loses at most ~1s
  startedAt = Date.now();
  pausedTotal = 0;
  useRec.setState({ status: 'recording', recId: uid(), notebookId, elapsed: 0 });
  try {
    audioCtx = new AudioContext();
    const src = audioCtx.createMediaStreamSource(stream);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    src.connect(analyser);
  } catch {
    analyser = null;
  }
  const buf = new Uint8Array(128);
  tick = setInterval(() => {
    let level = 0;
    if (analyser) {
      analyser.getByteTimeDomainData(buf);
      let peak = 0;
      for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
      level = peak / 128;
    }
    useRec.setState({ elapsed: elapsedNow(), level });
  }, 200);
}

export function pauseRecording() {
  if (useRec.getState().status !== 'recording' || !media) return;
  media.pause();
  pausedAt = Date.now();
  useRec.setState({ status: 'paused' });
}
export function resumeRecording() {
  if (useRec.getState().status !== 'paused' || !media) return;
  media.resume();
  pausedTotal += Date.now() - pausedAt;
  useRec.setState({ status: 'recording' });
}

function cleanup() {
  if (tick) clearInterval(tick);
  tick = null;
  stream?.getTracks().forEach((tr) => {
    tr.onended = null;
    tr.stop();
  });
  stream = null;
  void audioCtx?.close().catch(() => {});
  audioCtx = null;
  analyser = null;
  media = null;
}

export async function stopRecording(save = true): Promise<void> {
  const s = useRec.getState();
  if (s.status === 'idle' || s.status === 'saving' || !media) return;
  const duration = elapsedNow();
  useRec.setState({ status: 'saving' });
  const m = media;
  await new Promise<void>((res) => {
    if (m.state === 'inactive') return res();
    m.onstop = () => res();
    try {
      m.stop();
    } catch {
      res();
    }
  });
  const type = m.mimeType || 'audio/webm';
  cleanup();
  if (save && chunks.length && s.recId && s.notebookId) {
    const blob = new Blob(chunks, { type });
    try {
      await DB.putRecording(
        { id: s.recId, notebookId: s.notebookId, assetId: s.recId + '-a', title: new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(startedAt), createdAt: startedAt, duration },
        { id: s.recId + '-a', mime: type, blob, createdAt: Date.now() },
      );
      toast(interrupted ? t('recInterrupted') : t('recSaved'), interrupted ? 'info' : 'success');
      window.dispatchEvent(new CustomEvent('kim:recordings-changed', { detail: { notebookId: s.notebookId } }));
    } catch (e) {
      toast(`${t('saveError')}: ${(e as Error).message}`, 'error');
    }
  }
  chunks = [];
  useRec.setState({ status: 'idle', recId: null, notebookId: null, elapsed: 0, level: 0 });
}

// app hidden for long → keep recording (browsers may suspend); on page unload save
window.addEventListener('pagehide', () => {
  if (useRec.getState().status !== 'idle') void stopRecording(true);
});
