import { getStroke } from 'perfect-freehand';
import type { PageObject, ShapeObj, StrokeObj, StrokePoint, TextBlock } from '../lib/types';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function strokeOptions(s: Pick<StrokeObj, 'tool' | 'width'>, realPressure: boolean) {
  switch (s.tool) {
    case 'fountain':
      return { size: s.width, thinning: 0.62, smoothing: 0.55, streamline: 0.42, simulatePressure: !realPressure, start: { taper: 0, cap: true }, end: { taper: s.width * 2, cap: true } };
    case 'ballpoint':
      return { size: s.width, thinning: 0.12, smoothing: 0.5, streamline: 0.45, simulatePressure: false };
    case 'brush':
      return { size: s.width, thinning: 0.85, smoothing: 0.7, streamline: 0.35, simulatePressure: !realPressure, start: { taper: s.width * 3 }, end: { taper: s.width * 4 } };
    case 'highlighter':
      return { size: s.width, thinning: 0, smoothing: 0.6, streamline: 0.5, simulatePressure: false };
  }
}

export function hasRealPressure(points: StrokePoint[]) {
  if (points.length < 2) return false;
  const p0 = points[0][2];
  return points.some((p) => Math.abs(p[2] - p0) > 0.01) && p0 !== 0.5;
}

const cache = new WeakMap<StrokeObj, string>();

export function outlineToPath(pts: number[][]): string {
  if (!pts.length) return '';
  const d: (string | number)[] = ['M', pts[0][0].toFixed(2), pts[0][1].toFixed(2), 'Q'];
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    d.push(x0.toFixed(2), y0.toFixed(2), ((x0 + x1) / 2).toFixed(2), ((y0 + y1) / 2).toFixed(2));
  }
  d.push('Z');
  return d.join(' ');
}

export function strokePath(s: StrokeObj): string {
  const hit = cache.get(s);
  if (hit) return hit;
  let d: string;
  if (s.points.length === 1) {
    const [x, y] = s.points[0];
    const r = s.width / 2;
    d = `M ${x - r} ${y} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`;
  } else {
    const real = hasRealPressure(s.points);
    const outline = getStroke(
      s.points.map((p) => [p[0], p[1], p[2]]),
      { ...strokeOptions(s, real), last: true },
    );
    d = outlineToPath(outline);
  }
  cache.set(s, d);
  return d;
}

export function shapePath(o: ShapeObj): string {
  const { x, y, w, h } = o;
  switch (o.kind) {
    case 'line':
      return `M${x} ${y} L${x + w} ${y + h}`;
    case 'arrow': {
      const ex = x + w, ey = y + h;
      const ang = Math.atan2(h, w);
      const L = Math.max(10, o.width * 5);
      const a1 = ang + Math.PI - 0.45, a2 = ang + Math.PI + 0.45;
      return `M${x} ${y} L${ex} ${ey} M${ex + Math.cos(a1) * L} ${ey + Math.sin(a1) * L} L${ex} ${ey} L${ex + Math.cos(a2) * L} ${ey + Math.sin(a2) * L}`;
    }
    case 'rect':
      return `M${x} ${y} h${w} v${h} h${-w} Z`;
    case 'ellipse': {
      const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry;
      return `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0`;
    }
    case 'triangle':
      return `M${x + w / 2} ${y} L${x + w} ${y + h} L${x} ${y + h} Z`;
    case 'diamond':
      return `M${x + w / 2} ${y} L${x + w} ${y + h / 2} L${x + w / 2} ${y + h} L${x} ${y + h / 2} Z`;
  }
}

export function normBox(b: Box): Box {
  return { x: Math.min(b.x, b.x + b.w), y: Math.min(b.y, b.y + b.h), w: Math.abs(b.w), h: Math.abs(b.h) };
}

export function objBox(o: PageObject): Box {
  if (o.type === 'stroke') {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of o.points) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
    const r = o.width / 2;
    return { x: x0 - r, y: y0 - r, w: x1 - x0 + 2 * r, h: y1 - y0 + 2 * r };
  }
  const b = normBox({ x: o.x, y: o.y, w: o.w, h: o.h });
  if (o.type === 'shape') {
    const r = o.width / 2 + (o.kind === 'arrow' ? o.width * 5 : 0);
    return { x: b.x - r, y: b.y - r, w: b.w + 2 * r, h: b.h + 2 * r };
  }
  return b;
}

export function unionBox(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of boxes) {
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function boxesIntersect(a: Box, b: Box) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function distToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Hit test a point against an object with tolerance r (page units). */
export function hitObject(o: PageObject, x: number, y: number, r: number): boolean {
  if (o.type === 'stroke') {
    const tol = r + o.width / 2;
    const pts = o.points;
    if (pts.length === 1) return Math.hypot(pts[0][0] - x, pts[0][1] - y) <= tol;
    for (let i = 1; i < pts.length; i++) if (distToSeg(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= tol) return true;
    return false;
  }
  if (o.type === 'shape') {
    const tol = r + o.width / 2 + 2;
    const { x: sx, y: sy, w, h } = o;
    if (o.kind === 'line' || o.kind === 'arrow') return distToSeg(x, y, sx, sy, sx + w, sy + h) <= tol;
    const b = normBox(o);
    if (o.fill) return x >= b.x - tol && x <= b.x + b.w + tol && y >= b.y - tol && y <= b.y + b.h + tol;
    if (o.kind === 'ellipse') {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const k = Math.hypot((x - cx) / (b.w / 2 || 1), (y - cy) / (b.h / 2 || 1));
      return Math.abs(k - 1) * Math.min(b.w, b.h) / 2 <= tol;
    }
    const inner = x > b.x + tol && x < b.x + b.w - tol && y > b.y + tol && y < b.y + b.h - tol;
    const outer = x >= b.x - tol && x <= b.x + b.w + tol && y >= b.y - tol && y <= b.y + b.h + tol;
    return outer && !inner;
  }
  const b = objBox(o);
  return x >= b.x - r && x <= b.x + b.w + r && y >= b.y - r && y <= b.y + b.h + r;
}

export function pointInPolygon(x: number, y: number, poly: [number, number][]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Lasso selection: strokes need most points inside, boxes need center inside. */
export function lassoContains(o: PageObject, poly: [number, number][]) {
  if (o.type === 'stroke') {
    let n = 0;
    const step = Math.max(1, Math.floor(o.points.length / 24));
    let tot = 0;
    for (let i = 0; i < o.points.length; i += step) {
      tot++;
      if (pointInPolygon(o.points[i][0], o.points[i][1], poly)) n++;
    }
    return n / tot >= 0.6;
  }
  const b = objBox(o);
  return pointInPolygon(b.x + b.w / 2, b.y + b.h / 2, poly);
}

/** Apply translate+scale (around origin ox,oy) to an object, returning a new one. */
export function transformObj(o: PageObject, dx: number, dy: number, sx = 1, sy = 1, ox = 0, oy = 0): PageObject {
  const tx = (x: number) => ox + (x - ox) * sx + dx;
  const ty = (y: number) => oy + (y - oy) * sy + dy;
  if (o.type === 'stroke') {
    const k = Math.sqrt(Math.abs(sx * sy));
    return { ...o, width: Math.max(0.5, o.width * (sx === 1 && sy === 1 ? 1 : k)), points: o.points.map((p) => [tx(p[0]), ty(p[1]), p[2], p[3]] as StrokePoint) };
  }
  if (o.type === 'shape' && (o.kind === 'line' || o.kind === 'arrow')) {
    return { ...o, x: tx(o.x), y: ty(o.y), w: o.w * sx, h: o.h * sy };
  }
  const nx = tx(o.x), ny = ty(o.y);
  const out = { ...o, x: nx, y: ny, w: Math.max(8, o.w * sx), h: Math.max(8, o.h * sy) } as PageObject;
  if (out.type === 'text' && sx !== 1 && Math.abs(sx - sy) < 0.001) out.size = Math.max(6, out.size * sx);
  return out;
}

/** Rotate an object around (cx,cy) by angle (radians). Strokes are baked, boxes store rotation. */
export function rotateObj(o: PageObject, ang: number, cx: number, cy: number): PageObject {
  const rot = (x: number, y: number): [number, number] => {
    const c = Math.cos(ang), s = Math.sin(ang);
    return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
  };
  if (o.type === 'stroke') return { ...o, points: o.points.map((p) => [...rot(p[0], p[1]), p[2], p[3]] as StrokePoint) };
  if (o.type === 'shape' && (o.kind === 'line' || o.kind === 'arrow')) {
    const [x0, y0] = rot(o.x, o.y);
    const [x1, y1] = rot(o.x + o.w, o.y + o.h);
    return { ...o, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  const b = normBox(o);
  const [ncx, ncy] = rot(b.x + b.w / 2, b.y + b.h / 2);
  return { ...o, x: ncx - b.w / 2, y: ncy - b.h / 2, w: b.w, h: b.h, rotation: ((o.rotation ?? 0) + (ang * 180) / Math.PI) % 360 } as PageObject;
}

/** Split strokes by removing points within radius of (x,y) — area eraser. */
export function eraseArea(o: StrokeObj, x: number, y: number, r: number, newId: () => string): StrokeObj[] | null {
  const rr = r + o.width / 2;
  let touched = false;
  const parts: StrokePoint[][] = [[]];
  for (const p of o.points) {
    if (Math.hypot(p[0] - x, p[1] - y) <= rr) {
      touched = true;
      if (parts[parts.length - 1].length) parts.push([]);
    } else parts[parts.length - 1].push(p);
  }
  if (!touched) return null;
  return parts.filter((pp) => pp.length > 1).map((pp, i) => ({ ...o, id: i === 0 ? o.id + '-' + newId().slice(0, 6) : newId(), points: pp }));
}

/* ───────── shape recognition (draw & hold) ───────── */
export function recognizeShape(points: StrokePoint[]): { kind: 'line' | 'rect' | 'ellipse' | 'triangle' | 'arrow'; x: number; y: number; w: number; h: number } | null {
  if (points.length < 6) return null;
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const w = x1 - x0, h = y1 - y0;
  const diag = Math.hypot(w, h);
  if (diag < 20) return null;
  const first = points[0], last = points[points.length - 1];
  const closeDist = Math.hypot(first[0] - last[0], first[1] - last[1]);
  // straight line: all points near the segment first→last
  let maxDev = 0;
  for (const p of points) maxDev = Math.max(maxDev, distToSeg(p[0], p[1], first[0], first[1], last[0], last[1]));
  if (closeDist > diag * 0.5 && maxDev < diag * 0.06) return { kind: 'line', x: first[0], y: first[1], w: last[0] - first[0], h: last[1] - first[1] };
  if (closeDist > diag * 0.25) return null;
  // closed shape: compare corners count via direction changes
  const pathLen = points.reduce((acc, p, i) => (i ? acc + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0), 0);
  const ellipsePerim = Math.PI * (3 * (w / 2 + h / 2) - Math.sqrt((3 * w / 2 + h / 2) * (w / 2 + 3 * h / 2)));
  const rectPerim = 2 * (w + h);
  // corner detection
  let corners = 0;
  const step = Math.max(2, Math.floor(points.length / 40));
  let prevAng: number | null = null;
  for (let i = step; i < points.length; i += step) {
    const a = Math.atan2(points[i][1] - points[i - step][1], points[i][0] - points[i - step][0]);
    if (prevAng !== null) {
      let d = Math.abs(a - prevAng);
      if (d > Math.PI) d = 2 * Math.PI - d;
      if (d > 0.9) corners++;
    }
    prevAng = a;
  }
  if (corners === 2 || corners === 3) {
    const triPerim = w + 2 * Math.hypot(w / 2, h);
    if (Math.abs(pathLen - triPerim) / triPerim < 0.2 && corners <= 3 && Math.abs(pathLen - rectPerim) / rectPerim > 0.08) return { kind: 'triangle', x: x0, y: y0, w, h };
  }
  if (corners >= 3 && Math.abs(pathLen - rectPerim) / rectPerim < 0.18) return { kind: 'rect', x: x0, y: y0, w, h };
  if (Math.abs(pathLen - ellipsePerim) / ellipsePerim < 0.22) return { kind: 'ellipse', x: x0, y: y0, w, h };
  return null;
}

/* ───────── text layout (shared by canvas renderer) ───────── */
export const FONT_STACK: Record<string, string> = {
  sans: "'Be Vietnam Pro', 'Noto Sans KR', system-ui, sans-serif",
  serif: "'Noto Serif', 'Noto Serif KR', Georgia, serif",
  hand: "'Patrick Hand', 'Be Vietnam Pro', 'Noto Sans KR', cursive",
  mono: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace",
};

export function blockScale(type: TextBlock['type']) {
  return type === 'h1' ? 1.6 : type === 'h2' ? 1.25 : 1;
}

/* ───────── connectors ───────── */
const isLine = (o: PageObject): o is ShapeObj => o.type === 'shape' && (o.kind === 'line' || o.kind === 'arrow');
const attachable = (o: PageObject) => !isLine(o) && o.type !== 'stroke';

/** The topmost object a connector end can attach to at (x,y). */
export function attachTarget(objects: PageObject[], x: number, y: number, exclude?: string): PageObject | undefined {
  for (let i = objects.length - 1; i >= 0; i--) {
    const o = objects[i];
    if (o.id === exclude || !attachable(o)) continue;
    const b = objBox(o);
    if (x >= b.x - 8 && x <= b.x + b.w + 8 && y >= b.y - 8 && y <= b.y + b.h + 8) return o;
  }
  return undefined;
}

/** Attach a newly drawn line/arrow to the objects under its ends. */
export function attachConnector(line: ShapeObj, objects: PageObject[]): ShapeObj {
  if (!isLine(line)) return line;
  const a = attachTarget(objects, line.x, line.y);
  const b = attachTarget(objects, line.x + line.w, line.y + line.h);
  if (!a && !b) return line;
  if (a && b && a.id === b.id) return line;
  return { ...line, ...(a ? { from: a.id } : {}), ...(b ? { to: b.id } : {}) };
}

/** Point where the ray from the box centre towards (tx,ty) leaves the box (plus a small gap). */
function edgePoint(b: Box, tx: number, ty: number, gap = 6): [number, number] {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const dx = tx - cx, dy = ty - cy;
  if (!dx && !dy) return [cx, cy];
  const sx = dx ? (b.w / 2 + gap) / Math.abs(dx) : Infinity;
  const sy = dy ? (b.h / 2 + gap) / Math.abs(dy) : Infinity;
  const k = Math.min(sx, sy, 1);
  return [cx + dx * k, cy + dy * k];
}

/**
 * Re-route every attached connector so its ends sit on the edges of the
 * objects it joins. Returns the same array when nothing moved.
 */
export function reflowConnectors(objects: PageObject[]): PageObject[] {
  if (!objects.some((o) => isLine(o) && (o.from || o.to))) return objects;
  const byId = new Map(objects.map((o) => [o.id, o]));
  let changed = false;
  const out = objects.map((o) => {
    if (!isLine(o) || (!o.from && !o.to)) return o;
    const A = o.from ? byId.get(o.from) : undefined;
    const B = o.to ? byId.get(o.to) : undefined;
    const ba = A ? objBox(A) : null, bb = B ? objBox(B) : null;
    const ca: [number, number] = ba ? [ba.x + ba.w / 2, ba.y + ba.h / 2] : [o.x, o.y];
    const cb: [number, number] = bb ? [bb.x + bb.w / 2, bb.y + bb.h / 2] : [o.x + o.w, o.y + o.h];
    const p0 = ba ? edgePoint(ba, cb[0], cb[1]) : ca;
    const p1 = bb ? edgePoint(bb, ca[0], ca[1]) : cb;
    const next = { ...o, x: p0[0], y: p0[1], w: p1[0] - p0[0], h: p1[1] - p0[1], ...(A ? {} : { from: undefined }), ...(B ? {} : { to: undefined }) };
    if (Math.abs(next.x - o.x) + Math.abs(next.y - o.y) + Math.abs(next.w - o.w) + Math.abs(next.h - o.h) < 0.01 && next.from === o.from && next.to === o.to) return o;
    changed = true;
    return next;
  });
  return changed ? out : objects;
}

/** A connector moved on its own (without the objects it joins) lets go of them. */
export function detachMoved(objects: PageObject[], moved: Set<string>): PageObject[] {
  return objects.map((o) => {
    if (!isLine(o) || !moved.has(o.id)) return o;
    const keepFrom = o.from && moved.has(o.from), keepTo = o.to && moved.has(o.to);
    if ((o.from && !keepFrom) || (o.to && !keepTo)) return { ...o, from: keepFrom ? o.from : undefined, to: keepTo ? o.to : undefined };
    return o;
  });
}
