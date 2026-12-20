import { useEffect, useMemo, useRef, useState } from 'react';
import { COVER_CATEGORIES, coverPresets, coverUrl, getPreset, type CoverCategory } from '../lib/covers';
import * as DB from '../lib/db';
import { PAPER_CATEGORIES, PAPER_COLORS, PAPER_LAYOUTS, PAPER_SIZES, pageSize, paperUrl, parseTemplate, type PaperCategory } from '../lib/papers';
import { choiceDialog, createNotebook, getNotebook, openNotebook, setNotebookLocal, t as tr, toast, tracked, updateNotebook, updateSettings, useApp, useT } from '../lib/store';
import { uid } from '../lib/text';
import type { CoverSpec, CoverTitle, ImageCrop, Orientation, PaperSize, PaperSpec, TitleFont, TitlePos } from '../lib/types';
import { Cover } from './Cover';
import { IcCheck, IcPlus, IcStar, IcStarFill } from './Icons';
import { Wordmark } from './Logo';
import { pickFile } from '../lib/importers';

const TITLE_COLORS = ['#0B2A7A', '#2B2B2E', '#9A968E', '#EFE6D2', '#F2B5A7', '#7FA58C', '#A88BD0', '#FFFFFF'];
type Tab = 'cover' | 'paper' | 'size';

// "All" shows one of each design first (most striking first), then the other colourways.
const FEATURED = ['mist', 'bauhaus', 'lily', 'chrome', 'constellation', 'petal', 'marble', 'watercolor', 'wave', 'fern', 'glass', 'silk', 'arch', 'aurora', 'moonjar', 'terrazzo', 'frame', 'galaxy', 'dancheong', 'eucalyptus'];
function featuredOrder<T extends { id: string }>(list: T[]): T[] {
  const rank = (id: string) => {
    const [design, n] = id.split('-');
    const f = FEATURED.indexOf(design);
    return (Number(n) - 1) * 1000 + (f < 0 ? 100 + list.findIndex((p) => p.id.startsWith(design + '-')) : f);
  };
  return [...list].sort((a, b) => rank(a.id) - rank(b.id));
}

export function CoverStudio() {
  const req = useApp((s) => s.studio);
  if (!req) return null;
  return <StudioInner key={req.mode === 'edit' ? req.notebookId : 'new'} />;
}

function StudioInner() {
  const t = useT();
  const req = useApp((s) => s.studio)!;
  const settings = useApp((s) => s.settings);
  const editing = req.mode === 'edit' ? getNotebook(req.notebookId) : undefined;

  const initialCover: CoverSpec = editing?.cover ?? { kind: 'preset', presetId: 'mist-1', title: { show: true, font: 'script', color: '#FFFFFF', position: 'top' } };
  const [name, setName] = useState(editing?.title ?? (settings.lang === 'vi' ? 'Sổ dự án' : settings.lang === 'ko' ? '프로젝트 노트' : 'Project notebook'));
  const [cover, setCover] = useState<CoverSpec>(initialCover);
  const [paper, setPaper] = useState<PaperSpec>(editing?.paper ?? settings.defaultPaper);
  const [tab, setTab] = useState<Tab>('cover');
  const [coverCat, setCoverCat] = useState<CoverCategory | 'all' | 'fav'>('all');
  const [paperCat, setPaperCat] = useState<PaperCategory | 'all' | 'fav'>('all');
  const [upload, setUpload] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{ x: number; y: number; crop: ImageCrop } | null>(null);

  useEffect(() => {
    if (!editing) setTimeout(() => nameRef.current?.select(), 50);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => void (upload && URL.revokeObjectURL(upload.url)), [upload]);

  const close = () => useApp.setState({ studio: null });
  const title = cover.title;
  const setTitle = (p: Partial<CoverTitle>) => setCover((c) => ({ ...c, title: { ...c.title, ...p } }) as CoverSpec);

  const presets = useMemo(() => coverPresets(), []);
  const favCovers = settings.favoriteCovers;
  const shownCovers = (coverCat === 'all' ? featuredOrder(presets) : presets).filter((p) => (coverCat === 'all' ? true : coverCat === 'fav' ? favCovers.includes(p.id) : p.category === coverCat));
  const { layout: curLayout, color: curColor } = parseTemplate(paper.templateId);
  const shownPapers = PAPER_LAYOUTS.filter((l) => (paperCat === 'all' ? true : paperCat === 'fav' ? settings.favoritePapers.includes(l.id) : l.cat === paperCat));

  const choosePreset = (id: string) => {
    const p = getPreset(id)!;
    setCover((c) => ({ kind: 'preset', presetId: id, title: { ...c.title, color: c.kind === 'preset' && c.title.color === getPreset(c.presetId)?.ink ? p.ink : c.title.color } }));
  };

  const doUpload = async () => {
    const f = await pickFile('image/*');
    if (!f) return;
    if (!f.type.startsWith('image/')) return toast(tr('insertImageFailed'), 'error');
    const url = URL.createObjectURL(f);
    setUpload({ blob: f, url });
    setCover((c) => ({ kind: 'image', assetId: 'pending', crop: { x: 0.5, y: 0.5, scale: 1 }, title: { ...c.title, color: '#FFFFFF' } }));
  };

  const crop = cover.kind === 'image' ? cover.crop : null;
  const setCrop = (p: Partial<ImageCrop>) => setCover((c) => (c.kind === 'image' ? { ...c, crop: { ...c.crop, ...p } } : c));

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      let finalCover = cover;
      if (cover.kind === 'image' && upload && cover.assetId === 'pending') {
        const assetId = uid();
        await tracked(DB.putAsset({ id: assetId, mime: upload.blob.type, blob: upload.blob, createdAt: Date.now() }));
        finalCover = { ...cover, assetId };
      }
      const nm = name.trim() || tr('untitled');
      if (editing) {
        const paperChanged = paper.templateId !== editing.paper.templateId;
        await updateNotebook(editing.id, { title: nm, cover: finalCover, paper });
        if (paperChanged) {
          const pages = (await DB.getPages(editing.id)).filter((p) => !p.background && !p.trashedAt);
          if (pages.length) {
            const choice = await choiceDialog(tr('applyPaperAll'), tr('applyPaperAllDesc', { n: pages.length }), [
              { id: 'new', label: tr('onlyNewPages') },
              { id: 'all', label: tr('allPages'), primary: true },
            ]);
            if (choice === 'all') {
              const nb = getNotebook(editing.id)!;
              await tracked(DB.writePagesAndNotebook(nb, pages.map((p) => ({ ...p, templateId: paper.templateId, rev: p.rev + 1, updatedAt: Date.now() }))));
              setNotebookLocal({ ...nb });
              window.dispatchEvent(new CustomEvent('kim:pages-changed', { detail: { notebookId: editing.id } }));
            }
          }
        }
        close();
      } else {
        updateSettings({ defaultPaper: paper });
        const nb = await createNotebook({ title: nm, folderId: req.mode === 'create' ? req.folderId : null, cover: finalCover, paper });
        close();
        openNotebook(nb.id);
      }
    } catch (e) {
      toast(`${tr('saveError')}: ${(e as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  const [pw, ph] = pageSize(paper.size, paper.orientation);
  const fonts: [TitleFont, string, React.CSSProperties][] = [
    ['sans', t('fontSans'), { fontFamily: 'var(--font-ui)', fontWeight: 700 }],
    ['serif', t('fontSerif'), { fontFamily: 'var(--font-serif)' }],
    ['script', 'Italic', { fontFamily: 'var(--font-serif)', fontStyle: 'italic' }],
  ];
  const coverForPreview: CoverSpec = cover;

  return (
    <div className="studio" role="dialog" aria-modal="true" aria-labelledby="studio-title">
      <header className="studio-top">
        <span className="studio-brand"><Wordmark size={30} /></span>
        <h1 id="studio-title">{editing ? t('editNotebookTitle') : t('newNotebook')}</h1>
        <div className="studio-actions">
          <button className="btn btn-ghost" onClick={close}>{t('cancel')}</button>
          <button className="btn btn-primary" onClick={() => void submit()} disabled={busy} data-testid="studio-submit">
            {editing ? t('save') : t('createNotebook')}
          </button>
        </div>
      </header>
      <div className="studio-body">
        <section className="studio-preview" aria-label="Preview">
          <div className="preview-stage">
            <div
              className={`preview-paper ${paper.orientation}`}
              style={{ aspectRatio: `${pw} / ${ph}`, backgroundImage: `url("${paperUrl(paper.templateId, pw, ph, settings.lang)}")` }}
              aria-hidden="true"
            />
            <div
              className="preview-book"
              onPointerDown={(e) => {
                if (!crop) return;
                (e.target as HTMLElement).setPointerCapture(e.pointerId);
                dragRef.current = { x: e.clientX, y: e.clientY, crop };
              }}
              onPointerMove={(e) => {
                const d = dragRef.current;
                if (!d) return;
                const r = e.currentTarget.getBoundingClientRect();
                setCrop({ x: Math.min(1, Math.max(0, d.crop.x - (e.clientX - d.x) / r.width / d.crop.scale)), y: Math.min(1, Math.max(0, d.crop.y - (e.clientY - d.y) / r.height / d.crop.scale)) });
              }}
              onPointerUp={() => (dragRef.current = null)}
              style={crop ? { cursor: 'grab', touchAction: 'none' } : undefined}
            >
              <Cover cover={coverForPreview} title={name || t('untitled')} ribbon imgUrlOverride={cover.kind === 'image' && cover.assetId === 'pending' ? upload?.url : undefined} />
            </div>
          </div>
          <div className="preview-meta">
            {paper.size === 'Screen' ? t('screenRatio') : paper.size} · {paper.orientation === 'portrait' ? t('portrait') : t('landscape')} · {curLayout.name[settings.lang]}
          </div>
          <label className="field-label" htmlFor="nb-name">{t('notebookName')}</label>
          <input
            id="nb-name"
            ref={nameRef}
            className="input name-input"
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => !e.nativeEvent.isComposing && e.key === 'Enter' && void submit()}
          />
        </section>

        <section className="studio-options">
          <div className="tabs" role="tablist" aria-label={t('cover')}>
            {(['cover', 'paper', 'size'] as Tab[]).map((k) => (
              <button key={k} role="tab" aria-selected={tab === k} className="tab" onClick={() => setTab(k)} id={`tab-${k}`} aria-controls={`panel-${k}`}>
                {k === 'cover' ? t('cover') : k === 'paper' ? t('paperTemplate') : t('paperSize')}
              </button>
            ))}
          </div>

          {tab === 'cover' && (
            <div role="tabpanel" id="panel-cover" aria-labelledby="tab-cover" className="panel">
              <div className="chips" role="group">
                {(['all', ...COVER_CATEGORIES, 'fav'] as const).map((c) => (
                  <button key={c} className="chip" aria-pressed={coverCat === c} onClick={() => setCoverCat(c)}>
                    {c === 'all' ? t('all') : c === 'fav' ? t('favoriteOnly') : t(c)}
                  </button>
                ))}
              </div>
              <div className="cover-grid">
                {coverCat === 'all' && (
                  <button className={`upload-tile ${cover.kind === 'image' ? 'sel' : ''}`} onClick={() => void doUpload()}>
                    {cover.kind === 'image' && upload ? <img src={upload.url} alt="" /> : cover.kind === 'image' ? <Cover cover={cover} title="" /> : null}
                    <span className="up-label"><IcPlus size={30} /> {t('uploadImage')}</span>
                  </button>
                )}
                {shownCovers.map((p) => {
                  const sel = cover.kind === 'preset' && cover.presetId === p.id;
                  const fav = favCovers.includes(p.id);
                  return (
                    <div key={p.id} className={`cover-tile ${sel ? 'sel' : ''}`}>
                      <button className="tile-btn" aria-pressed={sel} aria-label={`${p.name} ${p.id.split('-')[1]}`} onClick={() => choosePreset(p.id)}>
                        <img src={coverUrl(p.id)} alt="" loading="lazy" decoding="async" />
                        {sel && <span className="tick"><IcCheck size={16} /></span>}
                      </button>
                      <button
                        className={`fav-btn ${fav ? 'on' : ''}`}
                        aria-label={t('addToFavorites')}
                        aria-pressed={fav}
                        onClick={() => updateSettings({ favoriteCovers: fav ? favCovers.filter((x) => x !== p.id) : [...favCovers, p.id] })}
                      >
                        {fav ? <IcStarFill size={15} /> : <IcStar size={15} />}
                      </button>
                    </div>
                  );
                })}
              </div>
              {crop && (
                <div className="crop-row">
                  <span className="field-label" style={{ margin: 0 }}>{t('crop')}</span>
                  <label>
                    {t('zoom')}
                    <input type="range" min={1} max={3} step={0.01} value={crop.scale} onChange={(e) => setCrop({ scale: +e.target.value })} />
                  </label>
                  <label>
                    X
                    <input type="range" min={0} max={1} step={0.01} value={crop.x} onChange={(e) => setCrop({ x: +e.target.value })} />
                  </label>
                  <label>
                    Y
                    <input type="range" min={0} max={1} step={0.01} value={crop.y} onChange={(e) => setCrop({ y: +e.target.value })} />
                  </label>
                </div>
              )}
              <div className="title-dock">
              <div className="title-row">
                <div className="opt">
                  <span className="field-label">{t('titleFont')}</span>
                  <div className="font-btns">
                    {fonts.map(([f, label, style]) => (
                      <button key={f} className="font-btn" aria-pressed={title.font === f} aria-label={label} title={label} onClick={() => setTitle({ font: f })} style={style}>
                        Aa
                      </button>
                    ))}
                  </div>
                </div>
                <div className="opt">
                  <span className="field-label">{t('titleColor')}</span>
                  <div className="swatches">
                    {TITLE_COLORS.map((c) => (
                      <button key={c} className="swatch" aria-pressed={title.color.toLowerCase() === c.toLowerCase()} aria-label={c} style={{ background: c }} onClick={() => setTitle({ color: c })} />
                    ))}
                    <label className="swatch custom" aria-label={t('color')}>
                      <input type="color" value={title.color} onChange={(e) => setTitle({ color: e.target.value })} />
                    </label>
                  </div>
                </div>
              </div>
              <div className="title-row">
                <div className="opt">
                  <span className="field-label">{t('titlePosition')}</span>
                  <div className="seg">
                    {(['top', 'center', 'bottom'] as TitlePos[]).map((p) => (
                      <button key={p} aria-pressed={title.position === p} onClick={() => setTitle({ position: p })}>
                        {t(p)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="opt grow">
                  <span className="field-label">{t('coverText')}</span>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <input className="input" value={title.text ?? ''} placeholder={t('coverTextHint')} onChange={(e) => setTitle({ text: e.target.value })} disabled={!title.show} />
                    <label className="check-row" style={{ margin: 0, whiteSpace: 'nowrap' }}>
                      <input type="checkbox" checked={title.show} onChange={(e) => setTitle({ show: e.target.checked })} /> {t('showTitle')}
                    </label>
                  </div>
                </div>
              </div>
              </div>
            </div>
          )}

          {tab === 'paper' && (
            <div role="tabpanel" id="panel-paper" aria-labelledby="tab-paper" className="panel">
              <div className="chips" role="group">
                {(['all', ...PAPER_CATEGORIES, 'fav'] as const).map((c) => (
                  <button key={c} className="chip" aria-pressed={paperCat === c} onClick={() => setPaperCat(c)}>
                    {c === 'all' ? t('all') : c === 'fav' ? t('favoriteOnly') : t(c)}
                  </button>
                ))}
              </div>
              <div className="paper-colors">
                {PAPER_COLORS.map((c) => (
                  <button
                    key={c.id}
                    className="swatch big"
                    aria-pressed={curColor.id === c.id}
                    title={c.name[settings.lang]}
                    aria-label={c.name[settings.lang]}
                    style={{ background: c.bg }}
                    onClick={() => setPaper((p) => ({ ...p, templateId: `${parseTemplate(p.templateId).layout.id}${c.id === 'white' ? '' : ':' + c.id}` }))}
                  />
                ))}
              </div>
              <div className="paper-grid">
                {shownPapers.map((l) => {
                  const id = `${l.id}${curColor.id === 'white' ? '' : ':' + curColor.id}`;
                  const sel = curLayout.id === l.id;
                  const fav = settings.favoritePapers.includes(l.id);
                  return (
                    <div key={l.id} className={`paper-tile ${sel ? 'sel' : ''}`}>
                      <button className="tile-btn" aria-pressed={sel} onClick={() => setPaper((p) => ({ ...p, templateId: id }))}>
                        <span className="paper-thumb" style={{ aspectRatio: `${pw}/${ph}` }}>
                          <img src={paperUrl(id, pw, ph, settings.lang)} alt="" loading="lazy" />
                        </span>
                        <span className="paper-name">{l.name[settings.lang]}</span>
                        {sel && <span className="tick"><IcCheck size={14} /></span>}
                      </button>
                      <button
                        className={`fav-btn ${fav ? 'on' : ''}`}
                        aria-label={t('addToFavorites')}
                        aria-pressed={fav}
                        onClick={() => updateSettings({ favoritePapers: fav ? settings.favoritePapers.filter((x) => x !== l.id) : [...settings.favoritePapers, l.id] })}
                      >
                        {fav ? <IcStarFill size={14} /> : <IcStar size={14} />}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'size' && (
            <div role="tabpanel" id="panel-size" aria-labelledby="tab-size" className="panel">
              <span className="field-label">{t('orientation')}</span>
              <div className="seg" style={{ marginBottom: 22 }}>
                {(['portrait', 'landscape'] as Orientation[]).map((o) => (
                  <button key={o} aria-pressed={paper.orientation === o} onClick={() => setPaper((p) => ({ ...p, orientation: o }))}>
                    <span className={`ori-ic ${o}`} aria-hidden="true" /> {t(o)}
                  </button>
                ))}
              </div>
              <div className="size-grid">
                {(Object.keys(PAPER_SIZES) as PaperSize[]).map((s) => {
                  const [w, h] = pageSize(s, paper.orientation);
                  const mm = s === 'Letter' ? '216 × 279 mm' : s === 'A4' ? '210 × 297 mm' : s === 'A5' ? '148 × 210 mm' : '2 : 3';
                  return (
                    <button key={s} className={`size-card ${paper.size === s ? 'sel' : ''}`} aria-pressed={paper.size === s} onClick={() => setPaper((p) => ({ ...p, size: s }))}>
                      <span className="size-shape" style={{ aspectRatio: `${w}/${h}` }} />
                      <strong>{s === 'Screen' ? t('screenRatio') : s}</strong>
                      <small>{mm}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
