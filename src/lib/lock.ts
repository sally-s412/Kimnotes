/**
 * Private notebooks.
 *
 * A notebook marked `locked` stays hidden (content, search, page thumbnails, export, direct
 * links) until the user proves it is them with the app PIN or the device's platform
 * authenticator (Face ID / Touch ID / Windows Hello). The PIN is stored only as a salted
 * PBKDF2 hash. This is a privacy gate on this device, not encryption: someone with access to
 * the browser's storage can still read the data. The UI says so.
 */
import { create } from 'zustand';
import type { LockRecord, Notebook } from './types';
import { closeTabsFor, confirmDialog, purgeNotebook, t, toast, updateNotebook, updateSettings, useApp } from './store';

export const PIN_MIN = 4;
const ITER = 210_000;
const RELOCK_HIDDEN_MS = 60_000;
const MAX_FAILS = 5;
const COOLDOWN_MS = 30_000;

export type LockMode = 'unlock' | 'verify' | 'set';
export interface LockReq {
  mode: LockMode;
  /** notebook title (unlock) or action being confirmed (verify) */
  subject?: string;
  resolve: (ok: boolean) => void;
}

interface LockState {
  unlocked: string[];
  req: LockReq | null;
  fails: number;
  until: number;
}
export const useLock = create<LockState>(() => ({ unlocked: [], req: null, fails: 0, until: 0 }));

/* ───────── crypto helpers ───────── */
const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf instanceof Uint8Array ? buf : new Uint8Array(buf))));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (buf: ArrayBuffer | Uint8Array) => b64(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string) => unb64(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));

export async function hashPin(pin: string, salt: Uint8Array, iter = ITER): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter }, key, 256);
  return b64(bits);
}
export async function makeLockRecord(pin: string): Promise<LockRecord> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: b64(salt), hash: await hashPin(pin, salt), iter: ITER };
}
/** constant-time compare of two base64 strings */
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
export async function checkPin(pin: string, rec: LockRecord) {
  return same(await hashPin(pin, unb64(rec.salt), rec.iter), rec.hash);
}

/* ───────── state queries ───────── */
export const lockRecord = () => useApp.getState().settings.lock ?? null;
export const hasPin = () => !!lockRecord();
export function isLockedNow(n: Pick<Notebook, 'id' | 'locked'> | null | undefined, unlocked = useLock.getState().unlocked) {
  return !!n?.locked && hasPin() && !unlocked.includes(n.id);
}
export function useLockedNow(n: Pick<Notebook, 'id' | 'locked'> | null | undefined) {
  const unlocked = useLock((s) => s.unlocked);
  useApp((s) => !!s.settings.lock);
  return isLockedNow(n, unlocked);
}

/* ───────── dialog plumbing ───────── */
function ask(mode: LockMode, subject?: string): Promise<boolean> {
  const prev = useLock.getState().req;
  prev?.resolve(false);
  return new Promise((resolve) => {
    useLock.setState({
      req: {
        mode,
        subject,
        resolve: (ok) => {
          useLock.setState({ req: null });
          resolve(ok);
        },
      },
    });
  });
}

/** Called by the dialog. Returns null when correct, otherwise the message to show. */
export async function submitPin(pin: string): Promise<string | null> {
  const s = useLock.getState();
  const rec = lockRecord();
  if (!rec) return null;
  if (Date.now() < s.until) return t('lockWait', { s: Math.ceil((s.until - Date.now()) / 1000) });
  if (await checkPin(pin, rec)) {
    useLock.setState({ fails: 0, until: 0 });
    return null;
  }
  const fails = s.fails + 1;
  if (fails >= MAX_FAILS) {
    useLock.setState({ fails: 0, until: Date.now() + COOLDOWN_MS });
    return t('lockWait', { s: COOLDOWN_MS / 1000 });
  }
  useLock.setState({ fails });
  return t('lockWrong');
}

/** Ensure the notebook can be shown. Resolves true when it is not private or the user unlocked it. */
export async function ensureUnlocked(n: Notebook | null | undefined): Promise<boolean> {
  if (!n || !isLockedNow(n)) return true;
  const ok = await ask('unlock', n.title);
  if (ok) useLock.setState((s) => ({ unlocked: [...new Set([...s.unlocked, n.id])] }));
  return ok;
}
/** Ask for the PIN before a sensitive action (remove PIN, back up private notebooks…). */
export async function verifyOwner(subject: string): Promise<boolean> {
  if (!hasPin()) return true;
  return ask('verify', subject);
}
/** First-time PIN setup. */
export async function setupPin(): Promise<boolean> {
  return ask('set');
}
export async function changePin(): Promise<boolean> {
  if (!(await verifyOwner(t('lockChangePin')))) return false;
  return ask('set');
}
export async function savePin(pin: string) {
  const rec = await makeLockRecord(pin);
  const bio = lockRecord()?.bio;
  updateSettings({ lock: bio ? { ...rec, bio } : rec });
}

export async function removePin() {
  const st = useApp.getState();
  const priv = st.notebooks.filter((n) => n.locked && !n.trashedAt);
  if (!(await verifyOwner(t('lockRemovePin')))) return;
  if (priv.length && !(await confirmDialog(t('lockRemovePin'), t('lockRemoveMsg', { n: priv.length }), { okLabel: t('lockRemovePin'), danger: true }))) return;
  for (const n of priv) await updateNotebook(n.id, { locked: false }, false);
  updateSettings({ lock: undefined });
  useLock.setState({ unlocked: [] });
  toast(t('lockRemoved'), 'success');
}

/** Mark a notebook private, or make it public again (asks for the PIN). */
export async function toggleNotebookLock(n: Notebook) {
  if (n.locked) {
    if (!(await verifyOwner(n.title))) return;
    await updateNotebook(n.id, { locked: false }, false);
    toast(t('lockMadePublic'), 'success');
    return;
  }
  if (!hasPin() && !(await setupPin())) return;
  await updateNotebook(n.id, { locked: true }, false);
  useLock.setState((s) => ({ unlocked: s.unlocked.filter((x) => x !== n.id) }));
  toast(t('lockMadePrivate'), 'success');
}

/** Hide every private notebook again. */
export function relockAll() {
  useLock.setState({ unlocked: [] });
}

/** Forgot PIN: the only safe reset is to delete the private notebooks for good. */
export async function forgotPin(): Promise<boolean> {
  const priv = useApp.getState().notebooks.filter((n) => n.locked);
  const ok = await confirmDialog(t('lockForgot'), t('lockForgotMsg', { n: priv.length }), { okLabel: t('lockForgotOk'), danger: true });
  if (!ok) return false;
  for (const n of priv) {
    closeTabsFor(n.id);
    await purgeNotebook(n.id);
  }
  updateSettings({ lock: undefined });
  useLock.setState({ unlocked: [], fails: 0, until: 0 });
  toast(t('lockResetDone'), 'success');
  return true;
}

/* ───────── platform authenticator (Face ID / Touch ID / Windows Hello) ───────── */
export async function bioAvailable(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && window.isSecureContext && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}
export async function enrollBio(): Promise<boolean> {
  const rec = lockRecord();
  if (!rec) return false;
  if (!(await verifyOwner(t('lockBio')))) return false;
  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: 'KimNotes' },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'KimNotes', displayName: 'KimNotes' },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
    if (!cred) return false;
    updateSettings({ lock: { ...rec, bio: { credId: b64url(cred.rawId) } } });
    return true;
  } catch {
    toast(t('lockBioFail'), 'error');
    return false;
  }
}
export function disableBio() {
  const rec = lockRecord();
  if (rec) updateSettings({ lock: { salt: rec.salt, hash: rec.hash, iter: rec.iter } });
}
/** Ask the platform authenticator; true only when the user was verified for this challenge. */
export async function bioVerify(): Promise<boolean> {
  const id = lockRecord()?.bio?.credId;
  if (!id) return false;
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const cred = (await navigator.credentials.get({
      publicKey: { challenge, allowCredentials: [{ type: 'public-key', id: unb64url(id) as BufferSource }], userVerification: 'required', timeout: 60_000 },
    })) as PublicKeyCredential | null;
    if (!cred || b64url(cred.rawId) !== id) return false;
    const res = cred.response as AuthenticatorAssertionResponse;
    const client = JSON.parse(new TextDecoder().decode(res.clientDataJSON)) as { type: string; challenge: string };
    const flags = new Uint8Array(res.authenticatorData)[32];
    return client.type === 'webauthn.get' && client.challenge === b64url(challenge) && (flags & 0x04) !== 0;
  } catch {
    return false;
  }
}

/* ───────── auto relock ───────── */
let hiddenAt = 0;
export function installAutoRelock() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > RELOCK_HIDDEN_MS) relockAll();
  });
}
