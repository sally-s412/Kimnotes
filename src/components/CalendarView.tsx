/**
 * "Lịch": the user's Google Calendar in day, week, month and schedule views, with a mini month
 * for jumping around, event details in a popover, and the recording bot. Read-only: events are
 * edited in Google Calendar. Hidden unless the server has Google and/or the bot configured.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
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
  botHealth,
  botMessage,
  refreshBotResult,
  recoverBotJob,
  clock,
  startMeetPolling,
  stopBot,
  useMeet,
  type CalEvent,
  type Meeting,
} from '../lib/meetings';
import {
  addDays,
  addMonths,
  eventColor,
  isAllDayLike,
  layoutDay,
  onDay,
  sameDay,
  startOfDay,
  startOfMonth,
  startOfWeek,
  step,
  viewRange,
  type CalViewKind,
} from '../lib/calendarMath';
import type { Key } from '../lib/i18n';
import { IcCalendar, IcChevLeft, IcChevRight, IcClose, IcExternal, IcMenu, IcMic, IcPen, IcPlace, IcRefresh, IcStop, IcUsers, IcVideo } from './Icons';

const HOUR = 48; // px per hour in the time grid
const VIEW_KEY = 'kimnotes.calView';
const VIEWS: CalViewKind[] = ['day', 'week', 'month', 'schedule'];
const VIEW_LABEL: Record<CalViewKind, Key> = { day: 'calDay', week: 'calWeek', month: 'calMonth', schedule: 'calSchedule' };
const narrow = () => typeof matchMedia === 'function' && matchMedia('(max-width: 760px)').matches;

function botErrorKey(e: unknown): Key {
  const code = e instanceof MeetError ? e.message : '';
  if (code === 'bot_busy') return 'botErrBusy';
  if (code === 'bot_too_many') return 'botErrTooMany';
  if (code === 'bot_unreachable') return 'botErrUnreachable';
  if (code === 'bad_meet_url') return 'botErrUrl';
  if (code === 'bot_no_space') return 'botErrNoSpace';
  if (code === 'bot_auth') return 'botErrAuth';
  if (code === 'bot_bad_input') return 'botErrInput';
  if (code === 'bot_not_failed') return 'botErrNotFailed';
  if (code === 'bad_job_id' || code === 'not_found') return 'botErrJobNotFound';
  return 'botErr';
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* ───────── formatting helpers bound to the UI language ───────── */
function useFmt() {
  const lang = useApp((s) => s.settings.lang);
  return useMemo(() => {
    const f = (ms: number, o: Intl.DateTimeFormatOptions) => new Date(ms).toLocaleString(lang, o);
    const time = (ms: number) => f(ms, { hour: '2-digit', minute: '2-digit', hour12: lang === 'en' ? undefined : false });
    return {
      lang,
      time,
      span: (e: CalEvent) => `${time(e.start)} – ${time(e.end)}`,
      weekdayShort: (ms: number) => f(ms, { weekday: 'short' }).toUpperCase(),
      weekdayNarrow: (ms: number) => f(ms, { weekday: 'narrow' }),
      monthYear: (ms: number) => cap(f(ms, { month: 'long', year: 'numeric' })),
      monthShort: (ms: number) => f(ms, { month: 'short' }),
      fullDate: (ms: number) => cap(f(ms, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })),
      dayMonth: (ms: number) => cap(f(ms, { weekday: 'long', day: 'numeric', month: 'long' })),
      hour: (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString(lang, { hour: 'numeric', minute: lang === 'en' ? undefined : '2-digit', hour12: lang === 'en' ? true : false }),
    };
  }, [lang]);
}
type Fmt = ReturnType<typeof useFmt>;

function rangeLabel(view: CalViewKind, anchor: number, fmt: Fmt) {
  if (view === 'day') return narrow() ? fmt.monthYear(anchor) : fmt.fullDate(anchor);
  if (view === 'month') return fmt.monthYear(anchor);
  const { from, to } = viewRange(view, anchor);
  const last = addDays(to, -1);
  if (new Date(from).getMonth() === new Date(last).getMonth()) return fmt.monthYear(from);
  const y = new Date(last).getFullYear();
  return `${cap(fmt.monthShort(from))} – ${cap(fmt.monthShort(last))} ${y}`;
}

/* ───────── the view ───────── */
export function CalendarView() {
  const t = useT();
  const fmt = useFmt();
  const user = useSync((s) => s.user);
  const meet = useMeet();
  const [view, setViewState] = useState<CalViewKind>(() => {
    const v = localStorage.getItem(VIEW_KEY) as CalViewKind | null;
    return v && VIEWS.includes(v) ? v : narrow() ? 'day' : 'week';
  });
  const [anchor, setAnchor] = useState(() => startOfDay(Date.now()));
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ ev: CalEvent; rect: DOMRect } | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const cache = useRef(new Map<string, CalEvent[]>());

  const setView = (v: CalViewKind) => {
    setViewState(v);
    localStorage.setItem(VIEW_KEY, v);
  };
  const range = useMemo(() => viewRange(view, anchor), [view, anchor]);
  const showCalendar = !!user && meet.connected;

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

  // fetch the visible range (cached per range; Refresh empties the cache)
  useEffect(() => {
    if (!showCalendar) return;
    const key = `${range.from}-${range.to}`;
    const hit = cache.current.get(key);
    if (hit) {
      setEvents(hit);
      setLoading(false);
      return;
    }
    let live = true;
    setLoading(true);
    setError(null);
    listEvents(range.from, range.to)
      .then((evs) => {
        cache.current.set(key, evs);
        if (live) setEvents(evs);
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof MeetError && (e.message === 'google_reconnect' || e.message === 'google_not_connected')) {
          setError(t('calReconnect'));
          void checkMeet();
        } else setError(t('calLoadError'));
      })
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [showCalendar, range.from, range.to, reloadTick, t]);

  useEffect(() => {
    if (user && meet.bot) void refreshMeetings().then((ms) => ms.some(isActive) && startMeetPolling()).catch(() => {});
  }, [user, meet.bot]);

  const reload = () => {
    cache.current.clear();
    setReloadTick((n) => n + 1);
  };
  const go = useCallback((dir: 1 | -1) => setAnchor((a) => step(view, a, dir)), [view]);
  const today = () => setAnchor(startOfDay(Date.now()));
  const openDay = (d: number) => {
    setAnchor(d);
    setView('day');
  };

  // keyboard: t today, d/w/m/a views, ←/→ or j/k to move, Esc closes the popover
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || el.closest('input, textarea, [contenteditable="true"], [role="dialog"]')) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') return setSelected(null);
      if (!showCalendar) return;
      const views: Record<string, CalViewKind> = { d: 'day', w: 'week', m: 'month', a: 'schedule' };
      if (k === 't') today();
      else if (views[k]) setView(views[k]);
      else if (k === 'arrowleft' || k === 'k') go(-1);
      else if (k === 'arrowright' || k === 'j') go(1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const send = async (url: string, title: string, ev?: CalEvent) => {
    if (busy) return false;
    if (!(await confirmDialog(t('botConsentTitle'), t('botConsentMsg', { title: title || url }), { okLabel: t('botConsentOk') }))) return false;
    setBusy(ev?.id ?? 'paste');
    try {
      await sendBot(url, title, ev, true);
      toast(t('botSent'), 'success');
      return true;
    } catch (e) {
      toast(t(botErrorKey(e)), 'error');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const visible = events.filter((e) => !e.declined);
  const botFor = (ev: CalEvent) => meet.meetings.find((m) => m.eventId === ev.id && isActive(m));
  const select = (ev: CalEvent, el: HTMLElement) => setSelected({ ev, rect: el.getBoundingClientRect() });

  const panel = user && meet.bot ? <BotPanel send={send} busy={busy} /> : null;
  const rail = (
    <aside className="cal-rail" aria-label={t('calendar')}>
      {showCalendar && <MiniMonth anchor={anchor} range={range} fmt={fmt} onPick={(d) => setAnchor(d)} />}
      {/* without a connected calendar the panel sits in the main column instead (shown once) */}
      {showCalendar && panel}
      {showCalendar && (
        <p className="cal-foot muted">
          {meet.googleEmail ? t('calConnectedAs', { email: meet.googleEmail }) : ''}{' '}
          <button className="link-btn" onClick={() => void disconnectGoogle().catch(() => toast(t('calFailed'), 'error'))}>
            {t('calDisconnect')}
          </button>
        </p>
      )}
    </aside>
  );

  return (
    <div className="cal" data-testid="calendar">
      <header className="cal-top">
        <button className="icon-btn mobile-only" aria-label={t('menu')} onClick={() => useApp.setState({ mobileNavOpen: true })}>
          <IcMenu />
        </button>
        <h1 className="cal-h1">
          <IcCalendar size={26} /> <span>{t('calendar')}</span>
        </h1>
        {showCalendar && (
          <>
            <span className="cal-break" />
            <button className="btn btn-sm cal-today" onClick={today}>
              {t('calGoToday')}
            </button>
            <div className="cal-nav">
              <button className="icon-btn" aria-label={t('calPrev')} title={t('calPrev')} onClick={() => go(-1)}>
                <IcChevLeft />
              </button>
              <button className="icon-btn" aria-label={t('calNext')} title={t('calNext')} onClick={() => go(1)}>
                <IcChevRight />
              </button>
            </div>
            <h2 className="cal-range" aria-live="polite" data-testid="cal-range">
              {rangeLabel(view, anchor, fmt)}
            </h2>
            <span className="cal-spacer" />
            <button className={`icon-btn cal-reload ${loading ? 'spin' : ''}`} aria-label={t('calRefresh')} title={t('calRefresh')} onClick={reload} disabled={loading}>
              <IcRefresh size={20} />
            </button>
            <div className="seg cal-views" role="group" aria-label={t('calViews')}>
              {VIEWS.map((v) => (
                <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>
                  {t(VIEW_LABEL[v])}
                </button>
              ))}
            </div>
          </>
        )}
        {panel && (
          <button className={`icon-btn cal-panel-btn ${panelOpen ? 'on' : ''}`} aria-label={t('botTitle')} title={t('botTitle')} aria-expanded={panelOpen} onClick={() => setPanelOpen(!panelOpen)}>
            <IcMic />
            {meet.meetings.some(isActive) && <span className="cal-rec-dot" />}
          </button>
        )}
      </header>
      {loading && <div className="cal-progress" role="progressbar" aria-label={t('calRefresh')} />}

      <div className={`cal-body ${panelOpen ? 'panel-open' : ''}`}>
        {rail}
        <main className="cal-main" aria-busy={loading}>
          {!user && (
            <section className="cal-card">
              <p>{t('calNeedAccount')}</p>
              <button className="btn" onClick={() => navigate({ name: 'settings' })}>
                {t('settings')}
              </button>
            </section>
          )}
          {user && meet.calendar && !meet.connected && (
            <section className="cal-card">
              <h2>
                <IcCalendar size={20} /> {t('calConnectTitle')}
              </h2>
              <p className="muted">{t('calConnectDesc')}</p>
              <button className="btn btn-primary" onClick={connectGoogle} data-testid="cal-connect">
                {t('calConnect')}
              </button>
            </section>
          )}
          {user && !meet.connected && panel && <div className="cal-panel-inline">{panel}</div>}
          {showCalendar && error && (
            <p className="cal-error" role="alert">
              {error}
            </p>
          )}
          {showCalendar && (
            <Swipe onSwipe={go}>
              {view === 'month' ? (
                <MonthGrid days={range.days} anchor={anchor} events={visible} fmt={fmt} onSelect={select} onDay={openDay} botFor={botFor} />
              ) : view === 'schedule' ? (
                <Schedule days={range.days} events={visible} fmt={fmt} onSelect={select} onDay={openDay} botFor={botFor} />
              ) : (
                <TimeGrid days={range.days} events={visible} fmt={fmt} onSelect={select} onDay={openDay} botFor={botFor} />
              )}
            </Swipe>
          )}
        </main>
      </div>

      {selected && (
        <EventPopover
          ev={selected.ev}
          rect={selected.rect}
          fmt={fmt}
          bot={botFor(selected.ev)}
          canBot={meet.bot}
          busy={busy === selected.ev.id}
          onClose={() => setSelected(null)}
          onSend={async () => {
            if (selected.ev.meetUrl && (await send(selected.ev.meetUrl, selected.ev.title, selected.ev))) setSelected(null);
          }}
          onNote={() => {
            setSelected(null);
            void meetingNote(selected.ev);
          }}
        />
      )}
    </div>
  );
}

/* ───────── swipe left/right on touch screens ───────── */
function Swipe({ onSwipe, children }: { onSwipe: (dir: 1 | -1) => void; children: ReactNode }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      className="cal-swipe"
      onTouchStart={(e) => (start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const s = start.current;
        start.current = null;
        if (!s) return;
        const dx = e.changedTouches[0].clientX - s.x;
        const dy = e.changedTouches[0].clientY - s.y;
        if (Math.abs(dx) > 70 && Math.abs(dy) < 50) onSwipe(dx < 0 ? 1 : -1);
      }}
    >
      {children}
    </div>
  );
}

/* ───────── event chip / block ───────── */
interface EvProps {
  events: CalEvent[];
  fmt: Fmt;
  onSelect: (ev: CalEvent, el: HTMLElement) => void;
  onDay: (d: number) => void;
  botFor: (ev: CalEvent) => Meeting | undefined;
}

function evLabel(ev: CalEvent, fmt: Fmt, t: (k: Key) => string) {
  return `${ev.title || t('meetUntitled')}, ${ev.allDay ? t('calAllDay') : fmt.span(ev)}`;
}

function AllDayChip({ ev, fmt, onSelect, botFor }: { ev: CalEvent } & Omit<EvProps, 'events' | 'onDay'>) {
  const t = useT();
  return (
    <button className="cal-chip allday" style={{ ['--ev' as string]: eventColor(ev.color) }} onClick={(e) => onSelect(ev, e.currentTarget)} aria-label={evLabel(ev, fmt, t)} data-testid="cal-event">
      {botFor(ev) && <span className="cal-rec-dot" />}
      <span className="nm">{ev.title || t('meetUntitled')}</span>
    </button>
  );
}

/* ───────── day / week time grid ───────── */
function TimeGrid({ days, events, fmt, onSelect, onDay: openDay, botFor }: EvProps & { days: number[] }) {
  const t = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const hasToday = days.some((d) => sameDay(d, now));
  // open on the morning, or around now when today is visible
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const h = hasToday ? Math.max(0, new Date().getHours() + new Date().getMinutes() / 60 - 1.5) : 7;
    el.scrollTop = h * HOUR;
  }, [days.length, hasToday]);

  const allDay = days.map((d) => events.filter((e) => isAllDayLike(e) && onDay(e, d)));
  const anyAllDay = allDay.some((x) => x.length);
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const cols = { gridTemplateColumns: `var(--cal-gutter) repeat(${days.length}, minmax(0, 1fr))` };

  return (
    <div className={`cal-grid ${days.length === 1 ? 'one' : ''}`} data-testid="cal-grid">
      <div className="cal-grid-head" style={cols}>
        <div className="cal-gutter-head" />
        {days.map((d, i) => {
          const isToday = sameDay(d, now);
          return (
            <div key={d} className={`cal-dayhead ${isToday ? 'today' : ''}`}>
              <span className="wd">{fmt.weekdayShort(d)}</span>
              <button className="num" onClick={() => openDay(d)} aria-label={fmt.fullDate(d)} aria-current={isToday ? 'date' : undefined}>
                {new Date(d).getDate()}
              </button>
              {anyAllDay && (
                <div className="cal-allday">
                  {allDay[i].map((ev) => (
                    <AllDayChip key={ev.id} ev={ev} fmt={fmt} onSelect={onSelect} botFor={botFor} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="cal-scroll" ref={scroller}>
        <div className="cal-grid-body" style={{ ...cols, height: 24 * HOUR }}>
          <div className="cal-gutter">
            {hours.map((h) => (
              <span key={h} style={{ top: h * HOUR }}>
                {h ? fmt.hour(h) : ''}
              </span>
            ))}
          </div>
          {days.map((d) => (
            <div key={d} className={`cal-col ${sameDay(d, now) ? 'today' : ''}`}>
              {layoutDay(events, d).map((p) => {
                const ev = p.e;
                const bot = botFor(ev);
                const short = p.height < 40;
                return (
                  <button
                    key={ev.id}
                    className={`cal-block ${short ? 'short' : ''} ${ev.end < now ? 'past' : ''}`}
                    style={{
                      top: (p.top / 60) * HOUR,
                      height: (p.height / 60) * HOUR - 2,
                      left: `calc(${(p.col / p.cols) * 100}% + 2px)`,
                      width: `calc(${(1 / p.cols) * 100}% - 4px)`,
                      ['--ev' as string]: eventColor(ev.color),
                    }}
                    onClick={(e) => onSelect(ev, e.currentTarget)}
                    aria-label={evLabel(ev, fmt, t)}
                    data-testid="cal-event"
                  >
                    <span className="nm">
                      {bot && <span className="cal-rec-dot" />}
                      {ev.title || t('meetUntitled')}
                      {short && <span className="tm">, {fmt.time(ev.start)}</span>}
                    </span>
                    {!short && (
                      <span className="tm">
                        {fmt.span(ev)}
                        {ev.meetUrl && <IcVideo size={13} />}
                      </span>
                    )}
                  </button>
                );
              })}
              {sameDay(d, now) && <div className="cal-now" style={{ top: ((now - startOfDay(now)) / 3_600_000) * HOUR }} />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ───────── month grid ───────── */
function MonthGrid({ days, anchor, events, fmt, onSelect, onDay: openDay, botFor }: EvProps & { days: number[]; anchor: number }) {
  const t = useT();
  const month = new Date(anchor).getMonth();
  const now = Date.now();
  const MAX = 3;
  return (
    <div className="cal-month" data-testid="cal-month">
      {days.slice(0, 7).map((d) => (
        <div key={`h${d}`} className="cal-month-wd">
          {fmt.weekdayShort(d)}
        </div>
      ))}
      {days.map((d) => {
        const evs = events.filter((e) => onDay(e, d)).sort((a, b) => Number(isAllDayLike(b)) - Number(isAllDayLike(a)) || a.start - b.start);
        const extra = evs.length - MAX;
        return (
          <div key={d} className={`cal-cell ${new Date(d).getMonth() !== month ? 'out' : ''} ${sameDay(d, now) ? 'today' : ''}`}>
            <button className="num" onClick={() => openDay(d)} aria-label={fmt.fullDate(d)}>
              {new Date(d).getDate() === 1 ? `${new Date(d).getDate()} ${fmt.monthShort(d)}` : new Date(d).getDate()}
            </button>
            {evs.slice(0, extra > 0 ? MAX - 1 : MAX).map((ev) =>
              isAllDayLike(ev) ? (
                <AllDayChip key={ev.id} ev={ev} fmt={fmt} onSelect={onSelect} botFor={botFor} />
              ) : (
                <button key={ev.id} className="cal-chip" style={{ ['--ev' as string]: eventColor(ev.color) }} onClick={(e) => onSelect(ev, e.currentTarget)} aria-label={evLabel(ev, fmt, t)} data-testid="cal-event">
                  <span className="dot" />
                  <span className="tm">{fmt.time(ev.start)}</span>
                  <span className="nm">{ev.title || t('meetUntitled')}</span>
                  {botFor(ev) && <span className="cal-rec-dot" />}
                </button>
              ),
            )}
            {extra > 0 && (
              <button className="cal-more" onClick={() => openDay(d)}>
                {t('calMore', { n: extra + 1 })}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ───────── schedule (agenda) ───────── */
function Schedule({ days, events, fmt, onSelect, onDay: openDay, botFor }: EvProps & { days: number[] }) {
  const t = useT();
  const now = Date.now();
  const rows = days.map((d) => ({ d, evs: events.filter((e) => onDay(e, d)).sort((a, b) => Number(isAllDayLike(b)) - Number(isAllDayLike(a)) || a.start - b.start) })).filter((r) => r.evs.length);
  if (!rows.length) return <p className="muted cal-empty">{t('calNoEventsRange')}</p>;
  return (
    <ol className="cal-sched" data-testid="cal-schedule">
      {rows.map(({ d, evs }) => (
        <li key={d} className={`cal-sched-day ${sameDay(d, now) ? 'today' : ''}`}>
          <button className="cal-sched-date" onClick={() => openDay(d)} aria-label={fmt.fullDate(d)}>
            <span className="num">{new Date(d).getDate()}</span>
            <span className="wd">
              {fmt.monthShort(d).toUpperCase()}, {fmt.weekdayShort(d)}
            </span>
          </button>
          <div className="cal-sched-evs">
            {evs.map((ev) => (
              <button key={ev.id} className={`cal-sched-ev ${ev.end < now ? 'past' : ''}`} style={{ ['--ev' as string]: eventColor(ev.color) }} onClick={(e) => onSelect(ev, e.currentTarget)} aria-label={evLabel(ev, fmt, t)} data-testid="cal-event">
                <span className="dot" />
                <span className="tm">{isAllDayLike(ev) ? t('calAllDay') : fmt.span(ev)}</span>
                <span className="nm">{ev.title || t('meetUntitled')}</span>
                {botFor(ev) && (
                  <span className="cal-rec">
                    <span className="cal-rec-dot" /> {t('calRecording')}
                  </span>
                )}
                {ev.meetUrl && <IcVideo size={16} className="meet" />}
              </button>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ───────── mini month (navigation) ───────── */
function MiniMonth({ anchor, range, fmt, onPick }: { anchor: number; range: { from: number; to: number }; fmt: Fmt; onPick: (d: number) => void }) {
  const t = useT();
  const [month, setMonth] = useState(() => startOfMonth(anchor));
  useEffect(() => setMonth(startOfMonth(anchor)), [anchor]);
  const first = startOfWeek(month);
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const m = new Date(month).getMonth();
  const now = Date.now();
  return (
    <section className="cal-mini" aria-label={fmt.monthYear(month)}>
      <div className="cal-mini-head">
        <strong>{fmt.monthYear(month)}</strong>
        <button className="icon-btn sm" aria-label={t('calPrevMonth')} onClick={() => setMonth(addMonths(month, -1))}>
          <IcChevLeft size={16} />
        </button>
        <button className="icon-btn sm" aria-label={t('calNextMonth')} onClick={() => setMonth(addMonths(month, 1))}>
          <IcChevRight size={16} />
        </button>
      </div>
      <div className="cal-mini-grid">
        {days.slice(0, 7).map((d) => (
          <span key={`w${d}`} className="wd">
            {fmt.weekdayNarrow(d)}
          </span>
        ))}
        {days.map((d) => (
          <button
            key={d}
            className={`${new Date(d).getMonth() !== m ? 'out' : ''} ${sameDay(d, now) ? 'today' : ''} ${d >= range.from && d < range.to ? 'in' : ''} ${sameDay(d, anchor) ? 'sel' : ''}`}
            onClick={() => onPick(d)}
            aria-label={fmt.fullDate(d)}
          >
            {new Date(d).getDate()}
          </button>
        ))}
      </div>
    </section>
  );
}

/* ───────── event details ───────── */
function EventPopover(props: {
  ev: CalEvent;
  rect: DOMRect;
  fmt: Fmt;
  bot?: Meeting;
  canBot: boolean;
  busy: boolean;
  onClose: () => void;
  onSend: () => void;
  onNote: () => void;
}) {
  const { ev, rect, fmt, bot, canBot, busy, onClose } = props;
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || narrow()) return setPos(null);
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = rect.right + 10;
    if (left + w > vw - 12) left = rect.left - w - 10;
    if (left < 12) left = Math.min(vw - w - 12, Math.max(12, rect.left));
    const top = Math.min(Math.max(12, rect.top), vh - h - 12);
    setPos({ left, top });
  }, [rect]);
  useEffect(() => {
    box.current?.focus();
  }, []);

  const when = isAllDayLike(ev)
    ? ev.end - ev.start > 86400_000 + 3_600_000
      ? `${fmt.dayMonth(ev.start)} – ${fmt.dayMonth(addDays(ev.end, ev.allDay ? -1 : 0))}`
      : `${fmt.dayMonth(ev.start)} · ${t('calAllDay')}`
    : `${fmt.dayMonth(ev.start)} · ${fmt.span(ev)}`;

  return (
    <div className="cal-pop-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={box}
        className="cal-pop"
        role="dialog"
        aria-modal="true"
        aria-label={t('calDetails')}
        tabIndex={-1}
        style={pos ? { left: pos.left, top: pos.top } : undefined}
        data-testid="cal-pop"
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <div className="cal-pop-bar">
          {ev.link && (
            <a className="icon-btn sm" href={ev.link} target="_blank" rel="noopener noreferrer" aria-label={t('calOpenGoogle')} title={t('calOpenGoogle')}>
              <IcExternal size={18} />
            </a>
          )}
          <button className="icon-btn sm" aria-label={t('close')} onClick={onClose}>
            <IcClose size={18} />
          </button>
        </div>
        <div className="cal-pop-row title">
          <span className="sw" style={{ background: eventColor(ev.color) }} />
          <div>
            <h3>{ev.title || t('meetUntitled')}</h3>
            <p className="muted">{when}</p>
          </div>
        </div>
        {ev.meetUrl && (
          <div className="cal-pop-row">
            <IcVideo size={20} />
            <div className="cal-pop-meet">
              <a className="btn btn-primary btn-sm" href={ev.meetUrl} target="_blank" rel="noopener noreferrer">
                {t('calJoinMeet')}
              </a>
              <span className="muted">{ev.meetUrl.replace('https://', '')}</span>
            </div>
          </div>
        )}
        {ev.location && (
          <div className="cal-pop-row">
            <IcPlace size={20} />
            <span>{ev.location}</span>
          </div>
        )}
        {ev.attendees > 0 && (
          <div className="cal-pop-row">
            <IcUsers size={20} />
            <span>{t('calGuests', { n: ev.attendees })}</span>
          </div>
        )}
        {bot && (
          <div className="cal-pop-row rec">
            <IcMic size={20} />
            <span>{bot.message || t('botWorking')}</span>
          </div>
        )}
        <div className="cal-pop-actions">
          {ev.meetUrl && canBot && !bot && (
            <button className="btn btn-sm" disabled={busy} onClick={props.onSend}>
              <IcMic size={16} /> {t('calSendBot')}
            </button>
          )}
          <button className="btn btn-sm btn-ghost" onClick={props.onNote}>
            <IcPen size={16} /> {t('calMeetingNote')}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ───────── recording bot ───────── */
function BotPanel({ send, busy }: { send: (url: string, title: string) => Promise<boolean>; busy: string | null }) {
  const t = useT();
  const meetings = useMeet((m) => m.meetings);
  const [paste, setPaste] = useState('');
  const [refreshing, setRefreshing] = useState<string | null>(null);
  const [jobInput, setJobInput] = useState('');
  const recover = async () => {
    const id = jobInput.trim();
    if (!id) return;
    setRefreshing('recover');
    try {
      const m = await recoverBotJob(id);
      setJobInput('');
      if (m.status === 'done') toast(t('botRefreshDone'), 'success');
      else if (!isActive(m)) toast(botMessage(m).text, 'error');
    } catch (e) {
      toast(t(botErrorKey(e)), 'error');
    } finally {
      setRefreshing(null);
    }
  };
  const refresh = async (jobId: string) => {
    setRefreshing(jobId);
    try {
      const m = await refreshBotResult(jobId);
      if (m.status === 'done') toast(t('botRefreshDone'), 'success');
      else if (isActive(m)) toast(t('botWorking'), 'info');
      else toast(botMessage(m).text, 'error');
    } catch (e) {
      toast(t(botErrorKey(e)), 'error');
    } finally {
      setRefreshing(null);
    }
  };
  const [up, setUp] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void botHealth().then((v) => live && setUp(v));
    return () => {
      live = false;
    };
  }, []);
  return (
    <section className="cal-bot">
      <h2>
        <IcMic size={18} /> {t('botTitle')}
        {up !== null && (
          <span className={`cal-bot-health ${up ? 'up' : 'down'}`} data-testid="bot-health" role="status">
            {up ? t('botOnline') : t('botOffline')}
          </span>
        )}
      </h2>
      <p className="muted">{t('botDesc')}</p>
      <form
        className="cal-paste"
        onSubmit={async (e) => {
          e.preventDefault();
          if (paste.trim() && (await send(paste.trim(), ''))) setPaste('');
        }}
      >
        <input className="input" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={t('botPastePh')} aria-label={t('botPastePh')} inputMode="url" />
        <button className="btn btn-primary btn-sm" disabled={!paste.trim() || busy === 'paste'}>
          {t('botSend')}
        </button>
      </form>
      {meetings.length === 0 ? (
        <p className="muted small">{t('botNone')}</p>
      ) : (
        <ul className="cal-jobs">
          {meetings.map((m) => (
            <li key={m.jobId} className={`cal-job ${m.status}`} data-testid="bot-job">
              <div>
                <strong>
                  {isActive(m) && <span className="cal-rec-dot" />}
                  {m.title || m.meetUrl.replace('https://', '') || `${t('botJob')} ${m.jobId.slice(0, 8)}…`}
                </strong>
                <span className={m.status === 'error' && !m.imported ? 'cal-job-err' : 'muted'} title={m.message || undefined}>
                  {botMessage(m).text}
                  {isActive(m) && m.elapsedSec != null && <> · <span className="tabnum">{clock(m.elapsedSec)}</span></>}
                </span>
                {isActive(m) && !!m.participants?.length && (
                  <span className="muted small cal-job-people">{t('botPeople', { names: m.participants.slice(0, 6).join(', ') + (m.participants.length > 6 ? ` +${m.participants.length - 6}` : '') })}</span>
                )}
              </div>
              {isActive(m) ? (
                <button className="btn btn-sm" onClick={() => void stopBot(m.jobId).catch((e) => toast(t(botErrorKey(e)), 'error'))}>
                  <IcStop size={14} /> {t('botStop')}
                </button>
              ) : (
                <span className="cal-job-acts">
                  {(m.status === 'error' || m.status === 'gone') && (
                    <button className="btn btn-sm" disabled={refreshing === m.jobId} aria-busy={refreshing === m.jobId} onClick={() => void refresh(m.jobId)} data-testid="bot-refresh">
                      <IcRefresh size={14} className={refreshing === m.jobId ? 'spin-slow' : undefined} /> {t('botRefresh')}
                    </button>
                  )}
                  <button className="icon-btn sm" aria-label={t('botDismiss')} title={t('botDismiss')} onClick={() => void dismissMeeting(m.jobId).catch(() => {})}>
                    <IcClose size={16} />
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <details className="cal-recover">
        <summary>{t('botRecoverTitle')}</summary>
        <p className="muted small">{t('botRecoverHint')}</p>
        <form
          className="cal-paste"
          onSubmit={(e) => {
            e.preventDefault();
            void recover();
          }}
        >
          <input className="input" value={jobInput} onChange={(e) => setJobInput(e.target.value)} placeholder={t('botJobPh')} aria-label={t('botJobPh')} spellCheck={false} autoCapitalize="off" data-testid="bot-recover-input" />
          <button className="btn btn-sm" disabled={!jobInput.trim() || refreshing === 'recover'} data-testid="bot-recover">
            <IcRefresh size={14} className={refreshing === 'recover' ? 'spin-slow' : undefined} /> {t('botRefresh')}
          </button>
        </form>
      </details>
    </section>
  );
}
