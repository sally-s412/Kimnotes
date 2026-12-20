import { memo, useEffect, useState } from 'react';
import { coverUrl, getPreset } from '../lib/covers';
import type { CoverSpec } from '../lib/types';
import { assetUrl, assetUrlSync } from '../editor/render';
import { LogoMark } from './Logo';

export function useAssetUrl(id: string | undefined | null) {
  const [url, setUrl] = useState<string | undefined>(() => (id ? assetUrlSync(id) : undefined));
  useEffect(() => {
    let live = true;
    if (!id) {
      setUrl(undefined);
      return;
    }
    const s = assetUrlSync(id);
    if (s) setUrl(s);
    else void assetUrl(id).then((u) => live && setUrl(u ?? undefined));
    return () => {
      live = false;
    };
  }, [id]);
  return url;
}

export function coverTone(cover: CoverSpec) {
  return cover.kind === 'preset' ? getPreset(cover.presetId)?.tone ?? '#1E3A8A' : '#1E3A8A';
}

/** Notebook cover: art + spine + title + K emblem. */
export const Cover = memo(function Cover({ cover, title, ribbon, className = '', imgUrlOverride }: { cover: CoverSpec; title: string; ribbon?: boolean; className?: string; imgUrlOverride?: string }) {
  const assetId = cover.kind === 'image' ? cover.assetId : null;
  const fetched = useAssetUrl(imgUrlOverride ? null : assetId);
  const img = imgUrlOverride ?? fetched;
  const tt = cover.title;
  const text = (tt.text?.trim() || title).trim();
  const len = [...text].length;
  const lenCls = len > 26 ? 'xlong' : len > 12 ? 'long' : '';
  const art = cover.kind === 'preset' ? coverUrl(cover.presetId) : img;
  const crop = cover.kind === 'image' ? cover.crop : null;
  return (
    <div className={`cover ${className}`} style={{ background: coverTone(cover) }}>
      {art && (
        <img
          className="cover-art"
          src={art}
          alt=""
          draggable={false}
          loading="lazy"
          decoding="async"
          style={crop ? { objectPosition: `${crop.x * 100}% ${crop.y * 100}%`, transform: `scale(${crop.scale})`, transformOrigin: `${crop.x * 100}% ${crop.y * 100}%` } : undefined}
        />
      )}
      <div className="cover-spine" />
      <div className="cover-sheen" />
      {tt.show && text && (
        <div className={`cover-title pos-${tt.position} f-${tt.font} ${lenCls}`} style={{ color: tt.color }}>
          <span className="tt" lang="vi">{text}</span>
          {tt.subtitle && <span className="st">{tt.subtitle}</span>}
        </div>
      )}
      <div className="cover-k">
        <LogoMark mono={tt.color && tt.color.toLowerCase() !== '#000000' ? tt.color : '#ffffff'} size={20} />
      </div>
      {ribbon && <div className="ribbon" style={{ background: coverTone(cover) }} />}
    </div>
  );
});
