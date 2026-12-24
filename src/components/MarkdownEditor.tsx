// Markdown reader/editor: Nguồn / Chia đôi / Xem trước. The source string is the data; the
// preview is a rendering of it. Both panes stay mounted, so the caret, selection and the
// text field's own undo survive mode switches, and the reading position is carried across.
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MarkdownPreview, headingsOf } from './MarkdownPreview';
import { findFolded } from '../lib/text';
import { useT } from '../lib/store';
import { IcEdit, IcReader, IcSource, IcSplitView, IcToc } from './Icons';

export type MdMode = 'source' | 'split' | 'preview';
const PANE_MIN = 360;
const DIVIDER = 9;
const MODE_KEY = 'kimnotes.mdMode';
const RATIO_KEY = 'kimnotes.mdSplit';
const SYNC_KEY = 'kimnotes.mdScrollSync';
const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform);
const MODK = isMac ? '⌘⌥' : 'Ctrl+Alt+';

function readLS(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function writeLS(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* ignore */
  }
}

export interface MarkdownEditorProps {
  text: string;
  onChange?: (text: string) => void;
  readOnly?: boolean;
  /** starting mode; the person's last choice is remembered per device */
  initialMode?: MdMode;
  /** always start in this mode (an outside file opens in the preview) */
  startMode?: MdMode;
  /** scroll to the first match of a search query once */
  jumpQuery?: string | null;
  /** extra buttons in the bar (left of the mode switch) */
  barStart?: ReactNode;
  barEnd?: ReactNode;
  /** called when the editor wants more room (split on a narrow window) */
  onWantsRoom?: (want: boolean) => void;
  /** the line number reading starts at (kept across remounts by the host) */
  label: string;
}

export function MarkdownEditor({ text, onChange, readOnly, initialMode, startMode, jumpQuery, barStart, barEnd, onWantsRoom, label }: MarkdownEditorProps) {
  const crlf = text.includes('\r\n');
  const srcView = useMemo(() => (crlf ? text.replace(/\r\n/g, '\n') : text), [text, crlf]);
  const t = useT();
  const shell = useRef<HTMLDivElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const prev = useRef<HTMLDivElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1200);
  const [mode, setModeState] = useState<MdMode>(() => startMode ?? (readLS(MODE_KEY) as MdMode | null) ?? initialMode ?? 'preview');
  const [ratio, setRatio] = useState(() => Number(readLS(RATIO_KEY)) || 0.5);
  const [syncOn, setSyncOn] = useState(() => readLS(SYNC_KEY) !== '0');
  const [toc, setToc] = useState(false);
  const shown = useDeferredValue(text);
  const narrow = width < 760;
  const canSplit = width >= PANE_MIN * 2 + DIVIDER;
  // phones: Nguồn / Xem trước only; a split that no longer fits reads as preview
  const eff: MdMode = mode === 'split' && !canSplit ? 'preview' : mode;
  const heads = useMemo(() => headingsOf(shown), [shown]);

  useLayoutEffect(() => {
    const el = shell.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // ask the host for room (collapse lists / sidebar) while splitting on a mid-size screen
  useEffect(() => {
    onWantsRoom?.(mode === 'split' && !narrow);
    return () => onWantsRoom?.(false);
  }, [mode, narrow, onWantsRoom]);

  /* ───────── line geometry of the wrapped source ───────── */
  const tops = useRef<number[] | null>(null);
  const topsFor = useRef<{ text: string; w: number } | null>(null);
  const lineTops = useCallback((): number[] => {
    const el = ta.current;
    const m = mirror.current;
    if (!el || !m) return [];
    const w = el.clientWidth;
    if (tops.current && topsFor.current && topsFor.current.text === el.value && topsFor.current.w === w) return tops.current;
    const cs = getComputedStyle(el);
    m.style.width = `${w}px`;
    m.style.padding = cs.padding;
    m.style.font = cs.font;
    m.style.lineHeight = cs.lineHeight;
    m.style.letterSpacing = cs.letterSpacing;
    m.style.tabSize = cs.tabSize;
    const lines = el.value.split('\n');
    const frag = document.createDocumentFragment();
    for (const l of lines) {
      const d = document.createElement('div');
      d.textContent = l.replace(/\r$/, '') || '\u200b';
      frag.appendChild(d);
    }
    m.replaceChildren(frag);
    const out = new Array<number>(lines.length);
    const kids = m.children;
    for (let i = 0; i < kids.length; i++) out[i] = (kids[i] as HTMLElement).offsetTop;
    m.replaceChildren();
    tops.current = out;
    topsFor.current = { text: el.value, w };
    return out;
  }, []);

  /** Source line (1-based, fractional) at the top of the source pane. */
  const sourceLineAtTop = useCallback(() => {
    const el = ta.current;
    if (!el) return 1;
    const tp = lineTops();
    if (!tp.length) return 1;
    const y = el.scrollTop;
    let lo = 0;
    let hi = tp.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (tp[mid] <= y) lo = mid;
      else hi = mid - 1;
    }
    const next = tp[lo + 1] ?? el.scrollHeight;
    const frac = next > tp[lo] ? (y - tp[lo]) / (next - tp[lo]) : 0;
    return lo + 1 + Math.max(0, Math.min(1, frac));
  }, [lineTops]);

  const scrollSourceToLine = useCallback(
    (line: number) => {
      const el = ta.current;
      if (!el) return;
      const tp = lineTops();
      const i = Math.max(0, Math.min(tp.length - 1, Math.floor(line) - 1));
      const next = tp[i + 1] ?? el.scrollHeight;
      el.scrollTop = (tp[i] ?? 0) + (next - (tp[i] ?? 0)) * (line - Math.floor(line));
    },
    [lineTops],
  );

  const blocks = useCallback(() => {
    const p = prev.current;
    if (!p) return [] as { line: number; top: number }[];
    const base = p.getBoundingClientRect().top - p.scrollTop;
    return [...p.querySelectorAll<HTMLElement>('.md-body > [data-line]')].map((el) => ({ line: Number(el.dataset.line), top: el.getBoundingClientRect().top - base }));
  }, []);

  const previewLineAtTop = useCallback(() => {
    const p = prev.current;
    const bs = blocks();
    if (!p || !bs.length) return 1;
    const y = p.scrollTop + 4;
    let i = 0;
    while (i + 1 < bs.length && bs[i + 1].top <= y) i++;
    const a = bs[i];
    const b = bs[i + 1];
    if (!b || y < a.top) return a.line;
    return a.line + ((y - a.top) / Math.max(1, b.top - a.top)) * (b.line - a.line);
  }, [blocks]);

  const scrollPreviewToLine = useCallback(
    (line: number, smooth = false) => {
      const p = prev.current;
      const bs = blocks();
      if (!p || !bs.length) return;
      let i = 0;
      while (i + 1 < bs.length && bs[i + 1].line <= line) i++;
      const a = bs[i];
      const b = bs[i + 1];
      const y = b && line > a.line ? a.top + ((line - a.line) / Math.max(1, b.line - a.line)) * (b.top - a.top) : line < a.line ? 0 : a.top;
      p.scrollTo({ top: Math.max(0, y - 4), behavior: smooth ? 'smooth' : 'auto' });
    },
    [blocks],
  );

  /* ───────── scroll sync (both ways, no feedback loop) ───────── */
  const lock = useRef<{ side: 'src' | 'prev'; until: number } | null>(null);
  const onSourceScroll = () => {
    if (eff !== 'split' || !syncOn) return;
    const l = lock.current;
    if (l && l.side === 'prev' && performance.now() < l.until) return;
    lock.current = { side: 'src', until: performance.now() + 120 };
    scrollPreviewToLine(sourceLineAtTop());
  };
  const onPreviewScroll = () => {
    if (eff !== 'split' || !syncOn) return;
    const l = lock.current;
    if (l && l.side === 'src' && performance.now() < l.until) return;
    lock.current = { side: 'prev', until: performance.now() + 120 };
    scrollSourceToLine(previewLineAtTop());
  };

  /* ───────── mode switching keeps the reading position ───────── */
  const carry = useRef<number | null>(null);
  const setMode = (m: MdMode) => {
    if (m === mode) return;
    carry.current = eff === 'preview' ? previewLineAtTop() : sourceLineAtTop();
    if (m === 'preview') ta.current?.blur(); // phones: the keyboard goes away
    setModeState(m);
    writeLS(MODE_KEY, m);
  };
  useLayoutEffect(() => {
    const line = carry.current;
    if (line == null) return;
    carry.current = null;
    if (eff !== 'preview') scrollSourceToLine(line);
    if (eff !== 'source') scrollPreviewToLine(line);
    if (eff === 'source' && !readOnly) ta.current?.focus({ preventScroll: true });
  }, [eff, scrollSourceToLine, scrollPreviewToLine, readOnly]);

  // jump to a search match once the preview has rendered
  const jumped = useRef<string | null>(null);
  useEffect(() => {
    if (!jumpQuery || jumped.current === jumpQuery) return;
    const r = findFolded(srcView, jumpQuery);
    if (!r) return;
    jumped.current = jumpQuery;
    const line = srcView.slice(0, r[0]).split('\n').length;
    requestAnimationFrame(() => {
      if (eff !== 'source') scrollPreviewToLine(line, true);
      if (eff !== 'preview') {
        scrollSourceToLine(Math.max(1, line - 2));
        ta.current?.setSelectionRange(r[0], r[1]);
      }
    });
  }, [jumpQuery, srcView, eff, scrollPreviewToLine, scrollSourceToLine]);

  // Ctrl/Cmd+Alt+1/2/3 switch modes
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || !e.altKey) return;
      if (!shell.current?.isConnected) return;
      const m: MdMode | null = e.code === 'Digit1' ? 'source' : e.code === 'Digit2' ? 'split' : e.code === 'Digit3' ? 'preview' : null;
      if (!m) return;
      e.preventDefault();
      setMode(m === 'split' && !canSplit ? 'preview' : m);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  /* ───────── divider ───────── */
  const dragDivider = (e: React.PointerEvent) => {
    const el = shell.current?.querySelector<HTMLElement>('.md-panes');
    if (!el) return;
    e.preventDefault();
    const rect = el.getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const min = PANE_MIN / rect.width;
      const r = Math.max(min, Math.min(1 - min, (ev.clientX - rect.left) / rect.width));
      setRatio(r);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setRatio((r) => (writeLS(RATIO_KEY, String(r)), r));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const keyDivider = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home') return;
    e.preventDefault();
    const w = shell.current?.querySelector<HTMLElement>('.md-panes')?.clientWidth ?? 1000;
    const min = PANE_MIN / w;
    const r = e.key === 'Home' ? 0.5 : Math.max(min, Math.min(1 - min, ratio + (e.key === 'ArrowLeft' ? -0.03 : 0.03)));
    setRatio(r);
    writeLS(RATIO_KEY, String(r));
  };

  const goHeading = (h: { id: string; line: number }) => {
    if (eff === 'source') {
      scrollSourceToLine(h.line);
      ta.current?.focus({ preventScroll: true });
    } else {
      const el = prev.current?.querySelector<HTMLElement>(`[id="${CSS.escape(h.id)}"]`);
      if (el && prev.current) prev.current.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' });
      if (eff === 'split') scrollSourceToLine(h.line);
    }
    if (narrow) setToc(false);
  };

  const modes: { m: MdMode; label: string; icon: ReactNode; key: string }[] = [
    { m: 'source', label: t('mdSource'), icon: <IcSource size={17} />, key: '1' },
    ...(narrow ? [] : [{ m: 'split' as MdMode, label: t('mdSplit'), icon: <IcSplitView size={17} />, key: '2' }]),
    { m: 'preview', label: t('mdPreview'), icon: <IcReader size={17} />, key: '3' },
  ];
  const tocAvailable = heads.length > 1 && (width >= 980 || narrow);

  return (
    <div ref={shell} className={`md-editor mode-${eff} ${narrow ? 'narrow' : ''} ${toc && tocAvailable ? 'with-toc' : ''}`} data-testid="md-editor" data-mode={eff}>
      <div className="md-bar" role="toolbar" aria-label={label}>
        {barStart}
        <span className="spacer" />
        {tocAvailable && eff !== 'source' && (
          <button className={`icon-btn sm ${toc ? 'on' : ''}`} aria-pressed={toc} onClick={() => setToc(!toc)} aria-label={t('docToc')} title={t('docToc')}>
            <IcToc size={18} />
          </button>
        )}
        {eff === 'split' && (
          <label className="md-sync-toggle" title={t('mdScrollSyncHint')}>
            <input
              type="checkbox"
              checked={syncOn}
              onChange={(e) => {
                setSyncOn(e.target.checked);
                writeLS(SYNC_KEY, e.target.checked ? '1' : '0');
              }}
            />
            <span>{t('mdScrollSync')}</span>
          </label>
        )}
        <div className="seg md-modes" role="radiogroup" aria-label={t('mdMode')}>
          {modes.map((x) => (
            <button
              key={x.m}
              role="radio"
              aria-checked={eff === x.m}
              aria-pressed={eff === x.m}
              disabled={x.m === 'split' && !canSplit}
              onClick={() => setMode(x.m)}
              title={`${x.label} (${MODK}${x.key})${x.m === 'split' && !canSplit ? ` — ${t('mdSplitNarrow')}` : ''}`}
              data-testid={`md-mode-${x.m}`}
            >
              {x.icon}
              <span>{x.label}</span>
            </button>
          ))}
        </div>
        {barEnd}
      </div>
      <div className="md-main">
        <div className="md-panes" style={eff === 'split' ? { gridTemplateColumns: `minmax(${PANE_MIN}px, ${ratio}fr) ${DIVIDER}px minmax(${PANE_MIN}px, ${1 - ratio}fr)` } : undefined}>
          <div className="md-pane md-src" hidden={eff === 'preview'}>
            <textarea
              ref={ta}
              className="md-textarea"
              value={srcView}
              readOnly={readOnly}
              // a textarea always reports LF; give the file back its own line endings
              onChange={(e) => onChange?.(crlf ? e.target.value.replace(/\r?\n/g, '\r\n') : e.target.value)}
              onScroll={onSourceScroll}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label={`${t('mdSource')}: ${label}`}
              data-testid="md-source"
            />
            <div ref={mirror} className="md-mirror" aria-hidden="true" />
          </div>
          {eff === 'split' && (
            <div
              className="md-divider"
              role="separator"
              aria-orientation="vertical"
              aria-label={t('mdResize')}
              aria-valuenow={Math.round(ratio * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              tabIndex={0}
              onPointerDown={dragDivider}
              onDoubleClick={() => (setRatio(0.5), writeLS(RATIO_KEY, '0.5'))}
              onKeyDown={keyDivider}
            />
          )}
          <div className="md-pane md-prev" hidden={eff === 'source'} ref={prev} onScroll={onPreviewScroll} tabIndex={-1}>
            <div className="md-col">
              {!shown.trim() ? (
                <div className="md-empty">
                  <IcEdit size={22} />
                  <strong>{t('mdEmptyFile')}</strong>
                  {!readOnly && (
                    <button className="btn btn-sm" onClick={() => setMode('source')}>
                      {t('mdEdit')}
                    </button>
                  )}
                </div>
              ) : (
                <MarkdownPreview source={shown} scrollRef={prev} />
              )}
            </div>
          </div>
        </div>
        {toc && tocAvailable && eff !== 'source' && (
          <nav className="md-toc" aria-label={t('docToc')}>
            <h3>{t('docToc')}</h3>
            {heads.map((h, i) => (
              <button key={`${h.id}-${i}`} className={`lv${Math.min(h.level, 4)}`} onClick={() => goHeading(h)}>
                {h.text}
              </button>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
