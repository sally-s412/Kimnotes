import { describe, expect, it } from 'vitest';
import { addMonths, isAllDayLike, layoutDay, onDay, startOfWeek, step, viewRange } from '../lib/calendarMath';

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const ev = (id: string, s: number, e: number, allDay = false) => ({ id, start: s, end: e, allDay });

describe('calendar maths', () => {
  it('weeks start on Monday; ranges per view', () => {
    expect(new Date(startOfWeek(at(2026, 12, 21, 15))).getDate()).toBe(21); // Monday
    expect(new Date(startOfWeek(at(2026, 12, 27))).getDate()).toBe(21); // Sunday → previous Monday
    const w = viewRange('week', at(2026, 12, 24));
    expect(w.days).toHaveLength(7);
    expect(w.from).toBe(at(2026, 12, 21));
    expect(w.to).toBe(at(2026, 12, 28));
    const m = viewRange('month', at(2026, 12, 15));
    expect(m.days).toHaveLength(42);
    expect(m.from).toBe(at(2026, 11, 30)); // Monday before 1 Dec
    expect(m.to - m.from).toBeLessThanOrEqual(62 * 86400_000); // within the server's cap
  });

  it('steps by view and clamps month ends', () => {
    expect(step('day', at(2026, 12, 31), 1)).toBe(at(2027, 1, 1));
    expect(step('week', at(2026, 12, 21), -1)).toBe(at(2026, 12, 14));
    expect(addMonths(at(2027, 1, 31), 1)).toBe(at(2027, 2, 28));
    expect(step('month', at(2026, 12, 15), 1)).toBe(at(2027, 1, 15));
  });

  it('all-day ends are exclusive; long timed events go to the all-day strip', () => {
    const holiday = ev('h', at(2026, 12, 24), at(2026, 12, 26), true);
    expect(onDay(holiday, at(2026, 12, 24))).toBe(true);
    expect(onDay(holiday, at(2026, 12, 25))).toBe(true);
    expect(onDay(holiday, at(2026, 12, 26))).toBe(false);
    expect(isAllDayLike(ev('t', at(2026, 12, 1, 9), at(2026, 12, 2, 9)))).toBe(true);
    expect(isAllDayLike(ev('t', at(2026, 12, 1, 9), at(2026, 12, 1, 10)))).toBe(false);
  });

  it('lays overlapping events side by side and clips events crossing midnight', () => {
    const day = at(2026, 12, 21);
    const placed = layoutDay(
      [
        ev('a', at(2026, 12, 21, 9), at(2026, 12, 21, 10)),
        ev('b', at(2026, 12, 21, 9, 30), at(2026, 12, 21, 11)),
        ev('c', at(2026, 12, 21, 10), at(2026, 12, 21, 10, 30)),
        ev('d', at(2026, 12, 21, 14), at(2026, 12, 21, 14, 10)),
        ev('e', at(2026, 12, 21, 23), at(2026, 12, 22, 1)),
        ev('x', at(2026, 12, 22, 9), at(2026, 12, 22, 10)),
      ],
      day,
    );
    const by = Object.fromEntries(placed.map((p) => [p.e.id, p]));
    expect(Object.keys(by).sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect([by.a.col, by.b.col, by.c.col]).toEqual([0, 1, 0]); // c reuses a's column
    expect(by.a.cols).toBe(2);
    expect(by.d).toMatchObject({ col: 0, cols: 1, top: 14 * 60, height: 22 }); // min height
    expect(by.e).toMatchObject({ top: 23 * 60, height: 60 }); // clipped at midnight
  });
});
