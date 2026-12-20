import { create } from 'zustand';
import type { ReactNode } from 'react';

export interface MenuItem {
  label?: string;
  icon?: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  checked?: boolean;
  kbd?: string;
  sep?: boolean;
  heading?: string;
  disabled?: boolean;
}

export interface MenuReq {
  x: number;
  y: number;
  /** anchor rect: menu opens below and aligned */
  anchor?: DOMRect;
  items?: MenuItem[];
  content?: ReactNode;
  label?: string;
  onClose?: () => void;
}

export interface PickerReq {
  kind: 'folder' | 'notebook';
  title: string;
  /** folder ids to disable (cannot move into self/descendant) */
  disabled?: string[];
  excludeNotebook?: string;
  resolve: (id: string | null | undefined) => void; // undefined = cancelled, null = root
}

interface UI {
  menu: MenuReq | null;
  picker: PickerReq | null;
}

export const useUI = create<UI>(() => ({ menu: null, picker: null }));

export function showMenu(e: { clientX: number; clientY: number } | DOMRect | HTMLElement, items: MenuItem[] | null, content?: ReactNode, label?: string) {
  let req: MenuReq;
  if (e instanceof HTMLElement) {
    const r = e.getBoundingClientRect();
    req = { x: r.left, y: r.bottom + 6, anchor: r, items: items ?? undefined, content, label };
  } else if (e instanceof DOMRect) req = { x: e.left, y: e.bottom + 6, anchor: e, items: items ?? undefined, content, label };
  else req = { x: e.clientX, y: e.clientY, items: items ?? undefined, content, label };
  useUI.setState({ menu: req });
}
export function closeMenu() {
  const m = useUI.getState().menu;
  useUI.setState({ menu: null });
  m?.onClose?.();
}

export function pickFolder(title: string, disabled: string[] = []): Promise<string | null | undefined> {
  return new Promise((resolve) => useUI.setState({ picker: { kind: 'folder', title, disabled, resolve: (v) => (useUI.setState({ picker: null }), resolve(v)) } }));
}
export function pickNotebook(title: string, excludeNotebook?: string): Promise<string | null | undefined> {
  return new Promise((resolve) => useUI.setState({ picker: { kind: 'notebook', title, excludeNotebook, resolve: (v) => (useUI.setState({ picker: null }), resolve(v)) } }));
}
