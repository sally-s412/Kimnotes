import { useEffect, useRef, useState } from 'react';
import { textToBlocks } from '../lib/doc';
import { callKim, consentToSend, KimClientError, type KimLang, type KimRequest, type KimResult } from '../lib/kim';
import { toast, useApp, useT } from '../lib/store';
import { pageSearchText, uid } from '../lib/text';
import type { Page, PageObject, TextObj } from '../lib/types';
import { IcCopy, IcPlus } from '../components/Icons';
import { PanelShell } from './Panels';
import { canvasToBlob, LINE_HEIGHT, renderPageToCanvas, TEXT_PAD } from './render';
import type { DocSession } from './session';
import { useSessionVersion } from './session';
import { setEditor } from './state';
import { objBox, unionBox } from './geometry';

type Task = 'summary' | 'translate' | 'todos' | 'flashcards' | 'qa';

/** Plain text of a result, for copying and inserting. */
function resultText(r: KimResult, pageLabel: (n: number) => string): string {
  switch (r.kind) {
    case 'text':
    case 'ocr':
      return r.text;
    case 'todos':
      return r.items.map((i) => `☐ ${i.text}${i.page ? ` (${pageLabel(i.page)})` : ''}`).join('\n');
    case 'answer':
      return r.answer + (r.pages.length ? `\n(${r.pages.map(pageLabel).join(', ')})` : '');
    case 'cards':
      return r.cards.map((c) => `${c.front}\n→ ${c.back}`).join('\n\n');
  }
}

/** Add text to the page: a text box on a notebook page, blocks at the end of a document. */
export function insertTextOnPage(session: DocSession, pageId: string, text: string, at?: { x: number; y: number }) {
  const p = session.pages.get(pageId);
  if (!p || !text.trim()) return;
  if (session.notebook.kind === 'doc') {
    const before = p.doc ?? [];
    session.setDoc(pageId, [...before, ...textToBlocks(text)], before);
    return;
  }
  session.setObjects(pageId, [...p.objects, makeTextObj(p, text, at)]);
}

function makeTextObj(p: Page, text: string, at?: { x: number; y: number }): TextObj {
  const size = 18;
  const lines = text.split('\n');
  const w = Math.min(520, p.w - 48);
  const box = unionBox(p.objects.map(objBox));
  const x = at?.x ?? 32;
  const y = Math.min(p.h - 60, at?.y ?? (box ? box.y + box.h + 24 : 48));
  return {
    id: uid(),
    type: 'text',
    x,
    y,
    w,
    h: lines.length * size * LINE_HEIGHT + TEXT_PAD * 2,
    rotation: 0,
    font: 'sans',
    size,
    color: '#1F2937',
    blocks: lines.map((l) => ({ type: 'p', runs: l ? [{ text: l }] : [] })),
  };
}

export function KimPanel({ session, pageId, onOpenPage }: { session: DocSession; pageId: string | null; onOpenPage: (id: string) => void }) {
  const t = useT();
  const lang = useApp((s) => s.settings.lang);
  useSessionVersion(session);
  const isDoc = session.notebook.kind === 'doc';
  const [scope, setScope] = useState<'page' | 'all'>(isDoc ? 'all' : 'page');
  const [target, setTarget] = useState<KimLang>(lang === 'en' ? 'vi' : 'en');
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState<Task | null>(null);
  const [result, setResult] = useState<KimResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  const ctl = useRef<AbortController | null>(null);
  useEffect(() => () => ctl.current?.abort(), []);

  const order = session.order();
  const pageLabel = (n: number) => `${t('page')} ${n}`;
  const idOf = (n: number) => order[n - 1];

  const collect = (): KimRequest['pages'] => {
    const pages: Page[] = scope === 'page' && pageId ? [session.pages.get(pageId)!].filter(Boolean) : session.orderedPages();
    return pages.map((p) => ({ n: order.indexOf(p.id) + 1, text: pageSearchText(p) }));
  };

  const run = async (task: Task) => {
    const pages = collect() ?? [];
    if (!pages.some((p) => p.text.trim())) {
      setError(t('kimNoText'));
      setResult(null);
      return;
    }
    const what = scope === 'page' ? t('kimWhatPage', { title: session.notebook.title }) : t('kimWhatAll', { n: pages.length, title: session.notebook.title });
    if (!(await consentToSend(`${session.notebookId}:${scope}`, what))) return;
    ctl.current?.abort();
    ctl.current = new AbortController();
    setBusy(task);
    setError(null);
    setResult(null);
    setFlipped(new Set());
    try {
      const r = await callKim({ task, lang, target, question: task === 'qa' ? question : undefined, title: session.notebook.title, pages }, ctl.current.signal);
      setResult(r);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(e instanceof KimClientError ? e.message : t('kimError'));
    } finally {
      setBusy(null);
    }
  };

  const PageRef = ({ n }: { n: number | null }) =>
    n && idOf(n) ? (
      <button className="chip sm" onClick={() => onOpenPage(idOf(n))}>
        {pageLabel(n)}
      </button>
    ) : null;

  const langs: [KimLang, string][] = [
    ['vi', 'Tiếng Việt'],
    ['en', 'English'],
    ['ko', '한국어'],
  ];

  return (
    <PanelShell title="Kim AI" onClose={() => setEditor({ panel: null })}>
      <div className="kim" data-testid="kim-panel">
        {!isDoc && (
          <div className="seg" role="radiogroup" aria-label={t('kimScope')}>
            <button role="radio" aria-checked={scope === 'page'} aria-pressed={scope === 'page'} onClick={() => setScope('page')}>
              {t('kimThisPage')}
            </button>
            <button role="radio" aria-checked={scope === 'all'} aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
              {t('kimWholeNotebook')}
            </button>
          </div>
        )}
        <div className="kim-actions">
          <button className="btn btn-sm" disabled={!!busy} onClick={() => void run('summary')}>{t('kimSummary')}</button>
          <button className="btn btn-sm" disabled={!!busy} onClick={() => void run('todos')}>{t('kimTodos')}</button>
          <button className="btn btn-sm" disabled={!!busy} onClick={() => void run('flashcards')}>{t('kimCards')}</button>
          <span className="kim-translate">
            <button className="btn btn-sm" disabled={!!busy} onClick={() => void run('translate')}>{t('kimTranslate')}</button>
            <select className="input sm" value={target} onChange={(e) => setTarget(e.target.value as KimLang)} aria-label={t('kimTarget')}>
              {langs.map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </span>
        </div>
        <form
          className="kim-ask"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim()) void run('qa');
          }}
        >
          <input className="input" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={t('kimAskPh')} aria-label={t('kimAsk')} maxLength={2000} />
          <button className="btn btn-primary btn-sm" type="submit" disabled={!!busy || !question.trim()}>{t('kimAsk')}</button>
        </form>
        <p className="muted kim-note">{t('kimNote')}</p>

        {busy && (
          <div className="kim-busy" role="status">
            <span className="spinner" aria-hidden="true" /> {t('kimWorking')}
            <button className="btn btn-ghost btn-sm" onClick={() => ctl.current?.abort()}>{t('cancel')}</button>
          </div>
        )}
        {error && <p className="kim-error" role="alert">{error}</p>}

        {result && (
          <section className="kim-result" aria-live="polite" data-testid="kim-result">
            {(result.kind === 'text' || result.kind === 'ocr') && <div className="kim-text">{result.text}</div>}
            {result.kind === 'answer' && (
              <>
                <div className="kim-text">{result.answer}</div>
                {result.pages.length > 0 && (
                  <div className="kim-refs">
                    {result.pages.map((n) => <PageRef key={n} n={n} />)}
                  </div>
                )}
              </>
            )}
            {result.kind === 'todos' &&
              (result.items.length ? (
                <ul className="kim-todos">
                  {result.items.map((i, k) => (
                    <li key={k}>
                      <span>☐ {i.text}</span> <PageRef n={i.page} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">{t('kimNoTodos')}</p>
              ))}
            {result.kind === 'cards' && (
              <ul className="kim-cards">
                {result.cards.map((c, k) => (
                  <li key={k}>
                    <button
                      className={`kim-card ${flipped.has(k) ? 'flipped' : ''}`}
                      aria-pressed={flipped.has(k)}
                      onClick={() => setFlipped((s) => (s.has(k) ? new Set([...s].filter((x) => x !== k)) : new Set([...s, k])))}
                    >
                      <span className="kim-card-label">{flipped.has(k) ? t('kimBack') : t('kimFront')}</span>
                      {flipped.has(k) ? c.back : c.front}
                    </button>
                    <PageRef n={c.page} />
                  </li>
                ))}
              </ul>
            )}
            <div className="kim-result-actions">
              <button
                className="btn btn-sm"
                onClick={() => void navigator.clipboard?.writeText(resultText(result, pageLabel)).then(() => toast(t('copied'), 'success'))}
              >
                <IcCopy size={16} /> {t('copy')}
              </button>
              {pageId && (
                <button className="btn btn-sm" onClick={() => (insertTextOnPage(session, pageId, resultText(result, pageLabel)), toast(t('kimInserted'), 'success'))}>
                  <IcPlus size={16} /> {t('kimInsert')}
                </button>
              )}
            </div>
          </section>
        )}
      </div>
    </PanelShell>
  );
}

/* ───────── handwriting → text ───────── */

/** Render only the selected objects to a PNG for recognition. */
async function selectionImage(page: Page, objs: PageObject[]) {
  const box = unionBox(objs.map(objBox));
  if (!box) return null;
  const pad = 16;
  const region = { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 };
  const scale = Math.max(1, Math.min(3, 1600 / Math.max(region.w, region.h)));
  const c = await renderPageToCanvas({ ...page, objects: objs, templateId: 'blank', background: null }, scale, { lang: 'vi', region });
  const blob = await canvasToBlob(c, 'image/png');
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { data: btoa(bin), box };
}

export function OcrButton({ session, pageId, ids }: { session: DocSession; pageId: string; ids: string[] }) {
  const t = useT();
  const [state, setState] = useState<null | { busy: true } | { text: string; box: { x: number; y: number; w: number; h: number } }>(null);
  const page = session.pages.get(pageId);
  const objs = page?.objects.filter((o) => ids.includes(o.id) && o.type === 'stroke') ?? [];
  if (!page || !objs.length) return null;

  const start = async () => {
    if (!(await consentToSend('ocr', t('kimWhatOcr')))) return;
    setState({ busy: true });
    try {
      const img = await selectionImage(page, objs);
      if (!img) return setState(null);
      const r = await callKim({ task: 'ocr', lang: useApp.getState().settings.lang, image: { mediaType: 'image/png', data: img.data } });
      const text = r.kind === 'ocr' ? r.text : '';
      if (!text.trim()) {
        toast(t('kimOcrNothing'), 'info');
        return setState(null);
      }
      setState({ text, box: img.box });
    } catch (e) {
      toast(e instanceof KimClientError ? e.message : t('kimError'), 'error');
      setState(null);
    }
  };

  return (
    <>
      <button className="icon-btn sm" title={t('kimOcr')} aria-label={t('kimOcr')} disabled={!!state} onClick={() => void start()}>
        {state && 'busy' in state ? <span className="spinner sm" aria-hidden="true" /> : <span className="txt-ic">Aa</span>}
      </button>
      {state && 'text' in state && (
        <OcrDialog
          text={state.text}
          onCancel={() => setState(null)}
          onInsert={(text, replace) => {
            const p = session.pages.get(pageId)!;
            const kept = replace ? p.objects.filter((o) => !objs.some((x) => x.id === o.id)) : p.objects;
            const at = replace ? { x: state.box.x, y: state.box.y } : { x: state.box.x, y: state.box.y + state.box.h + 12 };
            // one undo step for remove + insert
            session.setObjects(pageId, [...kept, makeTextObj(p, text, at)]);
            if (replace) setEditor({ selection: null });
            setState(null);
            toast(t('kimInserted'), 'success');
          }}
        />
      )}
    </>
  );
}

function OcrDialog({ text, onCancel, onInsert }: { text: string; onCancel: () => void; onInsert: (text: string, replace: boolean) => void }) {
  const t = useT();
  const [val, setVal] = useState(text);
  const [replace, setReplace] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && onCancel()} onKeyDown={(e) => e.key === 'Escape' && onCancel()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="ocr-title">
        <h2 id="ocr-title">{t('kimOcrTitle')}</h2>
        <p>{t('kimOcrDesc')}</p>
        <textarea ref={ref} className="input" rows={6} value={val} onChange={(e) => setVal(e.target.value)} aria-label={t('kimOcrTitle')} style={{ width: '100%', resize: 'vertical' }} />
        <label className="check-row">
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          {t('kimOcrReplace')}
        </label>
        <div className="actions">
          <button className="btn btn-ghost" onClick={onCancel}>{t('cancel')}</button>
          <button className="btn" onClick={() => void navigator.clipboard?.writeText(val).then(() => toast(t('copied'), 'success'))}>{t('copy')}</button>
          <button className="btn btn-primary" disabled={!val.trim()} onClick={() => onInsert(val, replace)}>{t('kimInsert')}</button>
        </div>
      </div>
    </div>
  );
}
