// Unsaved quick-note drafts, kept on the device per account and per note id, so an
// interrupted note (closed tab, crash, app killed) can be continued. A draft is removed
// only after the note it became has been written durably.
import type { DocBlock } from './types';
import { hash } from './syncCore';
import { knownConfigured, useSync } from './sync';
import { typedTextToBlocks } from './notes';

/** The old single draft key: it has no owner. */
export const LEGACY_DRAFT_KEY = 'kimnotes.quickDraft';
const PREFIX = 'kimnotes.draft.v2.';

export interface Draft {
  v: 1;
  blocks: DocBlock[];
  folderId: string | null;
  updatedAt: number;
}

/** Owner of drafts on this device: the signed-in account (hashed, never the address itself), or "local". */
export function draftOwner(): string {
  const user = useSync.getState().user;
  return user ? `a${hash(user.email.toLowerCase())}` : 'local';
}

export function draftKey(id = 'new', owner = draftOwner()) {
  return `${PREFIX}${owner}.${id}`;
}

function read(key: string): Draft | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    return d && d.v === 1 && Array.isArray(d.blocks) ? d : null;
  } catch {
    return null;
  }
}

/**
 * The legacy draft belongs to whoever used this device before accounts existed. It is
 * adopted only on a deployment without accounts; with accounts nobody can tell whose it
 * is, so it is never shown to the person who signs in next (and is cleared with the library).
 */
function adoptLegacy(owner: string) {
  let legacy: string | null = null;
  try {
    legacy = localStorage.getItem(LEGACY_DRAFT_KEY);
  } catch {
    return;
  }
  if (legacy === null) return;
  if (owner !== 'local' || knownConfigured() !== false) return;
  if (legacy.trim() && !read(draftKey('new', owner))) {
    writeDraft({ v: 1, blocks: typedTextToBlocks(legacy), folderId: null, updatedAt: Date.now() }, 'new', owner);
  }
  localStorage.removeItem(LEGACY_DRAFT_KEY);
}

export function loadDraft(id = 'new'): Draft | null {
  const owner = draftOwner();
  if (id === 'new') adoptLegacy(owner);
  return read(draftKey(id, owner));
}

/** Throws when storage is full, so the caller can say "Chưa lưu" instead of losing text silently. */
export function writeDraft(d: Draft, id = 'new', owner = draftOwner()) {
  localStorage.setItem(draftKey(id, owner), JSON.stringify(d));
}

export function clearDraft(id = 'new', owner = draftOwner()) {
  try {
    localStorage.removeItem(draftKey(id, owner));
  } catch {
    /* private mode */
  }
}

/** Called when the library on this device is wiped (sign-out, another account). */
export function clearUnownedDrafts() {
  try {
    localStorage.removeItem(LEGACY_DRAFT_KEY);
  } catch {
    /* ignore */
  }
}
