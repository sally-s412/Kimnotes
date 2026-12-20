// Read-only view of a notebook opened from a share link (#/view/<token>). Needs no account
// and writes nothing to the visitor's own library: pages and files stay in memory.
import { useEffect, useRef, useState } from 'react';
import { provideMemoryAsset } from '../lib/db';
import { docToHtmlDocument } from '../lib/doc';
import { useApp, useT } from '../lib/store';
import { fetchAsset, viewLink } from '../lib/sync';
import { assetIdsOf } from '../lib/syncCore';
import type { Lang, Page } from '../lib/types';
import { renderPageToCanvas } from '../editor/render';
import { LogoMark } from './Logo';
import { IcEye } from './Icons';

type Data = Awaited<ReturnType<typeof viewLink>>;

export function ViewerApp({ token }: { token: string }) {
  const t = useT();
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [docUrls, setDocUrls] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    const nav = navigator.language?.slice(0, 2);
    const lang: Lang = nav === 'en' || nav === 'ko' ? nav : 'vi';
    useApp.setState((s) => ({ settings: { ...s.settings, lang } }));
    document.documentElement.lang = lang;
  }, []);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const d = await viewLink(token);
        // fetch the files the pages use before drawing them
        const ids = new Set<string>();
        for (const p of d.pages) for (const id of assetIdsOf('page', p)) ids.add(id);
        const urls = new Map<string, string>();
        for (const id of ids) {
          const blob = await fetchAsset(id, token).catch(() => null);
          if (!blob) continue;
          provideMemoryAsset({ id, mime: blob.type, blob, createdAt: 0 });
          if (d.notebook.kind === 'doc') urls.set(id, await blobToDataUrl(blob));
        }
        if (!live) return;
        document.title = `${d.notebook.title} · KimNotes`;
        setDocUrls(urls);
        setData(d);
        setState('ready');
      } catch (e) {
        if (live) setState((e as { status?: number })?.status === 404 ? 'missing' : 'error');
      }
    })();
    return () => {
      live = false;
    };
  }, [token]);

  return (
    <div className="viewer" data-testid="viewer">
      <header className="viewer-top">
        <a className="viewer-brand" href="./" aria-label={t('viewOpenApp')}>
          <LogoMark size={30} />
        </a>
        <div className="viewer-title">
          <h1>{data?.notebook.title ?? 'KimNotes'}</h1>
          <span className="muted"><IcEye size={15} /> {t('viewReadOnly')}</span>
        </div>
        <a className="btn btn-sm" href="./">{t('viewOpenApp')}</a>
      </header>
      <main className="viewer-body">
        {state === 'loading' && <p className="muted viewer-msg" role="status">{t('viewLoading')}</p>}
        {state === 'missing' && <p className="viewer-msg" role="alert">{t('viewNotFound')}</p>}
        {state === 'error' && <p className="viewer-msg" role="alert">{t('err_network')}</p>}
        {state === 'ready' && data && (data.notebook.kind === 'doc' ? <DocView data={data} urls={docUrls} /> : data.pages.map((p, i) => <ViewPage key={p.id} page={p} n={i + 1} />))}
      </main>
    </div>
  );
}

function DocView({ data, urls }: { data: Data; urls: Map<string, string> }) {
  const lang = useApp((s) => s.settings.lang);
  const ref = useRef<HTMLIFrameElement>(null);
  const html = docToHtmlDocument(data.notebook.title, data.pages[0]?.doc ?? [], (id) => urls.get(id) ?? '', lang);
  // sandboxed frame without scripts: the document's own markup can't run anything
  return (
    <iframe
      ref={ref}
      className="viewer-doc"
      title={data.notebook.title}
      sandbox="allow-same-origin"
      srcDoc={html}
      onLoad={() => {
        const f = ref.current;
        if (f?.contentDocument) f.style.height = `${f.contentDocument.documentElement.scrollHeight + 24}px`;
      }}
    />
  );
}

function ViewPage({ page, n }: { page: Page; n: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const lang = useApp((s) => s.settings.lang);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    let live = true;
    const io = new IntersectionObserver(
      (ents) => {
        if (!ents.some((e) => e.isIntersecting)) return;
        io.disconnect();
        const width = Math.min(box.clientWidth || 900, 1100);
        const scale = (width / page.w) * Math.min(2, window.devicePixelRatio || 1);
        void renderPageToCanvas(page, scale, { lang, background: true }).then((c) => {
          if (!live) return;
          c.className = 'viewer-canvas';
          c.setAttribute('role', 'img');
          c.setAttribute('aria-label', `${n}`);
          box.replaceChildren(c);
        });
      },
      { rootMargin: '600px' },
    );
    io.observe(box);
    return () => {
      live = false;
      io.disconnect();
    };
  }, [page, lang, n]);
  return <div ref={ref} className="viewer-page" style={{ aspectRatio: `${page.w} / ${page.h}` }} data-testid="viewer-page" />;
}

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}
