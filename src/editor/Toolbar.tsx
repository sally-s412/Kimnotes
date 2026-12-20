import { useApp, updateSettings, useT } from '../lib/store';
import { uid } from '../lib/text';
import type { PenTool, ShapeKind } from '../lib/types';
import { showMenu, closeMenu } from '../lib/ui';
import {
  IcArrow,
  IcBallpoint,
  IcBrush,
  IcCircle,
  IcDiamond,
  IcEraser,
  IcFountain,
  IcHand,
  IcHighlighter,
  IcImage,
  IcLasso,
  IcLine,
  IcMic,
  IcRect,
  IcRedo,
  IcShapes,
  IcSticker,
  IcSticky,
  IcText,
  IcTriangle,
  IcUndo,
} from '../components/Icons';
import { pickFile } from '../lib/importers';
import { startRecording, useRec } from './audio';
import { insertImage, insertSticker, STICKERS } from './insert';
import { useSessionVersion, type DocSession } from './session';
import { HL_COLORS, isPen, setEditor, STICKY_COLORS, useEditor, WIDTHS, type Tool } from './state';

const penIcon = (t: PenTool, size = 22) =>
  t === 'fountain' ? <IcFountain size={size} /> : t === 'ballpoint' ? <IcBallpoint size={size} /> : t === 'brush' ? <IcBrush size={size} /> : <IcHighlighter size={size} />;
const shapeIcon = (k: ShapeKind, size = 20) =>
  k === 'rect' ? <IcRect size={size} /> : k === 'ellipse' ? <IcCircle size={size} /> : k === 'triangle' ? <IcTriangle size={size} /> : k === 'diamond' ? <IcDiamond size={size} /> : k === 'line' ? <IcLine size={size} /> : <IcArrow size={size} />;

function ToolBtn({ tool, label, icon, onReselect, onSelect, kbd }: { tool: Tool; label: string; icon: React.ReactNode; onReselect?: (el: HTMLElement) => void; onSelect?: () => void; kbd?: string }) {
  const active = useEditor((s) => s.tool === tool);
  return (
    <button
      className={`tb-btn ${active ? 'active' : ''}`}
      aria-pressed={active}
      aria-label={label}
      title={kbd ? `${label} (${kbd})` : label}
      onClick={(e) => {
        if (active && onReselect) onReselect(e.currentTarget);
        else {
          setEditor({ tool, selection: null, seekByInk: false });
          onSelect?.();
        }
      }}
    >
      {icon}
    </button>
  );
}

function PenMenu() {
  const t = useT();
  const ed = useEditor();
  const presets = useApp((s) => s.settings.penPresets);
  const tool = isPen(ed.tool) ? ed.tool : 'fountain';
  const st = ed.styles[tool];
  return (
    <div className="pop">
      <div className="pop-row">
        {(['fountain', 'ballpoint', 'brush'] as PenTool[]).map((p) => (
          <button key={p} className={`pop-tool ${ed.tool === p ? 'on' : ''}`} aria-pressed={ed.tool === p} onClick={() => setEditor({ tool: p })}>
            {penIcon(p, 24)}
            <span>{t(p)}</span>
          </button>
        ))}
      </div>
      <label className="pop-slider">
        {t('thickness')} <input type="range" min={0.6} max={tool === 'highlighter' ? 40 : 14} step={0.2} value={st.width} onChange={(e) => setEditor({ styles: { ...ed.styles, [tool]: { ...st, width: +e.target.value } } })} />
        <span>{st.width.toFixed(1)}</span>
      </label>
      <label className="pop-slider">
        {t('color')} <input type="color" value={st.color} onChange={(e) => setEditor({ styles: { ...ed.styles, [tool]: { ...st, color: e.target.value } } })} />
      </label>
      <div className="menu-label">{t('presets')}</div>
      <div className="preset-row">
        {presets.map((p) => (
          <button
            key={p.id}
            className="preset"
            title={`${t(p.tool)} ${p.width}`}
            onClick={() => setEditor({ tool: p.tool, styles: { ...useEditor.getState().styles, [p.tool]: { color: p.color, width: p.width } } })}
            onContextMenu={(e) => {
              e.preventDefault();
              updateSettings({ penPresets: presets.filter((x) => x.id !== p.id) });
            }}
            aria-label={`${t(p.tool)} ${p.color} ${p.width}`}
          >
            <span style={{ color: p.color }}>{penIcon(p.tool, 18)}</span>
            <span className="pw" style={{ background: p.color, height: Math.min(8, p.width) }} />
          </button>
        ))}
        <button className="preset add" onClick={() => updateSettings({ penPresets: [...presets, { id: uid(), tool, color: st.color, width: st.width }].slice(-10) })} aria-label={t('savePreset')} title={t('savePreset')}>
          +
        </button>
      </div>
      <p className="pop-hint">{t('holdToShape')}</p>
    </div>
  );
}

function EraserMenu() {
  const t = useT();
  const ed = useEditor();
  return (
    <div className="pop">
      <div className="seg" style={{ width: '100%' }}>
        <button aria-pressed={ed.eraser === 'stroke'} onClick={() => setEditor({ eraser: 'stroke' })}>{t('eraseStroke')}</button>
        <button aria-pressed={ed.eraser === 'area'} onClick={() => setEditor({ eraser: 'area' })}>{t('eraseArea')}</button>
      </div>
      <label className="pop-slider">
        {t('size')} <input type="range" min={6} max={60} value={ed.eraserSize} onChange={(e) => setEditor({ eraserSize: +e.target.value })} />
      </label>
    </div>
  );
}

function ShapeMenu() {
  const t = useT();
  const ed = useEditor();
  const kinds: ShapeKind[] = ['rect', 'ellipse', 'triangle', 'diamond', 'line', 'arrow'];
  return (
    <div className="pop">
      <div className="pop-grid">
        {kinds.map((k) => (
          <button key={k} className={`pop-tool ${ed.shape === k ? 'on' : ''}`} aria-pressed={ed.shape === k} onClick={() => setEditor({ shape: k, tool: 'shape' })}>
            {shapeIcon(k, 24)}
            <span>{t(k)}</span>
          </button>
        ))}
      </div>
      <div className="seg" style={{ width: '100%', marginTop: 8 }}>
        <button aria-pressed={!ed.shapeFill} onClick={() => setEditor({ shapeFill: null })}>{t('noFill')}</button>
        <button aria-pressed={!!ed.shapeFill} onClick={() => setEditor({ shapeFill: '#D6E4FF' })}>{t('fill')}</button>
      </div>
    </div>
  );
}

export function Toolbar({ session, pageId }: { session: DocSession | null; pageId: string | null }) {
  const t = useT();
  const ed = useEditor();
  const colors = useApp((s) => s.settings.colors);
  const rec = useRec((s) => s.status);
  useSessionVersion(session); // undo/redo availability
  const penTool: PenTool = ed.tool === 'ballpoint' || ed.tool === 'brush' || ed.tool === 'fountain' ? ed.tool : ed.lastPen;
  const styleKey: PenTool | 'shape' = isPen(ed.tool) ? ed.tool : ed.tool === 'shape' ? 'shape' : penTool;
  const style = ed.styles[styleKey];
  const palette = ed.tool === 'highlighter' ? HL_COLORS : ed.tool === 'sticky' ? STICKY_COLORS : colors.slice(0, 5);
  const curColor = ed.tool === 'sticky' ? ed.stickyColor : style.color;

  const setColor = (c: string) => {
    if (ed.tool === 'sticky') return setEditor({ stickyColor: c });
    const sel = ed.selection;
    if (sel && session) {
      // recolor selection
      const p = session.pages.get(sel.pageId);
      if (p) session.setObjects(sel.pageId, p.objects.map((o) => (sel.ids.includes(o.id) && 'color' in o && o.type !== 'sticky' ? { ...o, color: c } : o)));
    }
    setEditor({ styles: { ...ed.styles, [styleKey]: { ...style, color: c } } });
  };

  return (
    <div className="toolbar" role="toolbar" aria-label={t('menu')}>
      <div className="tb-group">
        <button className="tb-btn" aria-label={t('undo')} title={`${t('undo')} (Ctrl+Z)`} disabled={!session?.canUndo} onClick={() => session?.undo()}>
          <IcUndo />
        </button>
        <button className="tb-btn" aria-label={t('redo')} title={`${t('redo')} (Ctrl+Shift+Z)`} disabled={!session?.canRedo} onClick={() => session?.redo()}>
          <IcRedo />
        </button>
      </div>
      <span className="tb-sep" />
      <div className="tb-group">
        <ToolBtn tool={penTool} label={t(penTool)} icon={penIcon(penTool)} kbd="P" onReselect={(el) => showMenu(el, null, <PenMenu />, t(penTool))} />
        <ToolBtn tool="highlighter" label={t('highlighter')} icon={<IcHighlighter style={{ ['--hl-swatch' as string]: ed.styles.highlighter.color }} />} kbd="H" onReselect={(el) => showMenu(el, null, <PenMenu />)} />
        <ToolBtn tool="eraser" label={`${t('eraser')} – ${ed.eraser === 'stroke' ? t('eraseStroke') : t('eraseArea')}`} icon={<IcEraser />} kbd="E" onReselect={(el) => showMenu(el, null, <EraserMenu />)} />
        <ToolBtn tool="lasso" label={t('lasso')} icon={<IcLasso />} kbd="L" />
      </div>
      <span className="tb-sep" />
      <div className="tb-group">
        <ToolBtn tool="shape" label={`${t('shapes')} – ${t(ed.shape)}`} icon={ed.tool === 'shape' ? shapeIcon(ed.shape, 22) : <IcShapes />} kbd="S" onReselect={(el) => showMenu(el, null, <ShapeMenu />)} />
        {/* Text: tapping it again (or picking it on a touch screen) opens a text box below the
            last thing on the page, so typing starts right away */}
        <ToolBtn
          tool="text"
          label={t('text')}
          icon={<IcText />}
          kbd="T · Enter"
          onReselect={() => window.dispatchEvent(new Event('kim:append-text'))}
          onSelect={() => matchMedia('(pointer: coarse)').matches && window.dispatchEvent(new Event('kim:append-text'))}
        />
        <ToolBtn tool="sticky" label={t('sticky')} icon={<IcSticky />} />
        <button
          className="tb-btn"
          aria-label={t('image')}
          title={t('image')}
          onClick={async () => {
            if (!session || !pageId) return;
            const f = await pickFile('image/*');
            if (f) await insertImage(session, pageId, f);
          }}
        >
          <IcImage />
        </button>
        <button
          className="tb-btn"
          aria-label={t('sticker')}
          title={t('sticker')}
          onClick={(e) =>
            showMenu(
              e.currentTarget,
              null,
              <div className="sticker-grid">
                {STICKERS.map((s) => (
                  <button
                    key={s.id}
                    className="sticker"
                    aria-label={s.id}
                    onClick={() => {
                      closeMenu();
                      if (session && pageId) void insertSticker(session, pageId, s.id);
                    }}
                    dangerouslySetInnerHTML={{ __html: s.svg }}
                  />
                ))}
              </div>,
              t('stickers'),
            )
          }
        >
          <IcSticker />
        </button>
        <button
          className={`tb-btn ${rec !== 'idle' ? 'rec-on' : ''}`}
          aria-label={t('record')}
          title={t('record')}
          aria-pressed={rec !== 'idle'}
          onClick={() => (rec === 'idle' && session ? void startRecording(session.notebookId) : setEditor({ panel: 'audio' }))}
        >
          <IcMic />
        </button>
        <ToolBtn tool="hand" label={t('hand')} icon={<IcHand />} />
      </div>
      <span className="tb-sep" />
      <div className="tb-group colors" role="radiogroup" aria-label={t('color')}>
        {palette.map((c) => (
          <button key={c} role="radio" aria-checked={curColor.toLowerCase() === c.toLowerCase()} className="color-dot" style={{ ['--c' as string]: c }} aria-label={c} onClick={() => setColor(c)} />
        ))}
        <label className="color-dot custom" aria-label={t('color')} title={t('color')}>
          <input type="color" value={curColor} onChange={(e) => setColor(e.target.value)} />
        </label>
      </div>
      {(isPen(ed.tool) || ed.tool === 'shape') && (
        <>
          <span className="tb-sep" />
          <div className="tb-group widths" role="radiogroup" aria-label={t('thickness')}>
            {WIDTHS[styleKey].map((w, i) => (
              <button
                key={i}
                role="radio"
                aria-checked={Math.abs(style.width - w) < 0.05}
                className="width-btn"
                aria-label={[t('thin'), t('medium'), t('thick')][i]}
                title={[t('thin'), t('medium'), t('thick')][i]}
                onClick={() => setEditor({ styles: { ...ed.styles, [styleKey]: { ...style, width: w } } })}
              >
                <span style={{ height: Math.max(2, Math.min(10, (i + 1) * 2.2)), background: ed.tool === 'highlighter' ? style.color : undefined }} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
