import { getStroke } from 'perfect-freehand';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { t, toast, updateTab, useApp } from '../lib/store';
import { uid } from '../lib/text';
import type { Page, PageObject, ShapeObj, StickyObj, StrokeObj, StrokePoint, TextObj } from '../lib/types';
import { currentRecRef } from './audio';
import {
  attachConnector,
  detachMoved,
  eraseArea,
  reflowConnectors,
  hitObject,
  lassoContains,
  normBox,
  objBox,
  outlineToPath,
  recognizeShape,
  rotateObj,
  shapePath,
  strokeOptions,
  transformObj,
  unionBox,
  type Box,
} from './geometry';
import { PageView } from './PageView';
import type { DocSession } from './session';
import { isPen, setEditor, useEditor, type EditorState } from './state';
import { StickyEditor, TextEditor } from './TextEditor';

const DPR = () => Math.min(2.5, window.devicePixelRatio || 1);
const MIN_Z = 0.25;
const MAX_Z = 4;
/* infinite whiteboard: grow by STEP when content or panning nears an edge, up to MAX_BOARD units */
const EDGE = 300;
const STEP = 1200;
const MAX_BOARD = 24000;

type Gesture =
  | { kind: 'none' }
  | { kind: 'draw'; pageId: string; points: StrokePoint[]; t0: number; pressureSeen: boolean; snap: ReturnType<typeof recognizeShape>; holdTimer?: ReturnType<typeof setTimeout>; lastMove: [number, number] }
  | { kind: 'erase'; pageId: string; before: PageObject[]; work: PageObject[] }
  | { kind: 'lasso'; pageId: string; poly: [number, number][]; start: [number, number] }
  | { kind: 'shape'; pageId: string; start: [number, number]; end: [number, number] }
  | { kind: 'xform'; pageId: string; handle: string; start: [number, number]; box: Box; before: PageObject[]; ids: Set<string>; cur: [number, number] }
  | { kind: 'pan'; lastX: number; lastY: number }
  | { kind: 'pinch'; dist: number; cx: number; cy: number; zoom: number };

interface Live {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  pageId: string;
}

function snapToShape(s: NonNullable<ReturnType<typeof recognizeShape>>, color: string, width: number): ShapeObj {
  return { id: uid(), type: 'shape', kind: s.kind, x: s.x, y: s.y, w: s.w, h: s.h, rotation: 0, color, width: Math.max(1.2, width * 0.8) };
}

export function EditorCanvas({ session, readOnly, onlyPageId }: { session: DocSession; readOnly: boolean; onlyPageId?: string | null }) {
  const ed = useEditor();
  const lang = useApp((s) => s.settings.lang);
  const penOnly = useApp((s) => s.settings.penOnly);
  const tabs = useApp((s) => s.settings.tabs);
  const jump = useApp((s) => s.jump);
  const viewport = useRef<HTMLDivElement>(null);
  const pageEls = useRef(new Map<string, HTMLDivElement>());
  const gesture = useRef<Gesture>({ kind: 'none' });
  const pointers = useRef(new Map<number, { x: number; y: number; type: string }>());
  const live = useRef<Live | null>(null);
  const lastPenAt = useRef(0);
  const [preview, setPreview] = useState<{ pageId: string; objects: PageObject[] } | null>(null);
  const [visible, setVisible] = useState<Set<string>>(new Set());
  const [flash, setFlash] = useState<string | null>(null);
  const editBefore = useRef<PageObject[]>([]);
  const zoomAnchor = useRef<{ fx: number; fy: number; ox: number; oy: number; z0: number } | null>(null);
  const restored = useRef(false);
  const pendingScroll = useRef<{ dx: number; dy: number } | null>(null);
  const lastGrow = useRef(0);
  const pages = onlyPageId ? session.orderedPages().filter((p) => p.id === onlyPageId) : session.orderedPages();
  const nb = session.notebook;
  const tab = tabs.find((x) => x.notebookId === session.notebookId);
  const zoom = ed.zoom;

  const registerEl = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) pageEls.current.set(id, el);
    else pageEls.current.delete(id);
  }, []);

  /* ───────── fit width ───────── */
  const fitWidth = useCallback(() => {
    const vp = viewport.current;
    if (!vp || !pages.length) return;
    const maxW = Math.max(...pages.map((p) => p.w));
    const pad = vp.clientWidth < 600 ? 16 : 48;
    const z = Math.min(MAX_Z, Math.max(MIN_Z, (vp.clientWidth - pad) / maxW));
    setEditor({ zoom: z, fit: true });
  }, [pages]);

  useLayoutEffect(() => {
    if (!session.loaded) return;
    if (!restored.current) {
      restored.current = true;
      if (tab?.zoom && !onlyPageId) setEditor({ zoom: tab.zoom, fit: false });
      else fitWidth();
      return;
    }
    if (ed.fit) fitWidth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.loaded, ed.fit, pages.length, onlyPageId]);

  useEffect(() => {
    const vp = viewport.current;
    if (!vp) return;
    const ro = new ResizeObserver(() => useEditor.getState().fit && fitWidth());
    ro.observe(vp);
    return () => ro.disconnect();
  }, [fitWidth]);

  // restore scroll after first layout
  useEffect(() => {
    if (!session.loaded || onlyPageId) return;
    const vp = viewport.current;
    if (!vp) return;
    requestAnimationFrame(() => {
      if (jump && jump.notebookId === session.notebookId) return;
      if (tab?.pageId) {
        const el = pageEls.current.get(tab.pageId);
        if (el && tab.scrollTop == null) vp.scrollTop = el.offsetTop - 16;
      }
      if (tab?.scrollTop != null) vp.scrollTop = tab.scrollTop;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.loaded, session.notebookId]);

  // "Add text": a text box below the last thing on the current page, ready for the keyboard.
  // Faster than picking the text tool and tapping a spot, especially on a phone.
  useEffect(() => {
    if (readOnly) return;
    const h = () => {
      const st = useEditor.getState();
      const pages = session.orderedPages();
      let page = pages.find((p) => p.id === (onlyPageId ?? st.currentPageId)) ?? pages[0];
      if (!page) return;
      const margin = 48;
      const below = unionBox(page.objects.map(objBox));
      let y = below ? below.y + below.h + 24 : 72;
      if (y > page.h - 80 && page.h < 4000) {
        page = session.addPage(page.id);
        y = 72;
      }
      const rec = recRef();
      // zoomed out to fit a phone, the usual size would render tiny while typing: keep ≥ ~15 px on screen
      const size = matchMedia('(pointer: coarse)').matches ? Math.min(32, Math.max(st.textSize, Math.round(15 / st.zoom))) : st.textSize;
      const obj: TextObj = {
        id: uid(), type: 'text', x: margin, y, w: Math.min(page.w - margin * 2, 900), h: size * 1.6, rotation: 0,
        font: st.textFont, size, color: st.styles.ballpoint.color, blocks: [{ type: 'p', runs: [] }], ...(rec ? { rec } : {}),
      };
      editBefore.current = page.objects;
      session.setObjects(page.id, [...page.objects, obj], false);
      setEditor({ tool: 'text', selection: null, editing: { pageId: page.id, id: obj.id }, currentPageId: page.id });
      const pid = page.id;
      requestAnimationFrame(() => {
        const vp = viewport.current;
        const el = pageEls.current.get(pid);
        if (vp && el) vp.scrollTo({ top: Math.max(0, el.offsetTop + y * useEditor.getState().zoom - vp.clientHeight * 0.3), behavior: 'smooth' });
      });
    };
    window.addEventListener('kim:append-text', h);
    return () => window.removeEventListener('kim:append-text', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, readOnly, onlyPageId]);

  // jump from search / outline
  useEffect(() => {
    if (!jump || jump.notebookId !== session.notebookId || !session.loaded) return;
    const go = () => {
      const el = pageEls.current.get(jump.pageId);
      const vp = viewport.current;
      if (!el || !vp) return false;
      if (onlyPageId !== undefined && onlyPageId !== null) setEditor({ currentPageId: jump.pageId });
      vp.scrollTop = el.offsetTop - 16;
      setEditor({ currentPageId: jump.pageId });
      setFlash(jump.pageId);
      setTimeout(() => setFlash(null), 1600);
      useApp.setState({ jump: null });
      return true;
    };
    if (!go()) {
      const id = setInterval(() => go() && clearInterval(id), 100);
      setTimeout(() => clearInterval(id), 3000);
      return () => clearInterval(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump, session.loaded, pages.length]);

  // keep zoom focal point stable
  useLayoutEffect(() => {
    const a = zoomAnchor.current;
    const vp = viewport.current;
    if (!a || !vp) return;
    const k = zoom / a.z0;
    vp.scrollLeft = (a.ox + a.fx) * k - a.fx;
    vp.scrollTop = (a.oy + a.fy) * k - a.fy;
    zoomAnchor.current = null;
  }, [zoom]);

  const zoomAt = (z: number, clientX: number, clientY: number) => {
    const vp = viewport.current!;
    const r = vp.getBoundingClientRect();
    const nz = Math.min(MAX_Z, Math.max(MIN_Z, z));
    zoomAnchor.current = { fx: clientX - r.left, fy: clientY - r.top, ox: vp.scrollLeft, oy: vp.scrollTop, z0: useEditor.getState().zoom };
    setEditor({ zoom: nz, fit: false });
  };

  /* ───────── visibility + current page ───────── */
  useEffect(() => {
    const vp = viewport.current;
    if (!vp) return;
    let raf = 0;
    const compute = () => {
      raf = 0;
      const top = vp.scrollTop, bottom = top + vp.clientHeight;
      const margin = vp.clientHeight;
      const vis = new Set<string>();
      let best: string | null = null;
      let bestD = Infinity;
      const mid = top + vp.clientHeight / 2;
      for (const [id, el] of pageEls.current) {
        const a = el.offsetTop, b = a + el.offsetHeight;
        if (b > top - margin && a < bottom + margin) vis.add(id);
        const d = mid < a ? a - mid : mid > b ? mid - b : 0;
        if (d < bestD) (bestD = d), (best = id);
      }
      setVisible((prev) => (prev.size === vis.size && [...vis].every((x) => prev.has(x)) ? prev : vis));
      if (best && best !== useEditor.getState().currentPageId && !onlyPageId) setEditor({ currentPageId: best });
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(compute);
    };
    compute();
    vp.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      vp.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [pages.length, zoom, onlyPageId, session.version]);

  // persist tab position (debounced)
  useEffect(() => {
    const vp = viewport.current;
    if (!vp || onlyPageId) return;
    let id: ReturnType<typeof setTimeout>;
    const save = () => {
      clearTimeout(id);
      id = setTimeout(() => updateTab(session.notebookId, { scrollTop: Math.round(vp.scrollTop), zoom: useEditor.getState().zoom, pageId: useEditor.getState().currentPageId ?? undefined }), 500);
    };
    vp.addEventListener('scroll', save, { passive: true });
    save();
    return () => {
      vp.removeEventListener('scroll', save);
      clearTimeout(id);
    };
  }, [session.notebookId, zoom, onlyPageId]);

  /* ───────── helpers ───────── */
  const pageAt = (clientX: number, clientY: number): { page: Page; el: HTMLDivElement; x: number; y: number } | null => {
    for (const [id, el] of pageEls.current) {
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        const page = session.pages.get(id);
        if (!page) continue;
        const z = useEditor.getState().zoom;
        return { page, el, x: (clientX - r.left) / z, y: (clientY - r.top) / z };
      }
    }
    return null;
  };
  const localPoint = (pageId: string, clientX: number, clientY: number): [number, number] => {
    const el = pageEls.current.get(pageId)!;
    const r = el.getBoundingClientRect();
    const z = useEditor.getState().zoom;
    return [(clientX - r.left) / z, (clientY - r.top) / z];
  };

  const attachLive = (pageId: string) => {
    const el = pageEls.current.get(pageId);
    const page = session.pages.get(pageId);
    if (!el || !page) return null;
    const z = useEditor.getState().zoom;
    const c = document.createElement('canvas');
    c.className = 'live';
    const d = DPR();
    // cover only the visible part of the page: a full-size canvas of a large
    // whiteboard would exceed mobile canvas limits (iOS ≈ 16.7 MP)
    const pr = el.getBoundingClientRect();
    const vr = viewport.current?.getBoundingClientRect() ?? pr;
    const left = Math.max(0, Math.floor(vr.left - pr.left)), top = Math.max(0, Math.floor(vr.top - pr.top));
    const cw = Math.max(1, Math.ceil(Math.min(pr.width, vr.right - pr.left) - left));
    const ch = Math.max(1, Math.ceil(Math.min(pr.height, vr.bottom - pr.top) - top));
    c.width = Math.round(cw * d);
    c.height = Math.round(ch * d);
    Object.assign(c.style, { position: 'absolute', left: `${left}px`, top: `${top}px`, width: `${cw}px`, height: `${ch}px`, pointerEvents: 'none' });
    el.appendChild(c);
    const ctx = c.getContext('2d', { desynchronized: true } as CanvasRenderingContext2DSettings) ?? c.getContext('2d')!;
    ctx.setTransform(z * d, 0, 0, z * d, -left * d, -top * d);
    live.current = { canvas: c, ctx, pageId };
    return live.current;
  };
  const clearLive = () => {
    live.current?.canvas.remove();
    live.current = null;
  };
  const liveClear = () => {
    const l = live.current;
    if (!l) return;
    l.ctx.save();
    l.ctx.setTransform(1, 0, 0, 1, 0, 0);
    l.ctx.clearRect(0, 0, l.canvas.width, l.canvas.height);
    l.ctx.restore();
  };

  const drawLiveStroke = (g: Extract<Gesture, { kind: 'draw' }>) => {
    const l = live.current;
    if (!l) return;
    liveClear();
    const st = useEditor.getState();
    const tool = st.tool as StrokeObj['tool'];
    const style = st.styles[tool];
    if (g.snap) {
      l.ctx.strokeStyle = style.color;
      l.ctx.lineWidth = style.width;
      l.ctx.lineCap = 'round';
      l.ctx.stroke(new Path2D(shapePath(snapToShape(g.snap, style.color, style.width))));
      return;
    }
    const outline = getStroke(
      g.points.map((p) => [p[0], p[1], p[2]]),
      { ...strokeOptions({ tool, width: style.width }, g.pressureSeen), last: false },
    );
    l.ctx.globalAlpha = tool === 'highlighter' ? 0.4 : 1;
    l.ctx.fillStyle = style.color;
    l.ctx.fill(new Path2D(outlineToPath(outline)));
    l.ctx.globalAlpha = 1;
  };

  const commitObjects = (pageId: string, objs: PageObject[], before?: PageObject[]) => {
    objs = reflowConnectors(objs); // attached lines/arrows follow their objects
    if (before) session.commitObjects(pageId, before, objs);
    else session.setObjects(pageId, objs);
    // whiteboard grows in every direction when content approaches an edge
    if (nb.kind === 'whiteboard') {
      const b = unionBox(objs.map(objBox));
      if (b) growBoard(pageId, { left: b.x < EDGE, top: b.y < EDGE, right: b.x + b.w > session.pages.get(pageId)!.w - EDGE, bottom: b.y + b.h > session.pages.get(pageId)!.h - EDGE });
    }
  };

  /** Extend the whiteboard. Growing left/top shifts the content and keeps the view still. */
  const growBoard = (pageId: string, side: { left?: boolean; top?: boolean; right?: boolean; bottom?: boolean }) => {
    const p = session.pages.get(pageId);
    if (!p) return false;
    const dx = side.left && p.w + STEP <= MAX_BOARD ? STEP : 0;
    const dy = side.top && p.h + STEP <= MAX_BOARD ? STEP : 0;
    const w = p.w + dx + (side.right && p.w + dx + STEP <= MAX_BOARD ? STEP : 0);
    const h = p.h + dy + (side.bottom && p.h + dy + STEP <= MAX_BOARD ? STEP : 0);
    // keep the current zoom: fit-width would shrink the view every time the board grows
    if ((dx || dy || w !== p.w || h !== p.h) && useEditor.getState().fit) setEditor({ fit: false });
    if (dx || dy) {
      const z = useEditor.getState().zoom;
      pendingScroll.current = { dx: dx * z, dy: dy * z };
      session.shiftPage(pageId, dx, dy, w, h);
      return true;
    }
    if (w !== p.w || h !== p.h) {
      session.resizePage(pageId, w, h);
      return true;
    }
    return false;
  };
  useLayoutEffect(() => {
    const s = pendingScroll.current;
    const vp = viewport.current;
    if (!s || !vp) return;
    pendingScroll.current = null;
    vp.scrollLeft += s.dx;
    vp.scrollTop += s.dy;
  });
  /** Panning against the edge of a whiteboard reveals more board. */
  const growOnPan = (dx: number, dy: number) => {
    const vp = viewport.current;
    const pageId = session.order()[0];
    if (nb.kind !== 'whiteboard' || !vp || !pageId || Date.now() - lastGrow.current < 350) return;
    const side = {
      left: dx > 0 && vp.scrollLeft <= 1,
      top: dy > 0 && vp.scrollTop <= 1,
      right: dx < 0 && vp.scrollLeft >= vp.scrollWidth - vp.clientWidth - 1,
      bottom: dy < 0 && vp.scrollTop >= vp.scrollHeight - vp.clientHeight - 1,
    };
    if ((side.left || side.top || side.right || side.bottom) && growBoard(pageId, side)) lastGrow.current = Date.now();
  };

  const recRef = () => currentRecRef(session.notebookId);

  /* ───────── pointer handling ───────── */
  const onPointerDown = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('.tx-edit, .fmt-bar, .sticky-edit, .textLayer, .sel-menu')) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    const st = useEditor.getState();
    if (e.pointerType === 'pen') lastPenAt.current = Date.now();

    // palm rejection: ignore touches while a pen is (recently) in use
    if (e.pointerType === 'touch' && Date.now() - lastPenAt.current < 600 && gesture.current.kind === 'draw') return;

    // two fingers → pinch / pan (cancel any stroke in progress)
    const touches = [...pointers.current.values()].filter((p) => p.type === 'touch');
    if (touches.length >= 2) {
      if (gesture.current.kind === 'draw' || gesture.current.kind === 'lasso' || gesture.current.kind === 'shape') clearLive();
      if (gesture.current.kind === 'erase') setPreview(null);
      const [a, b] = touches;
      gesture.current = { kind: 'pinch', dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, zoom: st.zoom };
      return;
    }

    const navOnly = readOnly || st.tool === 'hand' || st.tool === 'selectText' || (e.pointerType === 'touch' && (penOnly || Date.now() - lastPenAt.current < 30000));
    if (e.button === 1 || navOnly || (e.pointerType === 'mouse' && e.button !== 0)) {
      if (st.tool === 'selectText') return; // let the browser select text
      if (e.pointerType === 'mouse' && e.button === 2) return;
      gesture.current = { kind: 'pan', lastX: e.clientX, lastY: e.clientY };
      return;
    }

    const hit = pageAt(e.clientX, e.clientY);
    // selection handles take priority
    const handle = target.closest<HTMLElement>('[data-handle]')?.dataset.handle;
    if (handle && st.selection) {
      const p = session.pages.get(st.selection.pageId)!;
      const ids = new Set(st.selection.ids);
      const box = unionBox(p.objects.filter((o) => ids.has(o.id)).map(objBox));
      if (box) {
        const pt = localPoint(p.id, e.clientX, e.clientY);
        gesture.current = { kind: 'xform', pageId: p.id, handle, start: pt, cur: pt, box, before: p.objects, ids };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        return;
      }
    }
    if (!hit) {
      if (st.selection) setEditor({ selection: null });
      gesture.current = { kind: 'pan', lastX: e.clientX, lastY: e.clientY };
      return;
    }
    if (st.editing) {
      setEditor({ editing: null });
      if (st.tool === 'text' || st.tool === 'sticky') {
        e.preventDefault();
        return;
      }
    }
    const { page } = hit;
    const pt: [number, number] = [hit.x, hit.y];
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (st.selection && st.tool !== 'lasso') setEditor({ selection: null });

    // tap ink to hear it
    if (st.seekByInk) {
      const o = [...page.objects].reverse().find((x) => x.rec && hitObject(x, pt[0], pt[1], 8 / st.zoom));
      if (o?.rec) window.dispatchEvent(new CustomEvent('kim:seek', { detail: o.rec }));
      gesture.current = { kind: 'none' };
      return;
    }

    if (isPen(st.tool)) {
      const pressure = e.pointerType === 'pen' ? e.pressure || 0.5 : 0.5;
      const g: Extract<Gesture, { kind: 'draw' }> = { kind: 'draw', pageId: page.id, points: [[pt[0], pt[1], pressure, 0]], t0: performance.now(), pressureSeen: e.pointerType === 'pen', snap: null, lastMove: pt };
      gesture.current = g;
      attachLive(page.id);
      drawLiveStroke(g);
      armHold(g);
      return;
    }
    if (st.tool === 'eraser') {
      gesture.current = { kind: 'erase', pageId: page.id, before: page.objects, work: page.objects };
      eraseAt(pt);
      return;
    }
    if (st.tool === 'lasso') {
      // tap on a selected object → move; tap on an object → select it
      gesture.current = { kind: 'lasso', pageId: page.id, poly: [pt], start: pt };
      attachLive(page.id);
      return;
    }
    if (st.tool === 'shape') {
      gesture.current = { kind: 'shape', pageId: page.id, start: pt, end: pt };
      attachLive(page.id);
      return;
    }
    if (st.tool === 'text' || st.tool === 'sticky') {
      // keep the browser from moving focus away from the editor we are about to mount
      e.preventDefault();
      gesture.current = { kind: 'none' };
      const existing = [...page.objects].reverse().find((o) => (o.type === 'text' || o.type === 'sticky') && hitObject(o, pt[0], pt[1], 4));
      if (existing && !existing.locked) {
        editBefore.current = page.objects;
        setEditor({ editing: { pageId: page.id, id: existing.id } });
        return;
      }
      editBefore.current = page.objects;
      const rec = recRef();
      const obj: TextObj | StickyObj =
        st.tool === 'text'
          ? { id: uid(), type: 'text', x: pt[0], y: pt[1] - st.textSize * 0.7, w: Math.min(420, page.w - pt[0] - 24), h: st.textSize * 1.6, rotation: 0, font: st.textFont, size: st.textSize, color: st.styles.ballpoint.color, blocks: [{ type: 'p', runs: [] }], ...(rec ? { rec } : {}) }
          : { id: uid(), type: 'sticky', x: pt[0] - 10, y: pt[1] - 10, w: 190, h: 190, rotation: -1.5, color: st.stickyColor, text: '', ...(rec ? { rec } : {}) };
      if (obj.type === 'text' && obj.w < 120) obj.x = Math.max(8, page.w - 440);
      session.setObjects(page.id, [...page.objects, obj], false);
      setEditor({ editing: { pageId: page.id, id: obj.id } });
      return;
    }
  };

  const armHold = (g: Extract<Gesture, { kind: 'draw' }>) => {
    if (g.holdTimer) clearTimeout(g.holdTimer);
    g.holdTimer = setTimeout(() => {
      if (gesture.current !== g || g.points.length < 8) return;
      const s = recognizeShape(g.points);
      if (s) {
        g.snap = s;
        drawLiveStroke(g);
        if (navigator.vibrate) navigator.vibrate(8);
      }
    }, 600);
  };

  const eraseAt = (pt: [number, number]) => {
    const g = gesture.current;
    if (g.kind !== 'erase') return;
    const st = useEditor.getState();
    const r = st.eraserSize / 2 / Math.max(0.5, st.zoom) + 2;
    let changed = false;
    let next: PageObject[] = [];
    for (const o of g.work) {
      if (o.locked) {
        next.push(o);
        continue;
      }
      if (st.eraser === 'stroke') {
        if ((o.type === 'stroke' || o.type === 'shape') && hitObject(o, pt[0], pt[1], r)) {
          changed = true;
          continue;
        }
        next.push(o);
      } else {
        if (o.type === 'stroke') {
          const parts = eraseArea(o, pt[0], pt[1], r, uid);
          if (parts) {
            changed = true;
            next = next.concat(parts);
            continue;
          }
        } else if (o.type === 'shape' && hitObject(o, pt[0], pt[1], r)) {
          changed = true;
          continue;
        }
        next.push(o);
      }
    }
    if (changed) {
      g.work = next;
      setPreview({ pageId: g.pageId, objects: next });
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const pp = pointers.current.get(e.pointerId);
    if (pp) {
      pp.x = e.clientX;
      pp.y = e.clientY;
    }
    const g = gesture.current;
    if (g.kind === 'none') return;
    if (e.pointerType === 'pen') lastPenAt.current = Date.now();
    if (g.kind === 'pinch') {
      const touches = [...pointers.current.values()].filter((p) => p.type === 'touch');
      if (touches.length < 2) return;
      const [a, b] = touches;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const vp = viewport.current!;
      vp.scrollLeft -= cx - g.cx;
      vp.scrollTop -= cy - g.cy;
      g.cx = cx;
      g.cy = cy;
      const nz = g.zoom * (dist / g.dist);
      if (Math.abs(nz - useEditor.getState().zoom) > 0.01) zoomAt(nz, cx, cy);
      return;
    }
    if (g.kind === 'pan') {
      const vp = viewport.current!;
      growOnPan(e.clientX - g.lastX, e.clientY - g.lastY);
      vp.scrollLeft -= e.clientX - g.lastX;
      vp.scrollTop -= e.clientY - g.lastY;
      g.lastX = e.clientX;
      g.lastY = e.clientY;
      return;
    }
    const events = 'getCoalescedEvents' in e.nativeEvent ? (e.nativeEvent as PointerEvent).getCoalescedEvents() : [];
    const list = events.length ? events : [e.nativeEvent as PointerEvent];
    if (g.kind === 'draw') {
      for (const ev of list) {
        const [x, y] = localPoint(g.pageId, ev.clientX, ev.clientY);
        const pr = ev.pointerType === 'pen' ? ev.pressure || 0.5 : 0.5;
        if (ev.pointerType === 'pen' && ev.pressure > 0 && ev.pressure !== 0.5) g.pressureSeen = true;
        g.points.push([x, y, pr, Math.round(performance.now() - g.t0)]);
        if (Math.hypot(x - g.lastMove[0], y - g.lastMove[1]) > 4 / useEditor.getState().zoom) {
          g.lastMove = [x, y];
          if (!g.snap) armHold(g);
        }
      }
      requestAnimationFrame(() => gesture.current === g && drawLiveStroke(g));
      return;
    }
    if (g.kind === 'erase') {
      for (const ev of list) eraseAt(localPoint(g.pageId, ev.clientX, ev.clientY));
      return;
    }
    if (g.kind === 'lasso') {
      for (const ev of list) g.poly.push(localPoint(g.pageId, ev.clientX, ev.clientY));
      const l = live.current;
      if (l) {
        liveClear();
        l.ctx.setLineDash([6 / zoom, 5 / zoom]);
        l.ctx.strokeStyle = '#1460F2';
        l.ctx.lineWidth = 1.5 / zoom;
        l.ctx.fillStyle = 'rgba(20,96,242,.06)';
        l.ctx.beginPath();
        g.poly.forEach(([x, y], i) => (i ? l.ctx.lineTo(x, y) : l.ctx.moveTo(x, y)));
        l.ctx.closePath();
        l.ctx.fill();
        l.ctx.stroke();
      }
      return;
    }
    if (g.kind === 'shape') {
      g.end = localPoint(g.pageId, e.clientX, e.clientY);
      const st = useEditor.getState();
      const l = live.current;
      if (l) {
        liveClear();
        const so = shapeFromDrag(g.start, g.end, e.shiftKey);
        l.ctx.strokeStyle = st.styles.shape.color;
        l.ctx.lineWidth = st.styles.shape.width;
        l.ctx.lineCap = 'round';
        l.ctx.lineJoin = 'round';
        const path = new Path2D(shapePath(so));
        if (so.fill) {
          l.ctx.fillStyle = so.fill;
          l.ctx.fill(path);
        }
        l.ctx.stroke(path);
      }
      return;
    }
    if (g.kind === 'xform') {
      g.cur = localPoint(g.pageId, e.clientX, e.clientY);
      setPreview({ pageId: g.pageId, objects: reflowConnectors(detachMoved(applyXform(g, e.shiftKey), g.ids)) });
    }
  };

  const shapeFromDrag = (a: [number, number], b: [number, number], square: boolean): ShapeObj => {
    const st = useEditor.getState();
    let w = b[0] - a[0], h = b[1] - a[1];
    if (square && st.shape !== 'line' && st.shape !== 'arrow') {
      const m = Math.max(Math.abs(w), Math.abs(h));
      w = Math.sign(w || 1) * m;
      h = Math.sign(h || 1) * m;
    }
    const base = { id: uid(), type: 'shape' as const, kind: st.shape, rotation: 0, color: st.styles.shape.color, width: st.styles.shape.width, fill: st.shapeFill };
    if (st.shape === 'line' || st.shape === 'arrow') return { ...base, x: a[0], y: a[1], w, h };
    const nbx = normBox({ x: a[0], y: a[1], w, h });
    return { ...base, ...nbx };
  };

  const applyXform = (g: Extract<Gesture, { kind: 'xform' }>, keepRatio: boolean): PageObject[] => {
    const dx = g.cur[0] - g.start[0], dy = g.cur[1] - g.start[1];
    const b = g.box;
    if (g.handle === 'move') return g.before.map((o) => (g.ids.has(o.id) ? transformObj(o, dx, dy) : o));
    if (g.handle === 'rot') {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const a0 = Math.atan2(g.start[1] - cy, g.start[0] - cx);
      const a1 = Math.atan2(g.cur[1] - cy, g.cur[0] - cx);
      let ang = a1 - a0;
      const step = Math.PI / 12;
      if (keepRatio) ang = Math.round(ang / step) * step;
      return g.before.map((o) => (g.ids.has(o.id) ? rotateObj(o, ang, cx, cy) : o));
    }
    // corner resize: anchor at opposite corner
    const ax = g.handle.includes('w') ? b.x + b.w : b.x;
    const ay = g.handle.includes('n') ? b.y + b.h : b.y;
    const nw = Math.max(10, g.handle.includes('w') ? b.x + b.w - g.cur[0] : g.cur[0] - b.x);
    const nh = Math.max(10, g.handle.includes('n') ? b.y + b.h - g.cur[1] : g.cur[1] - b.y);
    let sx = nw / Math.max(1, b.w), sy = nh / Math.max(1, b.h);
    // proportional by default (keeps ink & text crisp); Shift frees aspect for boxes
    if (!keepRatio) sx = sy = Math.max(sx, sy);
    return g.before.map((o) => (g.ids.has(o.id) ? transformObj(o, 0, 0, sx, sy, ax, ay) : o));
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (g.kind === 'pinch') {
      if ([...pointers.current.values()].filter((p) => p.type === 'touch').length < 2) gesture.current = { kind: 'none' };
      return;
    }
    gesture.current = { kind: 'none' };
    const st = useEditor.getState();
    if (g.kind === 'draw') {
      if (g.holdTimer) clearTimeout(g.holdTimer);
      const page = session.pages.get(g.pageId);
      clearLive();
      if (!page) return;
      const tool = st.tool as StrokeObj['tool'];
      const style = st.styles[tool];
      const rec = recRef();
      let obj: PageObject;
      if (g.snap) {
        obj = { ...attachConnector(snapToShape(g.snap, style.color, style.width), page.objects), ...(rec ? { rec } : {}) };
        toast(t('recognizedShape'));
      } else {
        // normalise pressure for devices that never report it
        const pts = g.pressureSeen ? g.points : g.points.map((p) => [p[0], p[1], 0.5, p[3]] as StrokePoint);
        obj = { id: uid(), type: 'stroke', tool, color: style.color, width: style.width, points: pts.map((p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100, Math.round(p[2] * 100) / 100, p[3]]), ...(rec ? { rec } : {}) };
      }
      commitObjects(page.id, [...page.objects, obj]);
      return;
    }
    if (g.kind === 'erase') {
      setPreview(null);
      if (g.work !== g.before) commitObjects(g.pageId, g.work, g.before);
      return;
    }
    if (g.kind === 'lasso') {
      clearLive();
      const page = session.pages.get(g.pageId)!;
      const span = Math.hypot(g.poly[g.poly.length - 1][0] - g.start[0], g.poly[g.poly.length - 1][1] - g.start[1]);
      let ids: string[];
      if (g.poly.length < 6 || (span < 6 && g.poly.length < 12)) {
        // tap: pick topmost object under the point
        const o = [...page.objects].reverse().find((x) => hitObject(x, g.start[0], g.start[1], 6 / st.zoom));
        ids = o ? [o.id] : [];
      } else ids = page.objects.filter((o) => lassoContains(o, g.poly)).map((o) => o.id);
      setEditor({ selection: ids.length ? { pageId: page.id, ids } : null });
      return;
    }
    if (g.kind === 'shape') {
      clearLive();
      const page = session.pages.get(g.pageId)!;
      const so = attachConnector(shapeFromDrag(g.start, g.end, e.shiftKey), page.objects);
      if (Math.hypot(so.w, so.h) < 4) return;
      const rec = recRef();
      commitObjects(page.id, [...page.objects, { ...so, ...(rec ? { rec } : {}) }]);
      return;
    }
    if (g.kind === 'xform') {
      const after = applyXform(g, e.shiftKey);
      setPreview(null);
      if (g.cur[0] !== g.start[0] || g.cur[1] !== g.start[1]) {
        // locked objects never move
        const fixed = detachMoved(after.map((o, i) => (o.locked ? g.before[i] : o)), g.ids);
        commitObjects(g.pageId, fixed, g.before);
      } else if (g.handle === 'move') {
        // tap inside a selected text/sticky → edit
        const page = session.pages.get(g.pageId)!;
        const one = g.ids.size === 1 ? page.objects.find((o) => g.ids.has(o.id)) : null;
        if (one && (one.type === 'text' || one.type === 'sticky') && !one.locked) {
          editBefore.current = page.objects;
          setEditor({ selection: null, editing: { pageId: page.id, id: one.id } });
        }
      }
    }
  };

  const onPointerCancel = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (g.kind === 'draw' && g.holdTimer) clearTimeout(g.holdTimer);
    if (g.kind === 'erase' || g.kind === 'xform') setPreview(null);
    clearLive();
    gesture.current = { kind: 'none' };
  };

  // lose focus / rotate: cancel in-flight gestures cleanly
  useEffect(() => {
    const cancel = () => {
      pointers.current.clear();
      const g = gesture.current;
      if (g.kind === 'draw' && g.holdTimer) clearTimeout(g.holdTimer);
      if (g.kind !== 'none') {
        clearLive();
        setPreview(null);
        gesture.current = { kind: 'none' };
      }
    };
    window.addEventListener('blur', cancel);
    window.addEventListener('orientationchange', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      window.removeEventListener('orientationchange', cancel);
    };
  }, []);

  const onWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      zoomAt(useEditor.getState().zoom * Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY);
    } else growOnPan(-e.deltaX, -e.deltaY);
  };
  useEffect(() => {
    // React's onWheel is passive; register a non-passive listener to block browser zoom
    const vp = viewport.current;
    if (!vp) return;
    const h = (e: WheelEvent) => (e.ctrlKey || e.metaKey) && e.preventDefault();
    vp.addEventListener('wheel', h, { passive: false });
    return () => vp.removeEventListener('wheel', h);
  }, []);

  const toggleCheck = useCallback(
    (pageId: string, o: TextObj, i: number) => {
      const p = session.pages.get(pageId);
      if (!p) return;
      session.setObjects(
        pageId,
        p.objects.map((x) => (x.id === o.id ? { ...o, blocks: o.blocks.map((b, j) => (j === i ? { ...b, checked: !b.checked } : b)) } : x)),
      );
    },
    [session],
  );

  const editing = ed.editing;
  const editObj = editing ? session.pages.get(editing.pageId)?.objects.find((o) => o.id === editing.id) : null;
  const touchAction = 'none';
  const cursor = readOnly || ed.tool === 'hand' ? 'grab' : ed.tool === 'text' ? 'text' : ed.tool === 'selectText' ? 'text' : ed.tool === 'eraser' ? 'cell' : 'crosshair';

  return (
    <div
      ref={viewport}
      className={`viewport tool-${ed.tool}`}
      style={{ touchAction, cursor }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onWheel={onWheel}
      onContextMenu={(e) => {
        if (!(e.target as HTMLElement).closest('.tx-edit,.textLayer')) e.preventDefault();
      }}
      data-testid="viewport"
    >
      <div className="pages" style={{ minWidth: Math.max(...pages.map((p) => p.w), 0) * zoom + 32 }}>
        {pages.map((page) => {
          const idx = session.order().indexOf(page.id);
          return (
            <PageView
              key={page.id}
              page={page}
              index={idx}
              zoom={zoom}
              lang={lang}
              visible={visible.has(page.id) || pages.length <= 2}
              objects={preview?.pageId === page.id ? preview.objects : undefined}
              selection={ed.selection?.pageId === page.id ? ed.selection.ids : null}
              editingId={editing?.pageId === page.id ? editing.id : null}
              play={ed.play && ed.play.recId ? { recId: ed.play.recId, t: ed.play.t } : null}
              textSelect={ed.tool === 'selectText'}
              allowCheckToggle={!isPen(ed.tool) && ed.tool !== 'eraser'}
              onToggleCheck={toggleCheck}
              registerEl={registerEl}
              flash={flash === page.id}
            >
              {editing?.pageId === page.id && editObj?.type === 'text' && (
                <TextEditor key={editObj.id} session={session} pageId={page.id} obj={editObj} zoom={zoom} before={editBefore.current} />
              )}
              {editing?.pageId === page.id && editObj?.type === 'sticky' && (
                <StickyEditor key={editObj.id} session={session} pageId={page.id} obj={editObj} zoom={zoom} before={editBefore.current} />
              )}
            </PageView>
          );
        })}
      </div>
    </div>
  );
}

export type { EditorState };
