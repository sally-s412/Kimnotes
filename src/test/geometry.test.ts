import { describe, expect, it } from 'vitest';
import { eraseArea, lassoContains, recognizeShape } from '../editor/geometry';
import type { StrokeObj, StrokePoint } from '../lib/types';

const pts = (xy: [number, number][]): StrokePoint[] => xy.map(([x, y], i) => [x, y, 0.5, i * 16]);
function line(a: [number, number], b: [number, number], n = 20): [number, number][] {
  return Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / (n - 1), a[1] + ((b[1] - a[1]) * i) / (n - 1)]);
}
const stroke = (xy: [number, number][]): StrokeObj => ({ id: 's', type: 'stroke', tool: 'ballpoint', color: '#000', width: 2, points: pts(xy) });

describe('shape recognition (draw-and-hold)', () => {
  it('recognises a straight line', () => {
    expect(recognizeShape(pts(line([10, 10], [200, 14])))?.kind).toBe('line');
  });
  it('recognises a rectangle', () => {
    const r = [...line([0, 0], [200, 0]), ...line([200, 0], [200, 120]), ...line([200, 120], [0, 120]), ...line([0, 120], [0, 2])];
    expect(recognizeShape(pts(r))?.kind).toBe('rect');
  });
  it('recognises an ellipse', () => {
    const e: [number, number][] = Array.from({ length: 60 }, (_, i) => [100 + 80 * Math.cos((i / 59) * Math.PI * 2), 100 + 50 * Math.sin((i / 59) * Math.PI * 2)]);
    expect(recognizeShape(pts(e))?.kind).toBe('ellipse');
  });
});

describe('lasso and area eraser', () => {
  it('lasso selects strokes mostly inside the polygon', () => {
    const s = stroke(line([20, 20], [80, 20]));
    expect(lassoContains(s, [[0, 0], [100, 0], [100, 50], [0, 50]])).toBe(true);
    expect(lassoContains(s, [[200, 200], [300, 200], [300, 300]])).toBe(false);
  });
  it('area eraser splits a stroke in two', () => {
    const s = stroke(line([0, 0], [200, 0], 41));
    let n = 0;
    const parts = eraseArea(s, 100, 0, 10, () => `p${n++}`)!;
    expect(parts.length).toBe(2);
    expect(parts.every((p) => p.points.every((q) => Math.abs(q[0] - 100) > 10))).toBe(true);
  });
});
