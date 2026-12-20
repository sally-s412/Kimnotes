/**
 * Vercel function: POST /api/kim runs a Kim AI task; GET /api/kim reports whether it is set up.
 *
 * Environment (Vercel → Project → Settings → Environment Variables):
 *   ANTHROPIC_API_KEY  required. Never sent to the browser.
 *   KIM_ACCESS_CODE    optional but recommended: when set, requests must carry it in the
 *                      x-kim-code header (the user enters it once in Settings), so strangers
 *                      who find the URL can't spend your key.
 */
import Anthropic from '@anthropic-ai/sdk';
import { kimErrorStatus, parseKimRequest, runKim } from '../server/kim.js';

export const config = { maxDuration: 60 };

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

function sameCode(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export function GET() {
  return json(200, { configured: !!process.env.ANTHROPIC_API_KEY, needsCode: !!process.env.KIM_ACCESS_CODE });
}

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return json(503, { code: 'not_configured', message: 'ANTHROPIC_API_KEY is not set on the server.' });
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
    const client = new Anthropic({ maxRetries: 1, timeout: 55_000 });
    return json(200, await runKim(client, req));
  } catch (e) {
    const { status, code: c, message } = kimErrorStatus(e);
    if (status >= 500) console.error('kim', c, e instanceof Error ? e.message : e);
    return json(status, { code: c, message });
  }
}
