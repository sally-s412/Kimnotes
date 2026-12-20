// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { GET, POST } from '../../api/kim';

const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request('http://x/api/kim', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }));
const env = process.env;
afterEach(() => {
  delete env.ANTHROPIC_API_KEY;
  delete env.KIM_ACCESS_CODE;
  delete env.GEMINI_API_KEY;
});

describe('/api/kim', () => {
  it('reports whether it is configured, never the key', async () => {
    expect(await GET().json()).toEqual({ configured: false, needsCode: false });
    env.ANTHROPIC_API_KEY = 'sk-test-secret';
    env.KIM_ACCESS_CODE = 'abc';
    const r = GET();
    const text = await r.text();
    expect(JSON.parse(text)).toEqual({ configured: true, needsCode: true, provider: 'anthropic' });
    expect(text).not.toContain('sk-test');
  });
  it('refuses without a key, with a wrong code, and with bad input (before calling the API)', async () => {
    expect((await post({ task: 'summary' })).status).toBe(503);
    env.ANTHROPIC_API_KEY = 'sk-test-secret';
    env.KIM_ACCESS_CODE = 'abc';
    expect((await post({ task: 'summary' })).status).toBe(401);
    expect((await post({ task: 'summary' }, { 'x-kim-code': 'abd' })).status).toBe(401);
    expect((await post('{not json', { 'x-kim-code': 'abc' })).status).toBe(400);
    const bad = await post({ task: 'nope' }, { 'x-kim-code': 'abc' });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ code: 'bad_request' });
  });
  it('prefers the free Gemini key when it is set', async () => {
    env.ANTHROPIC_API_KEY = 'sk-test-secret';
    env.GEMINI_API_KEY = 'AIza-test-secret';
    const text = await GET().text();
    expect(JSON.parse(text)).toEqual({ configured: true, needsCode: false, provider: 'gemini' });
    expect(text).not.toContain('AIza');
  });
});
