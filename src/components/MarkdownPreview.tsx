// Read-only rendering of a Markdown source (CommonMark + GFM). Safety rules:
// - embedded HTML is never run: it is shown as code, so nothing of the source disappears;
// - images are not fetched by themselves: https images load on request, the rest show a
//   placeholder with their alt text;
// - links work only for http(s), mailto, tel and in-document anchors.
// Every top-level block carries data-line (its first source line) for scroll sync.
import { memo, useMemo, useState, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import GithubSlugger from 'github-slugger';
import { imageKind, safeLink } from '../lib/markdown';
import { useT } from '../lib/store';
import { IcCheck, IcCopy, IcImage } from './Icons';

/* ───────── tree plugins (no extra dependencies) ───────── */
interface MdNode {
  type: string;
  value?: string;
  lang?: string | null;
  children?: MdNode[];
}
interface HNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HNode[];
  position?: { start: { line: number } };
}

const BLOCK_PARENTS = new Set(['root', 'blockquote', 'listItem', 'footnoteDefinition']);
/** Raw HTML becomes visible code instead of being dropped or run. */
function remarkHtmlAsText() {
  return (tree: MdNode) => {
    const walk = (node: MdNode) => {
      if (!node.children) return;
      for (const c of node.children) {
        if (c.type === 'html') {
          if (BLOCK_PARENTS.has(node.type)) {
            c.type = 'code';
            c.lang = 'html';
          } else c.type = 'inlineCode';
        } else walk(c);
      }
    };
    walk(tree);
  };
}

function textOf(n: HNode): string {
  if (n.type === 'text') return n.value ?? '';
  return (n.children ?? []).map(textOf).join('');
}

/** Heading ids (GitHub style, prefixed so they never clash with the app) and source lines. */
function rehypeAnchorsAndLines(opts: { lineOffset?: number } = {}) {
  return (tree: HNode) => {
    const slugger = new GithubSlugger();
    const off = opts.lineOffset ?? 0;
    for (const c of tree.children ?? []) {
      if (c.type !== 'element') continue;
      c.properties ??= {};
      if (c.position) c.properties.dataLine = c.position.start.line + off;
    }
    const walk = (n: HNode) => {
      if (n.type === 'element' && /^h[1-6]$/.test(n.tagName ?? '')) {
        n.properties ??= {};
        n.properties.id = `md-${slugger.slug(textOf(n))}`;
      }
      for (const c of n.children ?? []) walk(c);
    };
    walk(tree);
  };
}

/* ───────── front matter ───────── */
const FM_RE = /^(---)\r?\n([\s\S]*?)\r?\n(---|\.\.\.)[ \t]*(\r?\n|$)/;
/** Front matter shown as its own block; replaced by blank lines so source line numbers stay right. */
export function splitFrontMatter(src: string): { fm: string | null; body: string } {
  const s = src.replace(/^\uFEFF/, '');
  const m = s.match(FM_RE);
  if (!m) return { fm: null, body: s };
  const lines = m[0].split('\n').length - (m[4] ? 1 : 0);
  return { fm: m[2], body: '\n'.repeat(lines) + s.slice(m[0].length) };
}

/* ───────── parts ───────── */
function CodeBlock({ lang, code, line }: { lang: string; code: string; line?: unknown }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const special = lang === 'mermaid' ? t('mdMermaidNote') : lang === 'math' || lang === 'latex' || lang === 'tex' ? t('mdMathNote') : '';
  return (
    <div className="md-code" data-line={line as number | undefined}>
      <div className="md-code-head">
        <span className="md-code-lang">{lang || t('mdCode')}</span>
        {special && <span className="md-code-note">{special}</span>}
        <button
          type="button"
          className="md-copy"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1400);
            } catch {
              /* clipboard refused */
            }
          }}
          aria-label={`${t('copy')} ${lang}`}
        >
          {copied ? <IcCheck size={14} /> : <IcCopy size={14} />} {copied ? t('copied') : t('copy')}
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

function ImageSlot({ src, alt }: { src?: string; alt?: string }) {
  const t = useT();
  const kind = imageKind(src);
  const [load, setLoad] = useState(kind === 'data');
  const [failed, setFailed] = useState(false);
  if (load && !failed && (kind === 'https' || kind === 'data')) {
    return <img className="md-img" src={src} alt={alt ?? ''} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
  }
  const reason = failed ? t('mdImgFailed') : kind === 'relative' ? t('mdImgMissing') : kind === 'insecure' ? t('mdImgBlocked') : kind === 'none' ? t('mdImgMissing') : t('mdImgExternal');
  return (
    <span className="md-img-ph" role="img" aria-label={alt || t('docImage')}>
      <IcImage size={18} />
      <span className="md-img-txt">
        <span className="md-img-alt">{alt || t('mdImgNoAlt')}</span>
        <span className="md-img-why">
          {reason}
          {src ? <> · <code>{src.length > 64 ? `${src.slice(0, 61)}…` : src}</code></> : null}
        </span>
      </span>
      {kind === 'https' && !failed && (
        <button type="button" className="btn btn-sm" onClick={() => setLoad(true)}>
          {t('mdImgLoad')}
        </button>
      )}
    </span>
  );
}

function scrollToAnchor(container: HTMLElement | null, hash: string) {
  if (!container) return;
  let id = hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    /* keep raw */
  }
  const el = container.querySelector<HTMLElement>(`[id="md-${CSS.escape(id.toLowerCase())}"]`) ?? container.querySelector<HTMLElement>(`[id="md-${CSS.escape(id)}"]`);
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ───────── preview ───────── */
export interface MarkdownPreviewProps {
  source: string;
  /** element that scrolls (for in-document anchors) */
  scrollRef?: React.RefObject<HTMLElement | null>;
}

export const MarkdownPreview = memo(function MarkdownPreview({ source, scrollRef }: MarkdownPreviewProps) {
  const t = useT();
  const { fm, body } = useMemo(() => splitFrontMatter(source), [source]);
  const components = useMemo<Components>(
    () => ({
      a({ href, children, node: _n, ...rest }) {
        const safe = safeLink(href);
        if (!safe) return <span className="md-link-off" title={href ? t('mdLinkBlocked') : undefined}>{children}</span>;
        if (safe.startsWith('#'))
          return (
            <a
              {...rest}
              href={safe}
              onClick={(e) => {
                e.preventDefault();
                scrollToAnchor(scrollRef?.current ?? null, safe);
              }}
            >
              {children}
            </a>
          );
        return (
          <a {...rest} href={safe} target="_blank" rel="noopener noreferrer nofollow">
            {children}
          </a>
        );
      },
      img({ src, alt }) {
        return <ImageSlot src={typeof src === 'string' ? src : undefined} alt={alt} />;
      },
      pre({ children, node }) {
        const codeEl = node?.children?.[0] as HNode | undefined;
        const cls = (codeEl?.properties?.className as string[] | undefined)?.find((c) => c.startsWith('language-'));
        const code = codeEl ? textOf(codeEl).replace(/\n$/, '') : String(children ?? '');
        return <CodeBlock lang={cls?.slice(9) ?? ''} code={code} line={(node?.properties as Record<string, unknown> | undefined)?.dataLine} />;
      },
      table({ children, node }) {
        return (
          <div className="md-table-wrap" data-line={(node?.properties as Record<string, unknown> | undefined)?.dataLine as number | undefined}>
            <table>{children}</table>
          </div>
        );
      },
    }),
    [scrollRef, t],
  );
  const empty = !source.trim();
  return (
    <div className="md-body" data-testid="md-preview">
      {fm !== null && (
        <details className="md-fm" data-line={1} open>
          <summary>{t('mdFrontMatter')}</summary>
          <pre>{fm}</pre>
        </details>
      )}
      {empty ? null : (
        <ReactMarkdown remarkPlugins={[remarkGfm, remarkHtmlAsText]} rehypePlugins={[rehypeAnchorsAndLines]} components={components} urlTransform={(url, key) => (key === 'src' ? url : (safeLink(url) ?? ''))}>
          {body}
        </ReactMarkdown>
      )}
    </div>
  );
});

export function headingsOf(source: string): { level: number; text: string; id: string; line: number }[] {
  const out: { level: number; text: string; id: string; line: number }[] = [];
  const slugger = new GithubSlugger();
  const lines = splitFrontMatter(source).body.split('\n');
  let fence: string | null = null;
  lines.forEach((raw, i) => {
    const l = raw.replace(/\r$/, '');
    const f = l.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      return;
    }
    if (fence) return;
    const m = l.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (m) {
      const text = m[2].replace(/[*_`~]|\[([^\]]*)\]\([^)]*\)/g, '$1').trim();
      out.push({ level: m[1].length, text, id: `md-${slugger.slug(text)}`, line: i + 1 });
    }
  });
  return out;
}

export type { ReactNode };
