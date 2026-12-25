// Shared bits of Ghi chú: the per-note menu and device-local times.
import { toggleNotebookLock } from '../lib/lock';
import { moveNotebook, renameNotebook, trashNotebook, updateNotebook, t as tr } from '../lib/store';
import { pickFolder, type MenuItem } from '../lib/ui';
import type { Notebook } from '../lib/types';
import { IcEdit, IcLock, IcMove, IcPin, IcTrash, IcUnlock } from './Icons';

export const DAY = 86_400_000;

export function startOfDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** 10:42 today, "Hôm qua", "12 thg 3" this year, with the year before that. Device time. */
export function noteTime(lang: string, ts: number, now = Date.now()) {
  const today = startOfDay(now);
  if (ts >= today) return new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' }).format(ts);
  if (ts >= today - DAY) return tr('yesterday');
  const sameYear = new Date(ts).getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat(lang, sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }).format(ts);
}

export function noteMenu(n: Notebook, opts: { afterTrash?: () => void } = {}): MenuItem[] {
  const viewer = n.shared?.role === 'viewer';
  return [
    { label: n.pinned ? tr('unpin') : tr('pin'), icon: <IcPin size={18} />, onClick: () => void updateNotebook(n.id, { pinned: !n.pinned }, false) },
    {
      label: tr('moveTo'),
      icon: <IcMove size={18} />,
      onClick: async () => {
        const dest = await pickFolder(tr('moveTo'));
        if (dest !== undefined) await moveNotebook(n.id, dest);
      },
    },
    ...(n.kind === 'md' || !n.autoTitle ? [{ label: tr('rename'), icon: <IcEdit size={18} />, disabled: viewer, onClick: () => void renameNotebook(n.id) }] : []),
    { sep: true },
    { label: n.locked ? tr('lockMakePublic') : tr('lockMakePrivate'), icon: n.locked ? <IcUnlock size={18} /> : <IcLock size={18} />, onClick: () => void toggleNotebookLock(n) },
    { sep: true },
    {
      label: tr('moveToTrash'),
      icon: <IcTrash size={18} />,
      danger: true,
      kbd: '⌘⌫',
      onClick: () => {
        opts.afterTrash?.();
        void trashNotebook(n.id);
      },
    },
  ];
}

