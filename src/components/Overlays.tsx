import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { dismissToast, folderPath, isFolderTrashed, useApp, useT, type DialogReq } from '../lib/store';
import { closeMenu, useUI } from '../lib/ui';
import { Cover } from './Cover';
import { isLockedNow } from '../lib/lock';
import { IcBook, IcChevRight, IcFolder } from './Icons';

export function MenuHost() {
  const menu = useUI((s) => s.menu);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!menu || !ref.current) return setPos(null);
    const r = ref.current.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    let left = menu.x, top = menu.y;
    if (menu.anchor && left + r.width > vw - 8) left = Math.max(8, menu.anchor.right - r.width);
    if (left + r.width > vw - 8) left = vw - r.width - 8;
    if (top + r.height > vh - 8) top = menu.anchor ? Math.max(8, menu.anchor.top - r.height - 6) : Math.max(8, vh - r.height - 8);
    setPos({ left: Math.max(8, left), top: Math.max(8, top) });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('[role=menuitem],[role=menuitemradio],button,input');
    first?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) closeMenu();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu();
        prev?.focus?.();
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const items = [...(ref.current?.querySelectorAll<HTMLElement>('[role=menuitem],[role=menuitemradio]') ?? [])];
        if (!items.length) return;
        e.preventDefault();
        const i = items.indexOf(document.activeElement as HTMLElement);
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
      }
    };
    setTimeout(() => window.addEventListener('pointerdown', onDown), 0);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', closeMenu);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', closeMenu);
    };
  }, [menu]);

  if (!menu) return null;
  return (
    <div ref={ref} className="menu" role="menu" aria-label={menu.label} style={pos ?? { left: menu.x, top: menu.y, visibility: 'hidden' }} onContextMenu={(e) => e.preventDefault()}>
      {menu.content}
      {menu.items?.map((it, i) =>
        it.sep ? (
          <div key={i} className="menu-sep" role="separator" />
        ) : it.heading ? (
          <div key={i} className="menu-label">{it.heading}</div>
        ) : (
          <button
            key={i}
            role={it.checked !== undefined ? 'menuitemradio' : 'menuitem'}
            aria-checked={it.checked}
            className={`menu-item ${it.danger ? 'danger' : ''}`}
            disabled={it.disabled}
            onClick={() => {
              closeMenu();
              it.onClick?.();
            }}
          >
            {it.icon}
            <span>{it.label}</span>
            {it.kbd && <span className="kbd">{it.kbd}</span>}
          </button>
        ),
      )}
    </div>
  );
}

function Dialog({ d }: { d: DialogReq }) {
  const t = useT();
  const [val, setVal] = useState(d.value ?? '');
  const inputRef = useRef<HTMLInputElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (d.kind === 'prompt') {
      inputRef.current?.focus();
      inputRef.current?.select();
    } else okRef.current?.focus();
  }, [d.kind]);
  const cancel = () => d.resolve(d.kind === 'confirm' ? false : null);
  return (
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && cancel()} onKeyDown={(e) => e.key === 'Escape' && cancel()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={`dlg-${d.id}`}>
        <h2 id={`dlg-${d.id}`}>{d.title}</h2>
        {d.message && <p style={{ whiteSpace: 'pre-line' }}>{d.message}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (d.kind === 'prompt') d.resolve(val);
            else if (d.kind === 'confirm') d.resolve(true);
          }}
        >
          {d.kind === 'prompt' && (
            <input ref={inputRef} className="input" value={val} placeholder={d.placeholder} onChange={(e) => setVal(e.target.value)} aria-label={d.title} />
          )}
          <div className="actions">
            {d.kind === 'choice' ? (
              <>
                <button type="button" className="btn btn-ghost" onClick={cancel}>{t('cancel')}</button>
                {d.choices?.map((c) => (
                  <button key={c.id} type="button" className={`btn ${c.primary ? 'btn-primary' : ''}`} onClick={() => d.resolve(c.id)}>
                    {c.label}
                  </button>
                ))}
              </>
            ) : (
              <>
                <button type="button" className="btn btn-ghost" onClick={cancel}>{t('cancel')}</button>
                <button ref={okRef} type="submit" className={`btn ${d.danger ? 'btn-danger' : 'btn-primary'}`}>
                  {d.okLabel ?? t('ok')}
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export function DialogHost() {
  const dialogs = useApp((s) => s.dialogs);
  return <>{dialogs.map((d) => <Dialog key={d.id} d={d} />)}</>;
}

export function ToastHost() {
  const toasts = useApp((s) => s.toasts);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((x) => (
        <div key={x.id} className={`toast ${x.kind ?? ''}`}>
          <span>{x.text}</span>
          {x.action && (
            <button
              onClick={() => {
                x.action!.run();
                dismissToast(x.id);
              }}
            >
              {x.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export function PickerHost() {
  const picker = useUI((s) => s.picker);
  const folders = useApp((s) => s.folders);
  const notebooks = useApp((s) => s.notebooks);
  const t = useT();
  const [cur, setCur] = useState<string | null>(null);
  useEffect(() => setCur(null), [picker]);
  if (!picker) return null;
  const visible = folders.filter((f) => !f.trashedAt && !isFolderTrashed(f.id)).sort((a, b) => a.name.localeCompare(b.name));
  const children = visible.filter((f) => f.parentId === cur);
  const path = folderPath(cur);
  const disabled = new Set(picker.disabled ?? []);
  const nbs = picker.kind === 'notebook' ? notebooks.filter((n) => !n.trashedAt && n.folderId === cur && n.id !== picker.excludeNotebook && n.kind !== 'pdf' && n.kind !== 'doc' && !isLockedNow(n)) : [];
  return (
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && picker.resolve(undefined)} onKeyDown={(e) => e.key === 'Escape' && picker.resolve(undefined)}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={picker.title} style={{ width: 'min(480px,100%)' }}>
        <h2>{picker.title}</h2>
        <div className="crumbs" style={{ marginBottom: 8 }}>
          <button onClick={() => setCur(null)} className={cur === null ? 'cur' : ''}>{t('root')}</button>
          {path.map((f) => (
            <span key={f.id} style={{ display: 'contents' }}>
              <IcChevRight size={14} />
              <button onClick={() => setCur(f.id)} className={f.id === cur ? 'cur' : ''}>{f.name}</button>
            </span>
          ))}
        </div>
        <div style={{ maxHeight: 320, overflow: 'auto', border: '1px solid var(--line)', borderRadius: 12, padding: 4 }}>
          {children.map((f) => (
            <button key={f.id} className="menu-item" disabled={disabled.has(f.id)} style={disabled.has(f.id) ? { opacity: 0.4 } : undefined} onClick={() => setCur(f.id)}>
              <IcFolder size={18} /> <span style={{ flex: 1 }}>{f.name}</span> <IcChevRight size={16} />
            </button>
          ))}
          {nbs.map((n) => (
            <button key={n.id} className="menu-item" onClick={() => picker.resolve(n.id)}>
              <span style={{ width: 22 }}><Cover cover={n.cover} title={n.title} /></span> <span style={{ flex: 1 }}>{n.title}</span>
            </button>
          ))}
          {children.length === 0 && nbs.length === 0 && <div className="search-hint">{t('empty')}</div>}
        </div>
        <div className="actions">
          <button className="btn btn-ghost" onClick={() => picker.resolve(undefined)}>{t('cancel')}</button>
          {picker.kind === 'folder' && (
            <button className="btn btn-primary" disabled={cur !== null && disabled.has(cur)} onClick={() => picker.resolve(cur)}>
              {t('moveHere')}
            </button>
          )}
        </div>
        {picker.kind === 'notebook' && <p style={{ marginTop: 10, fontSize: 13 }}><IcBook size={14} /> {t('openNotebook')}</p>}
      </div>
    </div>
  );
}
