/**
 * Kim AI on Google Gemini (has a free tier: a key from Google AI Studio, no billing needed).
 * Same prompts and result parsing as the Anthropic path; only the transport differs.
 * Plain fetch to the REST API, so there is no extra dependency.
 */
import { KIM_SYSTEM, KimError, kimPrompt, readKimText, type KimRequest, type KimResult } from './kim.js';

const API = 'https://generativelanguage.googleapis.com/v1beta/models';
/** `gemini-flash-latest` follows Google's current Flash model; the next one is a pinned fallback. */
export const GEMINI_MODELS = ['gemini-flash-latest', 'gemini-2.5-flash'];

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

async function call(model: string, key: string, body: unknown, fetcher: typeof fetch): Promise<GeminiReply> {
  const r = await fetcher(`${API}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(55_000),
  });
  if (r.ok) return (await r.json()) as GeminiReply;
  const j = (await r.json().catch(() => ({}))) as { error?: { status?: string; message?: string; details?: { reason?: string }[] } };
  const reason = j.error?.details?.find((d) => d.reason)?.reason ?? j.error?.status ?? '';
  throw new GeminiHttpError(r.status, reason, `Gemini ${r.status} ${reason}`);
}

export async function runKimGemini(req: KimRequest, key: string, opts: { model?: string; fetcher?: typeof fetch } = {}): Promise<KimResult> {
  const body = buildGeminiBody(req);
  const models = opts.model ? [opts.model] : GEMINI_MODELS;
  const fetcher = opts.fetcher ?? fetch;
  for (let i = 0; ; i++) {
    try {
      return readGeminiReply(req, await call(models[i], key, body, fetcher));
    } catch (e) {
      // model renamed or retired: try the next one
      if (e instanceof GeminiHttpError && e.status === 404 && i + 1 < models.length) continue;
      throw e;
    }
  }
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
