/**
 * "Lịch": upcoming Google Calendar events with a Meet link, a manual button to send the
 * recording bot, and the list of meetings the bot is handling. Hidden unless the server has
 * Google and/or the bot configured; needs a KimNotes account.
 */
import { useCallback, useEffect, useState } from 'react';
import { confirmDialog, navigate, toast, useApp, useT } from '../lib/store';
import { useSync } from '../lib/sync';
import {
  checkMeet,
  connectGoogle,
  disconnectGoogle,
  dismissMeeting,
  isActive,
  listEvents,
  meetingNote,
  MeetError,
  refreshMeetings,
  sendBot,
  startMeetPolling,
  stopBot,
  useMeet,
  type CalEvent,
} from '../lib/meetings';
import type { Key } from '../lib/i18n';
import { IcCalendar, IcClose, IcMenu, IcMic, IcPen, IcRefresh, IcStop, IcVideo } from './Icons';

const DAYS = 14;
const dayKey = (ms: number) => new Date(ms).toDateString();

function botErrorKey(e: unknown): Key {
  const code = e instanceof MeetError ? e.message : '';
  if (code === 'bot_busy') return 'botErrBusy';
  if (code === 'bot_too_many') return 'botErrTooMany';
  if (code === 'bot_unreachable') return 'botErrUnreachable';
  if (code === 'bad_meet_url') return 'botErrUrl';
  return 'botErr';
}

export function CalendarView() {
  const t = useT();
  const lang = useApp((s) => s.settings.lang);
  const user = useSync((s) => s.user);
  const meet = useMeet();
  const [events, setEvents] = useState<CalEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [paste, setPaste] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  // result of the Google consent screen comes back as #/calendar?google=…
  useEffect(() => {
    const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
    const r = q.get('google');
    if (!r) return;
    const msg: Record<string, Key> = { connected: 'calConnected', denied: 'calDenied', expired: 'calExpired', failed: 'calFailed', scope: 'calScope' };
    if (msg[r]) toast(t(msg[r]), r === 'connected' ? 'success' : 'error');
    history.replaceState(null, '', '#/calendar');
    void checkMeet();
  }, [t]);

  const load = useCallback(async () => {
    if (!user || !meet.connected) return;
    setLoading(true);
    setError(null);
    try {
      const from = new Date();
      from.setHours(0, 0, 0, 0);
      setEvents(await listEvents(from.getTime(), from.getTime() + DAYS * 86400_000));
    } catch (e) {
      if (e instanceof MeetError && (e.message === 'google_reconnect' || e.message === 'google_not_connected')) {
        setError(t('calReconnect'));
        void checkMeet();
      } else setError(t('calLoadError'));
    } finally {
      setLoading(false);
    }
  }, [user, meet.connected, t]);

  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (user && meet.bot) void refreshMeetings().then((ms) => ms.some(isActive) && startMeetPolling()).catch(() => {});
  }, [user, meet.bot]);

  const send = async (url: string, title: string, ev?: CalEvent) => {
    if (busy) return;
    if (!(await confirmDialog(t('botConsentTitle'), t('botConsentMsg', { title: title || url }), { okLabel: t('botSend') }))) return;
    setBusy(ev?.id ?? 'paste');
    try {
      await sendBot(url, title, ev);
      toast(t('botSent'), 'success');
      if (!ev) setPaste('');
    } catch (e) {
      toast(t(botErrorKey(e)), 'error');
    } finally {
      setBusy(null);
    }
  };

  const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
  const dayLabel = (ms: number) => {
    const today = new Date();
    if (dayKey(ms) === today.toDateString()) return t('calToday');
    if (dayKey(ms) === new Date(today.getTime() + 86400_000).toDateString()) return t('calTomorrow');
    const s = new Date(ms).toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
  const groups: [string, CalEvent[]][] = [];
  for (const ev of (events ?? []).filter((e) => !e.declined)) {
    const k = dayKey(ev.start);
    const g = groups.find((x) => x[0] === k);
    if (g) g[1].push(ev);
    else groups.push([k, [ev]]);
  }
  const botFor = (ev: CalEvent) => meet.meetings.find((m) => m.eventId === ev.id && isActive(m));

  return (
    <div className="lib cal" data-testid="calendar">
      <div className="lib-head">
        <button className="icon-btn mobile-only" aria-label={t('menu')} onClick={() => useApp.setState({ mobileNavOpen: true })}>
          <IcMenu />
        </button>
        <h1 className="lib-title">{t('calendar')}</h1>
        {meet.connected && user && (
          <button className="btn btn-ghost" onClick={() => void load()} disabled={loading}>
            <IcRefresh size={18} /> {t('calRefresh')}
          </button>
        )}
      </div>

      {!user && (
        <section className="set-card">
          <p>{t('calNeedAccount')}</p>
          <button className="btn" onClick={() => navigate({ name: 'settings' })}>{t('settings')}</button>
        </section>
      )}

      {user && meet.calendar && !meet.connected && (
        <section className="set-card">
          <h2><IcCalendar size={20} /> {t('calConnectTitle')}</h2>
          <p className="muted">{t('calConnectDesc')}</p>
          <button className="btn btn-primary" onClick={connectGoogle} data-testid="cal-connect">{t('calConnect')}</button>
        </section>
      )}

      {user && meet.connected && (
        <section className="cal-agenda" aria-busy={loading}>
          {error && <p className="cal-error" role="alert">{error}</p>}
          {events && groups.length === 0 && !error && <p className="muted">{t('calNoEvents')}</p>}
          {groups.map(([k, evs]) => (
            <div className="cal-day" key={k}>
              <h2 className="cal-day-h">{dayLabel(evs[0].start)}</h2>
              {evs.map((ev) => {
                const running = botFor(ev);
                return (
                  <article className="cal-ev" key={ev.id} data-testid="cal-event">
                    <div className="cal-time">{ev.allDay ? t('calAllDay') : `${fmtTime(ev.start)}–${fmtTime(ev.end)}`}</div>
                    <div className="cal-body">
                      <strong className="cal-title">{ev.title || t('meetUntitled')}</strong>
                      {running && <span className="cal-bot-state"><IcMic size={14} /> {running.message || t('botWorking')}</span>}
                      <div className="cal-actions">
                        {ev.meetUrl && (
                          <a className="btn btn-sm" href={ev.meetUrl} target="_blank" rel="noopener noreferrer">
                            <IcVideo size={16} /> {t('calOpenMeet')}
                          </a>
                        )}
                        {ev.meetUrl && meet.bot && !running && (
                          <button className="btn btn-sm btn-primary" disabled={busy === ev.id} onClick={() => void send(ev.meetUrl!, ev.title, ev)}>
                            <IcMic size={16} /> {t('calSendBot')}
                          </button>
                        )}
                        <button className="btn btn-sm btn-ghost" onClick={() => void meetingNote(ev)}>
                          <IcPen size={16} /> {t('calMeetingNote')}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ))}
        </section>
      )}

      {user && meet.bot && (
        <section className="set-card cal-bot">
          <h2><IcMic size={20} /> {t('botTitle')}</h2>
          <p className="muted">{t('botDesc')}</p>
          <form
            className="cal-paste"
            onSubmit={(e) => {
              e.preventDefault();
              if (paste.trim()) void send(paste.trim(), '');
            }}
          >
            <input className="input" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={t('botPastePh')} aria-label={t('botPastePh')} inputMode="url" />
            <button className="btn btn-primary" disabled={!paste.trim() || busy === 'paste'}>{t('botSend')}</button>
          </form>
          {meet.meetings.length === 0 ? (
            <p className="muted">{t('botNone')}</p>
          ) : (
            <ul className="cal-jobs">
              {meet.meetings.map((m) => (
                <li key={m.jobId} className={`cal-job ${m.status}`} data-testid="bot-job">
                  <div>
                    <strong>{m.title || m.meetUrl.replace('https://', '')}</strong>
                    <span className="muted">
                      {m.imported ? t('botDone') : m.status === 'gone' ? t('botGone') : m.message || t('botWorking')}
                    </span>
                  </div>
                  {isActive(m) ? (
                    <button className="btn btn-sm" onClick={() => void stopBot(m.jobId).catch((e) => toast(t(botErrorKey(e)), 'error'))}>
                      <IcStop size={14} /> {t('botStop')}
                    </button>
                  ) : (
                    <button className="icon-btn sm" aria-label={t('botDismiss')} title={t('botDismiss')} onClick={() => void dismissMeeting(m.jobId).catch(() => {})}>
                      <IcClose size={16} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {user && meet.connected && meet.googleEmail !== undefined && (
        <p className="cal-foot muted">
          {meet.googleEmail ? t('calConnectedAs', { email: meet.googleEmail }) : ''}{' '}
          <button className="link-btn" onClick={() => void disconnectGoogle().catch(() => toast(t('calFailed'), 'error'))}>{t('calDisconnect')}</button>
        </p>
      )}
    </div>
  );
}
