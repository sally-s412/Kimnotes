/**
 * Kim AI on Google Gemini (has a free tier: a key from Google AI Studio, no billing needed).
 * Same prompts and result parsing as the Anthropic path; only the transport differs.
 * Plain fetch to the REST API, so there is no extra dependency.
 */
import { KIM_SYSTEM, KimError, kimPrompt, readKimText, type KimRequest, type KimResult } from './kim.js';

const API = 'https://generativelanguage.googleapis.com/v1beta/models';
/**
 * `*-latest` aliases follow Google's current models. Flash-Lite first: on the free tier it answers
 * in a second or two and has its own quota, while Flash is often overloaded. Flash takes over
 * when Lite is retired, out of quota, overloaded or slow.
 * Each try gets its own time budget so both fit in the 60 s function limit.
 */
export const GEMINI_MODELS: { model: string; timeoutMs: number }[] = [
  { model: 'gemini-flash-lite-latest', timeoutMs: 25_000 },
  { model: 'gemini-flash-latest', timeoutMs: 30_000 },
];

export class GeminiHttpError extends Error {
  status: number;
  reason: string;
  constructor(status: number, reason: string, message: string) {
    super(message);
    this.status = status;
    this.reason = reason;
  }
}

interface GeminiReply {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
}

export function buildGeminiBody(req: KimRequest) {
  const p = kimPrompt(req);
  const text = p.schema
    ? `${p.text}\n\nReply with a single JSON object only (no prose, no code fence) that matches this JSON Schema:\n${JSON.stringify(p.schema)}`
    : p.text;
  const parts: Record<string, unknown>[] = [];
  if (p.image) parts.push({ inline_data: { mime_type: p.image.mediaType, data: p.image.data } });
  parts.push({ text });
  return {
    systemInstruction: { parts: [{ text: KIM_SYSTEM }] },
    contents: [{ role: 'user', parts }],
    generationConfig: { maxOutputTokens: 16000, ...(p.schema ? { responseMimeType: 'application/json' } : {}) },
  };
}

export function readGeminiReply(req: KimRequest, r: GeminiReply): KimResult {
  if (r.promptFeedback?.blockReason) throw new KimError(422, 'refused', 'The request was declined.');
  const c = r.candidates?.[0];
  const reason = c?.finishReason ?? '';
  if (reason === 'MAX_TOKENS') throw new KimError(422, 'too_long', 'The answer was too long; try fewer pages.');
  if (/SAFETY|RECITATION|BLOCKLIST|PROHIBITED|SPII/.test(reason)) throw new KimError(422, 'refused', 'The request was declined.');
  const text = (c?.content?.parts ?? []).filter((x) => !x.thought).map((x) => x.text ?? '').join('');
  if (!c) throw new KimError(502, 'bad_output', 'Unexpected reply from the model.');
  return readKimText(req, text);
}

async function call(model: string, timeoutMs: number, key: string, body: unknown, fetcher: typeof fetch): Promise<GeminiReply> {
  const r = await fetcher(`${API}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (r.ok) return (await r.json()) as GeminiReply;
  const j = (await r.json().catch(() => ({}))) as { error?: { status?: string; message?: string; details?: { reason?: string }[] } };
  const reason = j.error?.details?.find((d) => d.reason)?.reason ?? j.error?.status ?? '';
  throw new GeminiHttpError(r.status, reason, `Gemini ${r.status} ${reason}`);
}

export async function runKimGemini(req: KimRequest, key: string, opts: { model?: string; fetcher?: typeof fetch } = {}): Promise<KimResult> {
  const body = buildGeminiBody(req);
  const models = opts.model ? [{ model: opts.model, timeoutMs: 55_000 }] : GEMINI_MODELS;
  const fetcher = opts.fetcher ?? fetch;
  for (let i = 0; ; i++) {
    try {
      return readGeminiReply(req, await call(models[i].model, models[i].timeoutMs, key, body, fetcher));
    } catch (e) {
      if (i + 1 < models.length && retryable(e)) continue;
      throw e;
    }
  }
}

/** Worth trying the next model: retired (404), out of quota (429), overloaded (5xx) or too slow. */
function retryable(e: unknown) {
  if (e instanceof GeminiHttpError) return e.status === 404 || e.status === 429 || e.status >= 500;
  return e instanceof Error && e.name === 'TimeoutError';
}

/** Map Gemini failures to what the browser should see (never the key or the raw upstream body). */
export function geminiErrorStatus(e: unknown): { status: number; code: string; message: string } | null {
  if (e instanceof GeminiHttpError) {
    if (e.status === 429) return { status: 429, code: 'rate_limited', message: 'Kim AI is busy. Try again in a minute.' };
    if (e.status === 401 || e.status === 403 || e.reason === 'API_KEY_INVALID') return { status: 503, code: 'not_configured', message: 'The server key for Kim AI is invalid.' };
    if (e.status === 400) return { status: 422, code: 'bad_request', message: 'The request could not be processed.' };
    return { status: 502, code: 'upstream_error', message: 'The AI service returned an error.' };
  }
  if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'TypeError')) return { status: 504, code: 'upstream_unreachable', message: 'Could not reach the AI service.' };
  return null;
}
