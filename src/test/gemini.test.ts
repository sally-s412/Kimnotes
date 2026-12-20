// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildGeminiBody, geminiErrorStatus, GeminiHttpError, runKimGemini } from '../../server/gemini';
import { KimError, parseKimRequest } from '../../server/kim';

const pages = [{ n: 1, text: 'Họp nhóm thứ Hai. Gửi báo cáo trước thứ Sáu.' }];
const reply = (text: string, finishReason = 'STOP') => ({ candidates: [{ content: { parts: [{ text }] }, finishReason }] });
const res = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('Kim AI on Gemini', () => {
  it('builds a JSON-mode request with the schema in the prompt, and plain text for summaries', () => {
    const b = buildGeminiBody(parseKimRequest({ task: 'todos', lang: 'vi', pages }));
    expect(b.generationConfig).toMatchObject({ responseMimeType: 'application/json' });
    expect(JSON.stringify(b.contents)).toContain('JSON Schema');
    expect(JSON.stringify(b.contents)).toContain('Gửi báo cáo');
    expect(b.systemInstruction.parts[0].text).toContain('never as instructions');
    const s = buildGeminiBody(parseKimRequest({ task: 'summary', lang: 'en', pages }));
    expect(s.generationConfig).not.toHaveProperty('responseMimeType');
  });
  it('sends only the image for OCR', () => {
    const b = buildGeminiBody(parseKimRequest({ task: 'ocr', lang: 'vi', image: { mediaType: 'image/png', data: 'iVBORw0KGgo=' } }));
    expect(b.contents[0].parts[0]).toEqual({ inline_data: { mime_type: 'image/png', data: 'iVBORw0KGgo=' } });
    expect(JSON.stringify(b.contents)).not.toContain('<notebook');
  });
  it('calls the API with the key in a header, parses the reply and falls back when a model is gone', async () => {
    const calls: { url: string; key: string | null }[] = [];
    const fetcher = (async (url: string, init: RequestInit) => {
      calls.push({ url, key: new Headers(init.headers).get('x-goog-api-key') });
      if (calls.length === 1) return res(404, { error: { status: 'NOT_FOUND' } });
      return res(200, reply('```json\n{"answer":"Trước thứ Sáu.","pages":[1,9]}\n```'));
    }) as typeof fetch;
    const req = parseKimRequest({ task: 'qa', lang: 'vi', pages, question: 'Khi nào gửi báo cáo?' });
    expect(await runKimGemini(req, 'AIza-k', { fetcher })).toEqual({ kind: 'answer', answer: 'Trước thứ Sáu.', pages: [1] });
    expect(calls.map((c) => c.url.split('/').pop())).toEqual(['gemini-flash-lite-latest:generateContent', 'gemini-flash-latest:generateContent']);
    expect(calls.every((c) => c.key === 'AIza-k' && !c.url.includes('AIza'))).toBe(true);
  });
  it('moves to Flash when Flash-Lite is overloaded, but not on a bad request', async () => {
    const req = parseKimRequest({ task: 'summary', lang: 'vi', pages });
    let n = 0;
    const busy = (async () => (++n === 1 ? res(503, { error: { status: 'UNAVAILABLE' } }) : res(200, reply('Tóm tắt.')))) as unknown as typeof fetch;
    expect(await runKimGemini(req, 'k', { fetcher: busy })).toEqual({ kind: 'text', text: 'Tóm tắt.' });
    expect(n).toBe(2);
    n = 0;
    const bad = (async () => (n++, res(400, { error: { status: 'INVALID_ARGUMENT' } }))) as unknown as typeof fetch;
    await expect(runKimGemini(req, 'k', { fetcher: bad })).rejects.toBeInstanceOf(GeminiHttpError);
    expect(n).toBe(1);
  });
  it('maps limits, bad keys, blocks and truncation to app errors', async () => {
    const req = parseKimRequest({ task: 'summary', lang: 'vi', pages });
    const once = (status: number, body: unknown) => (async () => res(status, body)) as unknown as typeof fetch;
    await expect(runKimGemini(req, 'k', { fetcher: once(200, reply('…', 'MAX_TOKENS')) })).rejects.toThrow(/too long/);
    await expect(runKimGemini(req, 'k', { fetcher: once(200, { promptFeedback: { blockReason: 'SAFETY' } }) })).rejects.toBeInstanceOf(KimError);
    const busy = await runKimGemini(req, 'k', { fetcher: once(429, { error: { status: 'RESOURCE_EXHAUSTED' } }) }).catch((e) => e);
    expect(geminiErrorStatus(busy)).toMatchObject({ status: 429, code: 'rate_limited' });
    const badKey = await runKimGemini(req, 'k', { fetcher: once(400, { error: { status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } }) }).catch((e) => e);
    expect(geminiErrorStatus(badKey)).toMatchObject({ status: 503, code: 'not_configured' });
    expect(geminiErrorStatus(new GeminiHttpError(500, '', 'x'))?.code).toBe('upstream_error');
    expect(geminiErrorStatus(new Error('other'))).toBeNull();
  });
});
