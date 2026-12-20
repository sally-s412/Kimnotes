import { useEffect, useMemo, useRef, useState } from 'react';
import { allPageTexts, getPages } from '../lib/db';
import { isNotebookVisible, openNotebook, useApp, useT } from '../lib/store';
import { findFolded, snippet } from '../lib/text';
import { isLockedNow, useLock } from '../lib/lock';
import type { PageText } from '../lib/types';
import { Cover } from './Cover';
import { IcClose, IcSearch } from './Icons';

interface Result {
  key: string;
  notebookId: string;
  pageId?: string;
  pageNo?: number;
  pageTitle?: string;
  snip?: { before: string; match: string; after: string };
  kind: 'notebook' | 'page';
}

export function SearchPanel() {
  const t = useT();
  const open = useApp((s) => s.searchOpen);
  const notebooks = useApp((s) => s.notebooks);
  const unlocked = useLock((s) => s.unlocked);
  const [q, setQ] = useState('');
  const [texts, setTexts] = useState<PageText[]>([]);
  const [titles, setTitles] = useState<Map<string, string>>(new Map());
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setSel(0);
    setTimeout(() => inputRef.current?.focus(), 0);
    // load the search index fresh each time so it reflects the latest saves
    void (async () => {
      const all = await allPageTexts();
      setTexts(all);
      const m = new Map<string, string>();
      for (const n of useApp.getState().notebooks.filter((x) => isNotebookVisible(x) && !isLockedNow(x))) {
        for (const p of await getPages(n.id)) if (p.title) m.set(p.id, p.title);
      }
      setTitles(m);
    })();
  }, [open]);

  const results = useMemo<Result[]>(() => {
    const query = q.trim();
    if (!query) return [];
    const out: Result[] = [];
    // private notebooks stay out of search until unlocked
    const visible = notebooks.filter((n) => isNotebookVisible(n) && !isLockedNow(n, unlocked));
    const byId = new Map(visible.map((n) => [n.id, n]));
    for (const n of visible) {
      const r = findFolded(n.title, query) ?? (n.tags.length ? findFolded(n.tags.join(' '), query) : null);
      if (r) out.push({ key: 'nb' + n.id, notebookId: n.id, kind: 'notebook' });
    }
    for (const tx of texts) {
      const n = byId.get(tx.notebookId);
      if (!n) continue;
      const order = n.pageOrder.indexOf(tx.pageId);
      if (order < 0) continue; // trashed page
      const title = titles.get(tx.pageId) ?? '';
      const rt = title ? findFolded(title, query) : null;
      const r = findFolded(tx.text, query);
      if (r || rt) {
        out.push({
          key: 'pg' + tx.pageId,
          notebookId: n.id,
          pageId: tx.pageId,
          pageNo: order + 1,
          pageTitle: title,
          snip: r ? snippet(tx.text, r) : rt ? snippet(title, rt) : undefined,
          kind: 'page',
        });
      }
    }
    // pages only matching by title (no text record yet)
    for (const [pid, title] of titles) {
      if (out.some((o) => o.pageId === pid)) continue;
      const r = findFolded(title, query);
      if (!r) continue;
      const n = visible.find((nb) => nb.pageOrder.includes(pid));
      if (n) out.push({ key: 'pt' + pid, notebookId: n.id, pageId: pid, pageNo: n.pageOrder.indexOf(pid) + 1, pageTitle: title, snip: snippet(title, r), kind: 'page' });
    }
    return out.slice(0, 80);
  }, [q, texts, titles, notebooks, unlocked]);

  useEffect(() => setSel(0), [q]);

  if (!open) return null;
  const close = () => useApp.setState({ searchOpen: false });
  const go = (r: Result) => {
    close();
    openNotebook(r.notebookId, r.pageId, q);
  };
  const nbMap = new Map(notebooks.map((n) => [n.id, n]));

  return (
    <div className="backdrop" style={{ placeItems: 'start center' }} onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="search-panel" role="dialog" aria-modal="true" aria-label={t('search')}>
        <div className="head">
          <IcSearch size={22} />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('search')}
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="search-results"
            aria-activedescendant={results[sel] ? `sr-${results[sel].key}` : undefined}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'Escape') close();
              if (e.key === 'ArrowDown') (e.preventDefault(), setSel((s) => Math.min(results.length - 1, s + 1)));
              if (e.key === 'ArrowUp') (e.preventDefault(), setSel((s) => Math.max(0, s - 1)));
              if (e.key === 'Enter' && results[sel]) go(results[sel]);
            }}
          />
          <button className="icon-btn" aria-label={t('close')} onClick={close}>
            <IcClose />
          </button>
        </div>
        <div className="search-results" id="search-results" role="listbox">
          {!q.trim() && <div className="search-hint">{t('searchHint')}</div>}
          {q.trim() && results.length === 0 && <div className="search-hint">{t('noResults', { q })}</div>}
          {results.map((r, i) => {
            const n = nbMap.get(r.notebookId)!;
            return (
              <button key={r.key} id={`sr-${r.key}`} role="option" aria-selected={i === sel} className="result" onClick={() => go(r)} onMouseEnter={() => setSel(i)}>
                <span className="mini-cover">
                  <Cover cover={{ ...n.cover, title: { ...n.cover.title, show: false } }} title={n.title} />
                </span>
                <span style={{ minWidth: 0 }}>
                  <div className="r-title">{r.kind === 'notebook' ? n.title : r.pageTitle || `${t('page')} ${r.pageNo}`}</div>
                  <div className="r-sub">
                    {r.kind === 'notebook' ? t('matchTitle') : `${n.title} · ${t('page')} ${r.pageNo}`}
                  </div>
                  {r.snip && (
                    <div className="r-snip">
                      {r.snip.before}
                      <mark>{r.snip.match}</mark>
                      {r.snip.after}
                    </div>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
