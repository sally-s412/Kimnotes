import { memo } from 'react';
import type { PageObject, TextBlock, TextObj } from '../lib/types';
import { useAssetUrl } from '../components/Cover';
import { FONT_STACK, shapePath, strokePath } from './geometry';

export function BlocksView({ blocks, onToggle }: { blocks: TextBlock[]; onToggle?: (i: number) => void }) {
  return (
    <>
      {blocks.map((b, i) => (
        <div key={i} className={`blk ${b.type}${b.checked ? ' done' : ''}`} data-checked={b.type === 'check' ? String(!!b.checked) : undefined}>
          {b.type === 'check' && (
            <span
              className="cb"
              contentEditable={false}
              onPointerDown={onToggle ? (e) => (e.stopPropagation(), e.preventDefault(), onToggle(i)) : undefined}
              role="checkbox"
              aria-checked={!!b.checked}
            />
          )}
          {b.runs.length === 0 || (b.runs.length === 1 && !b.runs[0].text) ? (
            <br />
          ) : (
            b.runs.map((r, j) => {
              const style: React.CSSProperties = {};
              if (r.b) style.fontWeight = 700;
              if (r.i) style.fontStyle = 'italic';
              if (r.u) style.textDecoration = 'underline';
              if (r.color) style.color = r.color;
              return Object.keys(style).length ? (
                <span key={j} style={style}>
                  {r.text}
                </span>
              ) : (
                <span key={j}>{r.text}</span>
              );
            })
          )}
        </div>
      ))}
    </>
  );
}

export function textStyle(o: Pick<TextObj, 'font' | 'size' | 'color'>): React.CSSProperties {
  return { fontFamily: FONT_STACK[o.font], fontSize: o.size, color: o.color };
}

const ImageEl = memo(function ImageEl({ o }: { o: Extract<PageObject, { type: 'image' }> }) {
  const url = useAssetUrl(o.assetId);
  return url ? <image href={url} x={o.x} y={o.y} width={o.w} height={o.h} preserveAspectRatio="none" /> : <rect x={o.x} y={o.y} width={o.w} height={o.h} fill="#e8ecf4" />;
});

function rot(o: { x: number; y: number; w: number; h: number; rotation: number }) {
  return o.rotation ? `rotate(${o.rotation} ${o.x + o.w / 2} ${o.y + o.h / 2})` : undefined;
}

export const ObjectView = memo(function ObjectView({ o, dim, hidden, onToggleCheck }: { o: PageObject; dim?: boolean; hidden?: boolean; onToggleCheck?: (o: TextObj, i: number) => void }) {
  if (hidden) return null;
  const op = dim ? 0.16 : undefined;
  switch (o.type) {
    case 'stroke':
      return (
        <path
          d={strokePath(o)}
          fill={o.color}
          opacity={o.tool === 'highlighter' ? (dim ? 0.1 : 0.4) : op}
          style={o.tool === 'highlighter' ? { mixBlendMode: 'multiply' } : undefined}
          data-id={o.id}
        />
      );
    case 'shape':
      return (
        <path
          d={shapePath(o)}
          transform={o.kind === 'line' || o.kind === 'arrow' ? undefined : rot(o)}
          fill={o.fill && o.kind !== 'line' && o.kind !== 'arrow' ? o.fill : 'none'}
          stroke={o.color}
          strokeWidth={o.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={op}
          data-id={o.id}
        />
      );
    case 'image':
      return (
        <g transform={rot(o)} opacity={op} data-id={o.id}>
          <ImageEl o={o} />
        </g>
      );
    case 'text':
      return (
        <g transform={rot(o)} opacity={op} data-id={o.id}>
          <foreignObject x={o.x} y={o.y} width={Math.max(o.w, 10)} height={Math.max(o.h, 10) + 400} style={{ overflow: 'visible', pointerEvents: 'none' }}>
            <div className="tx" style={{ ...textStyle(o), width: o.w }}>
              <BlocksView blocks={o.blocks} onToggle={onToggleCheck ? (i) => onToggleCheck(o, i) : undefined} />
            </div>
          </foreignObject>
        </g>
      );
    case 'sticky':
      return (
        <g transform={rot(o)} opacity={op} data-id={o.id}>
          <foreignObject x={o.x} y={o.y} width={o.w} height={o.h} style={{ overflow: 'visible' }}>
            <div className="sticky" style={{ background: o.color, width: o.w, height: o.h }}>
              {o.text}
            </div>
          </foreignObject>
        </g>
      );
  }
});
