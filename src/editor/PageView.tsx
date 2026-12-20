import { memo, useEffect, useRef, useState } from 'react';
import { paperUrl } from '../lib/papers';
import { renderPdfPage, renderPdfTextLayer } from '../lib/pdf';
import type { Lang, Page, PageObject, StickyObj, TextObj } from '../lib/types';
import { objBox, unionBox } from './geometry';
import { ObjectView } from './Objects';

const DPR = () => Math.min(2.5, window.devicePixelRatio || 1);

function PdfLayer({ page, zoom }: { page: Page; zoom: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    const bg = page.background;
    if (!bg) return;
    let cancelled = false;
    const id = setTimeout(async () => {
      try {
        const off = document.createElement('canvas');
        await renderPdfPage(bg.assetId, bg.index, page.w, zoom * DPR(), off);
        if (cancelled || !ref.current) return;
        const c = ref.current;
        c.width = off.width;
        c.height = off.height;
        c.getContext('2d')!.drawImage(off, 0, 0);
        setErr(false);
      } catch (e) {
        console.warn(e);
        if (!cancelled) setErr(true);
      }
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [page.background, page.w, zoom]);
  return (
    <>
      <canvas ref={ref} className="pdf-layer" aria-hidden="true" />
      {err && <div className="page-err">PDF ⚠</div>}
    </>
  );
}

function PdfTextLayer({ page }: { page: Page }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bg = page.background;
    if (!bg || !ref.current) return;
    let tl: { cancel: () => void } | null = null;
    void renderPdfTextLayer(bg.assetId, bg.index, page.w, ref.current).then((x) => (tl = x)).catch(() => {});
    return () => tl?.cancel();
  }, [page.background, page.w]);
  return <div ref={ref} className="textLayer pdf-text" />;
}

export interface PageViewProps {
  page: Page;
  index: number;
  zoom: number;
  lang: Lang;
  visible: boolean;
  objects?: PageObject[]; // preview override
  selection: string[] | null;
  editingId: string | null;
  play: { recId: string; t: number } | null;
  textSelect: boolean;
  allowCheckToggle: boolean;
  onToggleCheck: (pageId: string, o: TextObj, i: number) => void;
  registerEl: (id: string, el: HTMLDivElement | null) => void;
  children?: React.ReactNode;
  flash?: boolean;
}

export const PageView = memo(function PageView(p: PageViewProps) {
  const { page, zoom } = p;
  const objects = p.objects ?? page.objects;
  const W = page.w * zoom;
  const H = page.h * zoom;
  const selSet = p.selection ? new Set(p.selection) : null;
  const selBox = selSet ? unionBox(objects.filter((o) => selSet.has(o.id)).map(objBox)) : null;
  return (
    <div
      className={`page ${p.flash ? 'flash' : ''}`}
      data-page-id={page.id}
      ref={(el) => p.registerEl(page.id, el)}
      style={{ width: W, height: H, backgroundImage: p.visible ? `url("${paperUrl(page.templateId, page.w, page.h, p.lang)}")` : undefined }}
      aria-label={`${page.title || ''} ${p.index + 1}`}
      role="img"
    >
      {p.visible && (
        <>
          {page.background && <PdfLayer page={page} zoom={zoom} />}
          <svg className="ink" width={W} height={H} viewBox={`0 0 ${page.w} ${page.h}`} aria-hidden="true">
            {objects.map((o) => (
              <ObjectView
                key={o.id}
                o={o}
                hidden={o.id === p.editingId}
                dim={!!p.play && o.rec?.recId === p.play.recId && o.rec.t > p.play.t}
                onToggleCheck={p.allowCheckToggle && o.type === 'text' ? (oo, i) => p.onToggleCheck(page.id, oo, i) : undefined}
              />
            ))}
            {selBox && (
              <g className="sel-outline">
                {objects
                  .filter((o) => selSet!.has(o.id))
                  .map((o) => {
                    const b = objBox(o);
                    return <rect key={o.id} x={b.x} y={b.y} width={b.w} height={b.h} fill="none" vectorEffect="non-scaling-stroke" />;
                  })}
              </g>
            )}
          </svg>
          {p.textSelect && page.background && <PdfTextLayer page={page} />}
          {selBox && (
            <div className="sel-box" style={{ left: selBox.x * zoom - 6, top: selBox.y * zoom - 6, width: selBox.w * zoom + 12, height: selBox.h * zoom + 12 }} data-handle="move">
              {(['nw', 'ne', 'sw', 'se'] as const).map((h) => (
                <span key={h} className={`handle ${h}`} data-handle={h} />
              ))}
              <span className="handle rot" data-handle="rot" />
            </div>
          )}
          {p.children}
        </>
      )}
      <span className="page-no" aria-hidden="true">{p.index + 1}</span>
    </div>
  );
});

export function stickyOrText(o: PageObject): o is TextObj | StickyObj {
  return o.type === 'text' || o.type === 'sticky';
}
