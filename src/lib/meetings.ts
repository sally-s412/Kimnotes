/**
 * Calendar + meeting bot client. Talks to /api/calendar (see server/meet/handler.ts).
 * Everything here needs a KimNotes account; nothing is shown unless the server says the
 * feature is configured. Finished meetings become "Văn bản" documents in the library, so they
 * sync, search and share like any other note.
 */
import { create } from 'zustand';
import { createNotebook, newPage, openNotebook, t, toast } from './store';
import { newBlock } from './doc';
import type { DocBlock } from './types';

export interface CalEvent {
  id: string;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  meetUrl: string | null;
  link: string | null;
  location: string | null;
  attendees: number;
  declined: boolean;
  color?: string | null;
}
export interface Meeting {
  jobId: string;
  eventId: string | null;
  title: string;
  meetUrl: string;
  startsAt: number | null;
  status: string;
  message: string;
  ready: boolean;
  imported: boolean;
  /** seconds since the bot joined, from the worker (null until it reports) */
  elapsedSec?: number | null;
  /** names the bot has seen in the meeting so far */
  participants?: string[];
  createdAt: number;
}
export interface MeetingResult {
  title?: string;
  duration_sec?: number;
  participants?: string[];
  /** times in seconds; `t` is the whole second of `start` */
  transcript?: { t?: number | string; start?: number; end?: number; speaker?: string; text?: string }[];
  summary?: string;
  key_points?: string[];
}

interface MeetState {
  checked: boolean;
  calendar: boolean;
  bot: boolean;
  connected: boolean;
  googleEmail: string | null;
  meetings: Meeting[];
}
export const useMeet = create<MeetState>(() => ({ checked: false, calendar: false, bot: false, connected: false, googleEmail: null, meetings: [] }));

export class MeetError extends Error {
  status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
}

async function call<T>(op: string, opts: { body?: unknown; qs?: string } = {}): Promise<T> {
  const post = opts.body !== undefined;
  const r = await fetch(`/api/calendar?op=${op}${opts.qs ?? ''}`, {
    method: post ? 'POST' : 'GET',
    credentials: 'same-origin',
    headers: post ? { 'content-type': 'application/json', 'x-kim-sync': '1' } : {},
    body: post ? JSON.stringify(opts.body) : undefined,
  });
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new MeetError(r.status, String(j.code ?? 'error'));
  return j as T;
}

export async function checkMeet() {
  try {
    const s = await call<{ calendar: boolean; bot: boolean; connected: boolean; googleEmail?: string | null }>('status');
    useMeet.setState({ checked: true, calendar: !!s.calendar, bot: !!s.bot, connected: !!s.connected, googleEmail: s.googleEmail ?? null });
  } catch {
    useMeet.setState({ checked: true });
  }
}

export const connectGoogle = () => location.assign('/api/calendar?op=connect');
export async function disconnectGoogle() {
  await call('disconnect', { body: {} });
  useMeet.setState({ connected: false, googleEmail: null });
}
export const listEvents = (from: number, to: number) => call<{ events: CalEvent[] }>('events', { qs: `&from=${from}&to=${to}` }).then((r) => r.events);

/** `consent`: the person confirmed everyone agreed to recording, indefinite storage and the transcript going to Groq. */
export async function sendBot(meetUrl: string, title: string, ev: CalEvent | undefined, consent: true) {
  await call('bot-join', { body: { meetUrl, title, eventId: ev?.id, startsAt: ev?.start, consent } });
  await refreshMeetings();
  startMeetPolling();
}
export async function stopBot(jobId: string) {
  await call('bot-stop', { body: { jobId } });
  await refreshMeetings();
}
/**
 * Ask the server to fetch a failed job's result from the bot again (same job id; the bot does
 * not rejoin). Done → the full minutes are filed; still failing → the new message is shown.
 */
export async function refreshBotResult(jobId: string): Promise<Meeting> {
  const { meeting } = await call<{ meeting: Meeting }>('bot-refresh', { body: { jobId } });
  useMeet.setState((s) => ({ meetings: s.meetings.map((m) => (m.jobId === jobId ? meeting : m)) }));
  if (meeting.ready) await refreshMeetings();
  else if (isActive(meeting)) startMeetPolling();
  return meeting;
}
/** Bring back a meeting by its job id (never rejoins), then file its minutes if they are ready. */
export async function recoverBotJob(jobId: string): Promise<Meeting> {
  const { meeting } = await call<{ meeting: Meeting }>('bot-recover', { body: { jobId } });
  useMeet.setState((s) => ({ meetings: [meeting, ...s.meetings.filter((m) => m.jobId !== meeting.jobId)] }));
  if (meeting.ready) await refreshMeetings();
  else if (isActive(meeting)) startMeetPolling();
  return meeting;
}
export async function dismissMeeting(jobId: string) {
  await call('bot-dismiss', { body: { jobId } });
  useMeet.setState((s) => ({ meetings: s.meetings.filter((m) => m.jobId !== jobId) }));
}

export const isActive = (m: Meeting) => !['done', 'error', 'gone'].includes(m.status);

/** Whether the bot server answers /health (null: could not tell). */
export async function botHealth(): Promise<boolean | null> {
  try {
    return (await call<{ ok: boolean }>('bot-health')).ok;
  } catch {
    return null;
  }
}

const STEPS = ['joining', 'waiting', 'recording', 'uploading', 'transcribing', 'diarizing', 'summarizing', 'saving'] as const;
/**
 * What to show for a job. Worker messages such as "summarizing_failed: RuntimeError" are
 * turned into words; the raw text stays available as a tooltip.
 */
export function botMessage(m: Pick<Meeting, 'status' | 'message' | 'imported'>): { text: string; partial?: boolean } {
  if (m.imported) return { text: t(m.status === 'error' ? 'botPartialSaved' : 'botDone'), partial: m.status === 'error' };
  if (m.status === 'gone') return { text: t('botGone') };
  if (m.status === 'error') {
    const step = STEPS.find((s) => new RegExp(`\\b${s}`, 'i').test(m.message) || m.status === s);
    return { text: step ? t('botFailedAt', { step: t(`botStep_${step}`) }) : t('botFailed') };
  }
  return { text: m.message || t('botWorking') };
}

/** 75 → "1:15", 3725 → "1:02:05" */
export function clock(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

let importing = false;
export async function refreshMeetings() {
  const { meetings } = await call<{ meetings: Meeting[] }>('bot-list');
  useMeet.setState({ meetings });
  if (importing) return meetings;
  importing = true;
  try {
    for (const m of meetings.filter((x) => x.ready)) {
      try {
        const c = await call<{ meeting: Meeting; result: MeetingResult }>('bot-claim', { body: { jobId: m.jobId } });
        const nb = await saveMinutes(c.meeting, c.result ?? {});
        useMeet.setState((st) => ({ meetings: st.meetings.map((x) => (x.jobId === m.jobId ? { ...x, ready: false, imported: true } : x)) }));
        toast(t('meetMinutesSaved', { title: nb.title }), 'success', { label: t('open'), run: () => openNotebook(nb.id) });
      } catch (e) {
        if (!(e instanceof MeetError && e.status === 409)) throw e; // another device took it
      }
    }
  } finally {
    importing = false;
  }
  return meetings;
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Follow the bot while a meeting is in progress (only while the app is open). */
export function startMeetPolling() {
  if (timer) return;
  const tick = async () => {
    timer = null;
    let again = false;
    try {
      const ms = await refreshMeetings();
      again = ms.some(isActive);
    } catch (e) {
      // keep trying through network blips; stop when signed out or the feature is off
      again = !(e instanceof MeetError) || (e.status >= 500 && e.status !== 503);
    }
    // the worker is polled every 5 s while a meeting runs and the app is in front
    if (again) timer = setTimeout(() => void tick(), document.hidden ? 60_000 : 5_000);
  };
  timer = setTimeout(() => void tick(), 1500);
}

/* ───────── documents ───────── */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const p = (s: string) => newBlock('p', { html: esc(s) });
const fmtWhen = (ms: number) => new Date(ms).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtDur = (s: number) => t('meetDuration', { n: Math.max(1, Math.round(s / 60)) });

async function saveDoc(title: string, blocks: DocBlock[]) {
  const paper = { templateId: 'blank', size: 'A4', orientation: 'portrait' } as const;
  return createNotebook({
    title: title.slice(0, 120),
    folderId: null,
    kind: 'doc',
    paper,
    cover: { kind: 'preset', presetId: 'ledger-3', title: { show: true, font: 'serif', color: '#14203A', position: 'center' } },
    pages: [{ ...newPage('', paper), doc: blocks }],
  });
}

export function minutesBlocks(m: Pick<Meeting, 'title' | 'meetUrl' | 'startsAt' | 'createdAt'>, r: MeetingResult, failure: string | null = null): DocBlock[] {
  const b: DocBlock[] = [];
  const meta = [fmtWhen(m.startsAt ?? m.createdAt)];
  if (r.duration_sec) meta.push(fmtDur(r.duration_sec));
  b.push(p(meta.join(' · ')));
  if (failure) b.push(newBlock('callout', { html: esc(`${failure}. ${t('botPartialNote')}`) }));
  b.push(newBlock('h2', { html: esc(t('meetSummary')) }));
  for (const para of (r.summary || t('meetNoSummary')).split(/\n{2,}/)) {
    for (const line of para.split('\n').map((x) => x.trim()).filter(Boolean)) {
      const li = line.match(/^[-*•]\s+(.*)$/);
      b.push(li ? newBlock('li', { html: esc(li[1]) }) : p(line.replace(/^#+\s*/, '')));
    }
  }
  if (r.key_points?.length) {
    b.push(newBlock('h2', { html: esc(t('meetKeyPoints')) }));
    for (const k of r.key_points) b.push(newBlock('check', { html: esc(String(k)), checked: false }));
  }
  if (r.participants?.length) {
    b.push(newBlock('h2', { html: esc(t('meetParticipants')) }));
    for (const who of r.participants) b.push(newBlock('li', { html: esc(String(who)) }));
  }
  if (r.transcript?.length) {
    b.push(newBlock('divider'));
    b.push(newBlock('h2', { html: esc(t('meetTranscript')) }));
    for (const s of r.transcript) {
      const sec = typeof s.start === 'number' ? s.start : typeof s.t === 'number' ? s.t : Number.NaN;
      const time = Number.isFinite(sec) ? clock(sec) : typeof s.t === 'string' ? s.t : '';
      b.push(newBlock('p', { html: `<b>${esc([time, s.speaker].filter(Boolean).join(' · '))}</b>${time || s.speaker ? ': ' : ''}${esc(s.text ?? '')}` }));
    }
  }
  b.push(newBlock('divider'));
  b.push(p(`${t('meetSource')}: ${m.meetUrl}`));
  return b;
}

export const saveMinutes = (m: Meeting, r: MeetingResult) =>
  saveDoc(`${t('meetMinutesPrefix')}: ${m.title || r.title || 'Google Meet'}`, minutesBlocks(m, r, m.status === 'error' ? botMessage({ ...m, imported: false }).text : null));

/** A blank meeting-notes document for an event, to type in during the meeting. */
export async function meetingNote(ev: CalEvent) {
  const blocks: DocBlock[] = [p(ev.allDay ? new Date(ev.start).toLocaleDateString() : fmtWhen(ev.start))];
  if (ev.meetUrl) blocks.push(p(`Google Meet: ${ev.meetUrl}`));
  blocks.push(newBlock('h2', { html: esc(t('meetAgenda')) }), newBlock('li'), newBlock('h2', { html: esc(t('meetNotes')) }), newBlock('p'), newBlock('h2', { html: esc(t('meetActions')) }), newBlock('check'));
  const nb = await saveDoc(ev.title || t('meetUntitled'), blocks);
  openNotebook(nb.id);
}
