/**
 * Date maths for the calendar view: visible ranges, month grids, and laying out overlapping
 * events side by side in a day column. Weeks start on Monday. Pure functions, local time.
 */
export type CalViewKind = 'day' | 'week' | 'month' | 'schedule';

export interface Timed {
  id: string;
  start: number;
  end: number;
  allDay: boolean;
}

export const DAY = 86400_000;

export function startOfDay(ms: number) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
/** Calendar days, not 24-hour steps (survives daylight-saving changes). */
export function addDays(ms: number, n: number) {
  const d = new Date(ms);
  d.setDate(d.getDate() + n);
  return d.getTime();
}
export function startOfWeek(ms: number) {
  const d = new Date(startOfDay(ms));
  const dow = (d.getDay() + 6) % 7; // Monday = 0
  return addDays(d.getTime(), -dow);
}
export function startOfMonth(ms: number) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}
export function addMonths(ms: number, n: number) {
  const d = new Date(ms);
  const day = d.getDate();
  const r = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
  r.setDate(Math.min(day, last));
  return r.getTime();
}
export const sameDay = (a: number, b: number) => startOfDay(a) === startOfDay(b);

export const SCHEDULE_DAYS = 30;

/** The days a view shows, and the time range to fetch for it. */
export function viewRange(view: CalViewKind, anchor: number): { days: number[]; from: number; to: number } {
  let first: number;
  let count: number;
  switch (view) {
    case 'day':
      first = startOfDay(anchor);
      count = 1;
      break;
    case 'week':
      first = startOfWeek(anchor);
      count = 7;
      break;
    case 'month':
      first = startOfWeek(startOfMonth(anchor));
      count = 42;
      break;
    default:
      first = startOfDay(anchor);
      count = SCHEDULE_DAYS;
  }
  const days = Array.from({ length: count }, (_, i) => addDays(first, i));
  return { days, from: first, to: addDays(first, count) };
}

export function step(view: CalViewKind, anchor: number, dir: 1 | -1) {
  if (view === 'day') return addDays(anchor, dir);
  if (view === 'week') return addDays(anchor, 7 * dir);
  if (view === 'month') return addMonths(anchor, dir);
  return addDays(anchor, SCHEDULE_DAYS * dir);
}

/** Does the event touch this day? All-day ends are exclusive (Google's convention). */
export function onDay(e: Timed, day: number) {
  return e.start < addDays(day, 1) && Math.max(e.end, e.start + 1) > day;
}

/** All-day events, and timed events of 24 hours or more, go in the all-day strip. */
export const isAllDayLike = (e: Timed) => e.allDay || e.end - e.start >= DAY;

export interface Placed<T> {
  e: T;
  /** minutes from midnight, clipped to the day */
  top: number;
  height: number;
  col: number;
  cols: number;
}

/**
 * Lay out one day's timed events: overlapping events share the width in columns, like a
 * paper diary. Short events still get `minMinutes` of height.
 */
export function layoutDay<T extends Timed>(events: T[], day: number, minMinutes = 22): Placed<T>[] {
  const next = addDays(day, 1);
  const dayLen = (next - day) / 60_000;
  const items = events
    .filter((e) => !isAllDayLike(e) && onDay(e, day))
    .map((e) => {
      const top = Math.max(0, (e.start - day) / 60_000);
      const bottom = Math.min(dayLen, (Math.max(e.end, e.start) - day) / 60_000);
      return { e, top, height: Math.max(minMinutes, bottom - top), col: 0, cols: 1 };
    })
    .sort((a, b) => a.top - b.top || b.height - a.height);

  const out: Placed<T>[] = [];
  let cluster: Placed<T>[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const ends: number[] = [];
    for (const p of cluster) {
      let c = ends.findIndex((end) => end <= p.top);
      if (c < 0) c = ends.length;
      ends[c] = p.top + p.height;
      p.col = c;
    }
    for (const p of cluster) p.cols = ends.length;
    out.push(...cluster);
    cluster = [];
  };
  for (const p of items) {
    if (cluster.length && p.top >= clusterEnd) flush();
    cluster.push(p);
    clusterEnd = Math.max(clusterEnd, p.top + p.height);
  }
  flush();
  return out;
}

/** Google Calendar's event colour ids mapped to KimNotes' own palette. */
export const EVENT_COLORS: Record<string, string> = {
  '1': '#7986cb',
  '2': '#33b679',
  '3': '#8e24aa',
  '4': '#e67c73',
  '5': '#f6bf26',
  '6': '#f4511e',
  '7': '#039be5',
  '8': '#616161',
  '9': '#3f51b5',
  '10': '#0b8043',
  '11': '#d50000',
};
export const eventColor = (id: string | null | undefined) => (id && EVENT_COLORS[id]) || 'var(--cal-event)';
