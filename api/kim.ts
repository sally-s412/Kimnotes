/**
 * Vercel function: POST /api/kim runs a Kim AI task; GET /api/kim reports whether it is set up.
 *
 * Environment (Vercel → Project → Settings → Environment Variables), one of:
 *   GEMINI_API_KEY     free key from Google AI Studio (aistudio.google.com/apikey). Used when set.
 *   ANTHROPIC_API_KEY  paid Anthropic key. Used when GEMINI_API_KEY is not set.
 *   GEMINI_MODEL       optional, to pin a Gemini model (default: Google's current Flash model).
 *   KIM_ACCESS_CODE    optional but recommended: when set, requests must carry it in the
 *                      x-kim-code header (the user enters it once in Settings), so strangers
 *                      who find the URL can't spend your quota.
 * Keys are never sent to the browser.
 */
import Anthropic from '@anthropic-ai/sdk';
import { kimErrorStatus, parseKimRequest, runKim } from '../server/kim.js';
import { geminiErrorStatus, runKimGemini } from '../server/gemini.js';

export const config = { maxDuration: 60 };

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

function sameCode(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const provider = (): 'gemini' | 'anthropic' | null =>
  process.env.GEMINI_API_KEY ? 'gemini' : process.env.ANTHROPIC_API_KEY ? 'anthropic' : null;

export function GET() {
  const p = provider();
  return json(200, { configured: !!p, needsCode: !!process.env.KIM_ACCESS_CODE, ...(p ? { provider: p } : {}) });
}

export async function POST(request: Request) {
  const p = provider();
  if (!p) return json(503, { code: 'not_configured', message: 'No AI key is set on the server.' });
  const code = process.env.KIM_ACCESS_CODE;
  if (code && !sameCode(request.headers.get('x-kim-code') ?? '', code)) return json(401, { code: 'bad_code', message: 'Wrong or missing access code.' });
  if (Number(request.headers.get('content-length') ?? 0) > 8_000_000) return json(413, { code: 'too_large', message: 'Request too large.' });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { code: 'bad_request', message: 'Invalid JSON.' });
  }
  try {
    const req = parseKimRequest(body);
    if (p === 'gemini') return json(200, await runKimGemini(req, process.env.GEMINI_API_KEY!, { model: process.env.GEMINI_MODEL || undefined }));
    const client = new Anthropic({ maxRetries: 1, timeout: 55_000 });
    return json(200, await runKim(client, req));
  } catch (e) {
    const { status, code: c, message } = geminiErrorStatus(e) ?? kimErrorStatus(e);
    if (status >= 500) console.error('kim', p, c, e instanceof Error ? e.message : e);
    return json(status, { code: c, message });
  }
}
