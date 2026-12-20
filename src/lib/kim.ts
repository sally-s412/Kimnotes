/**
 * Kim AI, browser side. Everything stays local unless the user picks an action and confirms
 * what will be sent. The server endpoint (api/kim.ts) holds the key; when it is missing the
 * feature is hidden and Settings says which configuration is needed.
 */
import { create } from 'zustand';
import type { KimLang, KimRequest, KimResult } from '../../server/kim';
import { confirmDialog, t } from './store';

export type { KimLang, KimRequest, KimResult };

interface KimState {
  /** null while unknown (offline or not checked yet) */
  configured: boolean | null;
  needsCode: boolean;
  /** which AI service the server uses, named in the consent dialog */
  provider: 'gemini' | 'anthropic' | null;
  consented: Set<string>;
}
export const useKim = create<KimState>(() => ({ configured: null, needsCode: false, provider: null, consented: new Set() }));

const CODE_KEY = 'kimnotes.kimCode';
export const getKimCode = () => localStorage.getItem(CODE_KEY) ?? '';
export const setKimCode = (c: string) => (c ? localStorage.setItem(CODE_KEY, c.trim()) : localStorage.removeItem(CODE_KEY));

export async function checkKim() {
  if (!navigator.onLine) return;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 5000);
    const r = await fetch('/api/kim', { signal: ctl.signal, headers: { accept: 'application/json' } });
    clearTimeout(timer);
    const type = r.headers.get('content-type') ?? '';
    if (!r.ok || !type.includes('json')) return useKim.setState({ configured: false });
    const j = (await r.json()) as { configured?: boolean; needsCode?: boolean; provider?: string };
    const provider = j.provider === 'gemini' || j.provider === 'anthropic' ? j.provider : null;
    useKim.setState({ configured: !!j.configured, needsCode: !!j.needsCode, provider });
  } catch {
    useKim.setState({ configured: false });
  }
}

export class KimClientError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export async function callKim(req: KimRequest, signal?: AbortSignal): Promise<KimResult> {
  if (!navigator.onLine) throw new KimClientError('offline', t('kimOffline'));
  let r: Response;
  try {
    r = await fetch('/api/kim', {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', 'x-kim-code': getKimCode() },
      body: JSON.stringify(req),
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new KimClientError('network', t('kimNetwork'));
  }
  const j = (await r.json().catch(() => ({}))) as { code?: string; message?: string } & Partial<KimResult>;
  if (r.ok) return j as KimResult;
  const code = j.code ?? 'error';
  const known: Record<string, string> = {
    bad_code: t('kimBadCode'),
    not_configured: t('kimNotConfigured'),
    rate_limited: t('kimBusy'),
    too_large: t('kimTooLarge'),
    empty: t('kimEmpty'),
    refused: t('kimRefused'),
    too_long: t('kimTooLarge'),
  };
  if (code === 'not_configured') useKim.setState({ configured: false });
  throw new KimClientError(code, known[code] ?? t('kimError'));
}

/**
 * Ask before anything leaves the device. Consent is remembered per notebook (and per
 * "ocr") until the app is reloaded.
 */
export async function consentToSend(scopeKey: string, what: string): Promise<boolean> {
  if (useKim.getState().consented.has(scopeKey)) return true;
  const provider = useKim.getState().provider;
  const name = provider === 'gemini' ? 'Google Gemini' : provider === 'anthropic' ? 'Anthropic Claude' : 'AI';
  const msg = t('kimConsentMsg', { what, provider: name }) + (provider === 'gemini' ? `\n\n${t('kimFreeNote')}` : '');
  const ok = await confirmDialog(t('kimConsentTitle'), msg, { okLabel: t('kimSend') });
  if (ok) useKim.setState((s) => ({ consented: new Set([...s.consented, scopeKey]) }));
  return ok;
}
