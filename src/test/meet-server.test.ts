// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { handleSync } from '../../server/sync/handler';
import { handleMeet, meetUrlOf, seal, toCalEvent, unseal, type MeetEnv } from '../../server/meet/handler';
import type { Db } from '../../server/sync/db';

let db: Db;
let clock = 1_700_000_000_000;
const calls: { url: string; init?: RequestInit }[] = [];
let googleEvents: unknown[] = [];
let workerStatus: Record<string, unknown> = {};
let workerJoin: { status: number; body: unknown } | null = null;

const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  calls.push({ url, init });
  const j = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json' } });
  if (url === 'https://oauth2.googleapis.com/token') {
    const b = new URLSearchParams(String(init?.body));
    if (b.get('grant_type') === 'authorization_code') {
      const idt = `x.${Buffer.from(JSON.stringify({ email: 'me@gmail.test' })).toString('base64url')}.y`;
      return j({ access_token: 'at1', refresh_token: 'rt-secret', id_token: idt, scope: 'openid email https://www.googleapis.com/auth/calendar.events.readonly' });
    }
    if (b.get('refresh_token') === 'rt-secret') return j({ access_token: 'at2' });
    return j({ error: 'invalid_grant' }, 400);
  }
  if (url.startsWith('https://oauth2.googleapis.com/revoke')) return j({});
  if (url.startsWith('https://www.googleapis.com/calendar/v3/')) return j({ items: googleEvents });
  if (url === 'https://worker.test/kimnotes/health') return init?.headers ? j({ detail: 'no auth on health' }, 400) : j({ status: 'ok' });
  if (url === 'https://worker.test/kimnotes/api/meet-bot/join') return workerJoin ? j(workerJoin.body, workerJoin.status) : j({ status: 'ok', job_id: 'abcdef0123' });
  const st = url.match(/^https:\/\/worker\.test\/kimnotes\/api\/meet-bot\/status\/(\w+)$/);
  if (st) return workerStatus[st[1]] ? j(workerStatus[st[1]]) : j({ detail: 'nf' }, 404);
  if (url.startsWith('https://worker.test/kimnotes/api/meet-bot/stop/')) return j({ status: 'ok' });
  return j({}, 404);
}) as typeof fetch;

const env: MeetEnv = {
  google: { clientId: 'cid', clientSecret: 'csecret' },
  worker: { url: 'https://worker.test/kimnotes/', token: 'wtoken' },
  fetch: fakeFetch,
  now: () => clock,
};

beforeAll(async () => {
  const pg = new PGlite();
  db = { query: async <T,>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows };
});

class Client {
  cookie = '';
  async raw(method: string, op: string, body?: unknown, qs = '', e: MeetEnv = env) {
    const headers: Record<string, string> = { 'content-type': 'application/json', cookie: this.cookie };
    if (method === 'POST') headers['x-kim-sync'] = '1';
    return handleMeet(new Request(`http://x/api/calendar?op=${op}${qs}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), db, e);
  }
  async call(method: string, op: string, body?: unknown, qs = '', e: MeetEnv = env) {
    const r = await this.raw(method, op, body, qs, e);
    return { status: r.status, body: await r.json() };
  }
  async signup(email: string) {
    const r = await handleSync(
      new Request('http://x/api/sync?op=signup', { method: 'POST', headers: { 'x-kim-sync': '1', 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'correct horse' }) }),
      db,
      { secure: false },
    );
    this.cookie = r.headers.get('set-cookie')!.split(';')[0];
    return this;
  }
}

async function connect(c: Client) {
  const r = await c.raw('GET', 'connect');
  expect(r.status).toBe(302);
  const loc = new URL(r.headers.get('location')!);
  expect(loc.host).toBe('accounts.google.com');
  expect(loc.searchParams.get('scope')).toContain('calendar.events.readonly');
  expect(loc.searchParams.get('access_type')).toBe('offline');
  expect(loc.searchParams.get('redirect_uri')).toBe('http://x/api/calendar?op=callback');
  return loc.searchParams.get('state')!;
}

describe('calendar + meeting bot server', () => {
  it('seals refresh tokens and reads Meet links from events', () => {
    const s = seal('hello', 'k1');
    expect(s).not.toContain('hello');
    expect(unseal(s, 'k1')).toBe('hello');
    expect(unseal(s, 'k2')).toBeNull();
    expect(meetUrlOf({ hangoutLink: 'https://meet.google.com/abc-defg-hij' })).toBe('https://meet.google.com/abc-defg-hij');
    expect(meetUrlOf({ description: 'Vào họp: https://meet.google.com/xyz-abcd-efg?authuser=0' })).toBe('https://meet.google.com/xyz-abcd-efg');
    expect(meetUrlOf({ location: 'Phòng 3' })).toBeNull();
    expect(toCalEvent({ id: 'a', status: 'cancelled', start: { dateTime: '2026-01-01T10:00:00Z' } })).toBeNull();
    expect(toCalEvent({ id: 'b', summary: 'Nghỉ', start: { date: '2026-01-02' }, end: { date: '2026-01-03' } })?.allDay).toBe(true);
  });

  it('reports what is configured and hides everything when nothing is', async () => {
    const c = await new Client().signup('cal1@kim.test');
    expect((await c.call('GET', 'status')).body).toEqual({ calendar: true, bot: true, connected: false, googleEmail: null });
    const bare = { now: env.now, fetch: fakeFetch };
    expect((await c.call('GET', 'status', undefined, '', bare)).body).toMatchObject({ calendar: false, bot: false });
    expect((await c.call('GET', 'events', undefined, '', bare)).status).toBe(503);
    expect((await c.call('POST', 'bot-join', { meetUrl: 'https://meet.google.com/abc-defg-hij' }, '', bare)).body.code).toBe('bot_not_configured');
    expect((await new Client().call('GET', 'events')).status).toBe(401);
    const r = await handleMeet(new Request('http://x/api/calendar?op=bot-join', { method: 'POST', headers: { cookie: c.cookie }, body: '{}' }), db, env);
    expect(r.status).toBe(403);
  });

  it('connects Google, lists events with a fresh access token, and disconnects', async () => {
    const c = await new Client().signup('cal2@kim.test');
    const other = await new Client().signup('cal3@kim.test');
    const state = await connect(c);

    // a state issued to one account cannot be redeemed by another
    const stolen = await other.raw('GET', 'callback', undefined, `&state=${state}&code=zzz`);
    expect(stolen.headers.get('location')).toBe('/#/calendar?google=expired');
    const state2 = await connect(c);
    clock += 11 * 60_000;
    expect((await c.raw('GET', 'callback', undefined, `&state=${state2}&code=zzz`)).headers.get('location')).toBe('/#/calendar?google=expired');

    const state3 = await connect(c);
    const cb = await c.raw('GET', 'callback', undefined, `&state=${state3}&code=good`);
    expect(cb.headers.get('location')).toBe('/#/calendar?google=connected');
    expect((await c.call('GET', 'status')).body).toMatchObject({ connected: true, googleEmail: 'me@gmail.test' });
    const stored = await db.query<{ refresh: string }>(`select refresh from kim_google`);
    expect(JSON.stringify(stored)).not.toContain('rt-secret');
    expect((await other.call('GET', 'events')).body.code).toBe('google_not_connected');

    googleEvents = [
      { id: 'e1', summary: 'Họp sprint', hangoutLink: 'https://meet.google.com/abc-defg-hij', start: { dateTime: '2026-01-05T02:00:00Z' }, end: { dateTime: '2026-01-05T03:00:00Z' }, attendees: [{}, {}] },
      { id: 'e2', status: 'cancelled', start: { dateTime: '2026-01-05T02:00:00Z' } },
    ];
    calls.length = 0;
    const ev = await c.call('GET', 'events', undefined, `&from=${clock}&to=${clock + 86400_000}`);
    expect(ev.status).toBe(200);
    expect(ev.body.events).toHaveLength(1);
    expect(ev.body.events[0]).toMatchObject({ id: 'e1', title: 'Họp sprint', meetUrl: 'https://meet.google.com/abc-defg-hij', attendees: 2, allDay: false });
    const gcal = calls.find((x) => x.url.includes('/calendar/v3/'))!;
    expect((gcal.init?.headers as Record<string, string>).authorization).toBe('Bearer at2');

    expect((await c.call('POST', 'disconnect', {})).status).toBe(200);
    expect(calls.some((x) => x.url.startsWith('https://oauth2.googleapis.com/revoke'))).toBe(true);
    expect((await c.call('GET', 'status')).body.connected).toBe(false);
  });

  it('sends the bot, follows the job and hands the minutes to one device only', async () => {
    const c = await new Client().signup('bot1@kim.test');
    const other = await new Client().signup('bot2@kim.test');
    expect((await c.call('POST', 'bot-join', { meetUrl: 'https://zoom.us/j/1' })).body.code).toBe('bad_meet_url');

    calls.length = 0;
    const j = await c.call('POST', 'bot-join', { meetUrl: 'Link: https://meet.google.com/abc-defg-hij', title: 'Họp sprint', eventId: 'e1', consent: true });
    expect(j.body).toEqual({ jobId: 'abcdef0123' });
    const join = calls.find((x) => x.url.endsWith('/join'))!;
    expect(join.url).toBe('https://worker.test/kimnotes/api/meet-bot/join');
    expect((join.init?.headers as Record<string, string>).authorization).toBe('Bearer wtoken');
    expect(JSON.parse(String(join.init?.body))).toEqual({ meet_url: 'https://meet.google.com/abc-defg-hij', title: 'Họp sprint', recording_consent: true });

    workerStatus.abcdef0123 = { status: 'recording', message: 'Đang ghi âm', elapsed_sec: 42.4, participants: ['An', 'Bình', 7] };
    let list = await c.call('GET', 'bot-list');
    expect(list.body.meetings[0]).toMatchObject({ jobId: 'abcdef0123', status: 'recording', ready: false, eventId: 'e1', elapsedSec: 42, participants: ['An', 'Bình'] });
    const st = calls.find((x) => x.url.includes('/status/'))!;
    expect(st.url).toBe('https://worker.test/kimnotes/api/meet-bot/status/abcdef0123');
    expect((st.init?.headers as Record<string, string>).authorization).toBe('Bearer wtoken');
    expect((await other.call('GET', 'bot-list')).body.meetings).toEqual([]);
    expect((await other.call('POST', 'bot-stop', { jobId: 'abcdef0123' })).status).toBe(404);
    expect((await c.call('POST', 'bot-claim', { jobId: 'abcdef0123' })).status).toBe(409);

    const result = { title: 'Họp sprint', duration_sec: 600, participants: ['An'], transcript: [{ start: 2.4, end: 5.1, t: 2, speaker: 'An', text: 'Xin chào' }], summary: 'Tóm tắt', key_points: ['Chốt ngày'] };
    workerStatus.abcdef0123 = { status: 'done', message: 'Xong', result };
    list = await c.call('GET', 'bot-list');
    expect(list.body.meetings[0]).toMatchObject({ status: 'done', ready: true });
    expect(list.body.meetings[0].result).toBeUndefined();

    expect((await other.call('POST', 'bot-claim', { jobId: 'abcdef0123' })).status).toBe(409);
    const claim = await c.call('POST', 'bot-claim', { jobId: 'abcdef0123' });
    expect(claim.body.result).toEqual(result);
    expect((await c.call('POST', 'bot-claim', { jobId: 'abcdef0123' })).status).toBe(409);
    expect((await c.call('GET', 'bot-list')).body.meetings[0]).toMatchObject({ ready: false, imported: true });

    expect((await c.call('POST', 'bot-dismiss', { jobId: 'abcdef0123' })).status).toBe(200);
    expect((await c.call('GET', 'bot-list')).body.meetings).toEqual([]);
  });

  it('limits active bots per account and marks jobs the worker lost', async () => {
    const c = await new Client().signup('bot3@kim.test');
    const ids = ['1111111111', '2222222222', '3333333333', '4444444444'];
    let i = 0;
    const f = (async (u: RequestInfo | URL, init?: RequestInit) =>
      String(u).endsWith('/join') ? new Response(JSON.stringify({ job_id: ids[i++] })) : fakeFetch(u, init)) as typeof fetch;
    const e = { ...env, fetch: f };
    for (let k = 0; k < 3; k++) expect((await c.call('POST', 'bot-join', { meetUrl: 'https://meet.google.com/abc-defg-hij', consent: true }, '', e)).status).toBe(200);
    expect((await c.call('POST', 'bot-join', { meetUrl: 'https://meet.google.com/abc-defg-hij', consent: true }, '', e)).body.code).toBe('bot_too_many');
    const list = await c.call('GET', 'bot-list', undefined, '', e);
    expect(list.body.meetings.map((m: { status: string }) => m.status)).toEqual(['gone', 'gone', 'gone']);
    expect((await c.call('POST', 'bot-join', { meetUrl: 'https://meet.google.com/abc-defg-hij', consent: true }, '', e)).status).toBe(200);
  });

  it('asks for consent, maps worker errors, never sends the token to /health', async () => {
    const c = await new Client().signup('bot4@kim.test');
    const url = 'https://meet.google.com/abc-defg-hij';
    calls.length = 0;
    expect((await c.call('POST', 'bot-join', { meetUrl: url })).body.code).toBe('consent_required');
    expect((await c.call('POST', 'bot-join', { meetUrl: url, consent: 'yes' })).body.code).toBe('consent_required');
    expect(calls.filter((x) => x.url.includes('/join'))).toHaveLength(0);

    for (const [status, code] of [[409, 'bot_busy'], [503, 'bot_no_space'], [401, 'bot_auth'], [422, 'bot_bad_input'], [500, 'bot_error']] as const) {
      workerJoin = { status, body: { detail: 'x' } };
      expect((await c.call('POST', 'bot-join', { meetUrl: url, consent: true })).body.code).toBe(code);
    }
    // an odd job id is refused instead of being put into a URL path
    workerJoin = { status: 200, body: { status: 'ok', job_id: '../../x' } };
    expect((await c.call('POST', 'bot-join', { meetUrl: url, consent: true })).body.code).toBe('bot_error');
    workerJoin = null;
    expect((await c.call('GET', 'bot-list')).body.meetings).toEqual([]);

    // no title: the field is left out
    calls.length = 0;
    await c.call('POST', 'bot-join', { meetUrl: url, consent: true });
    expect(JSON.parse(String(calls.find((x) => x.url.endsWith('/join'))!.init?.body))).toEqual({ meet_url: url, recording_consent: true });

    expect((await c.call('GET', 'bot-health')).body).toEqual({ ok: true });
    expect((await new Client().call('GET', 'bot-health')).status).toBe(401);
  });

  it('a job that failed while summarising still hands over its transcript once', async () => {
    const c = await new Client().signup('bot5@kim.test');
    const ids = ['5555555555', '6666666666'];
    let i = 0;
    const f = (async (u: RequestInfo | URL, init?: RequestInit) =>
      String(u).endsWith('/join') ? new Response(JSON.stringify({ status: 'ok', job_id: ids[i++] })) : fakeFetch(u, init)) as typeof fetch;
    const e = { ...env, fetch: f };
    await c.call('POST', 'bot-join', { meetUrl: 'https://meet.google.com/abc-defg-hij', consent: true }, '', e);
    await c.call('POST', 'bot-join', { meetUrl: 'https://meet.google.com/abc-defg-hij', consent: true }, '', e);
    const partial = { participants: ['An'], transcript: [{ start: 1, end: 2, t: 1, speaker: 'An', text: 'Chào' }], summary: '', key_points: [] };
    workerStatus['5555555555'] = { status: 'error', message: 'summarizing_failed: RuntimeError', result: partial };
    workerStatus['6666666666'] = { status: 'error', message: 'recording_failed: RuntimeError' };
    const list = (await c.call('GET', 'bot-list', undefined, '', e)).body.meetings as { jobId: string; status: string; ready: boolean }[];
    expect(list.find((m) => m.jobId === '5555555555')).toMatchObject({ status: 'error', ready: true });
    expect(list.find((m) => m.jobId === '6666666666')).toMatchObject({ status: 'error', ready: false });
    expect((await c.call('POST', 'bot-claim', { jobId: '6666666666' })).status).toBe(409);
    const claim = await c.call('POST', 'bot-claim', { jobId: '5555555555' });
    expect(claim.body.result).toEqual(partial);
    expect((await c.call('POST', 'bot-claim', { jobId: '5555555555' })).status).toBe(409);
  });

  it('refreshes a failed job from the worker with the same job id, never rejoining', async () => {
    const c = await new Client().signup('bot6@kim.test');
    const other = await new Client().signup('bot7@kim.test');
    const id = 'fcf9003f18b6437ba347163ecad3ef5c';
    const f = (async (u: RequestInfo | URL, init?: RequestInit) =>
      String(u).endsWith('/join') ? new Response(JSON.stringify({ status: 'ok', job_id: id })) : fakeFetch(u, init)) as typeof fetch;
    const e = { ...env, fetch: f };
    await c.call('POST', 'bot-join', { meetUrl: 'https://meet.google.com/abc-defg-hij', title: 'Họp nhóm', consent: true }, '', e);
    workerStatus[id] = { status: 'error', message: 'summarizing_failed: RuntimeError' };
    expect((await c.call('GET', 'bot-list', undefined, '', e)).body.meetings[0]).toMatchObject({ jobId: id, status: 'error', ready: false });

    // not failed yet / someone else's job: refused
    expect((await other.call('POST', 'bot-refresh', { jobId: id }, '', e)).status).toBe(404);

    // still failing: the new message is shown, and it can be refreshed again
    calls.length = 0;
    workerStatus[id] = { status: 'error', message: 'summarizing_failed: rate limit' };
    let r = await c.call('POST', 'bot-refresh', { jobId: id }, '', e);
    expect(r.body.meeting).toMatchObject({ status: 'error', message: 'summarizing_failed: rate limit', ready: false });
    expect(calls.map((x) => x.url)).toEqual([`https://worker.test/kimnotes/api/meet-bot/status/${id}`]);
    expect((calls[0].init?.headers as Record<string, string>).authorization).toBe('Bearer wtoken');

    // the worker can't be reached: a clear error, the cached state stays
    const down = { ...env, fetch: (async () => new Response('{"detail":"x"}', { status: 500 })) as unknown as typeof fetch };
    expect((await c.call('POST', 'bot-refresh', { jobId: id }, '', down)).body.code).toBe('bot_error');

    // done: the cached error is replaced by the result, handed over once
    const result = { title: 'Họp nhóm', duration_sec: 60, participants: ['An', 'Bình'], transcript: [{ start: 2.4, end: 5.1, t: 2, speaker: 'An', text: 'Thứ Sáu mình họp lại nhé.' }], summary: 'An đề xuất họp lại vào thứ Sáu.', key_points: ['Lịch họp thứ Sáu'] };
    calls.length = 0;
    workerStatus[id] = { status: 'done', message: 'Hoàn tất', result };
    r = await c.call('POST', 'bot-refresh', { jobId: id }, '', e);
    expect(r.body.meeting).toMatchObject({ jobId: id, status: 'done', ready: true });
    expect(calls.some((x) => x.url.includes('/join'))).toBe(false);
    expect((await c.call('POST', 'bot-claim', { jobId: id })).body.result).toEqual(result);
    expect((await c.call('POST', 'bot-refresh', { jobId: id }, '', e)).body.code).toBe('bot_not_failed');
  });

  it('after partial minutes were saved, a later full result is handed over again', async () => {
    const c = await new Client().signup('bot8@kim.test');
    const id = '7777777777';
    const f = (async (u: RequestInfo | URL, init?: RequestInit) =>
      String(u).endsWith('/join') ? new Response(JSON.stringify({ status: 'ok', job_id: id })) : fakeFetch(u, init)) as typeof fetch;
    const e = { ...env, fetch: f };
    await c.call('POST', 'bot-join', { meetUrl: 'https://meet.google.com/abc-defg-hij', consent: true }, '', e);
    workerStatus[id] = { status: 'error', message: 'summarizing_failed', result: { transcript: [{ start: 0, text: 'a' }] } };
    await c.call('GET', 'bot-list', undefined, '', e);
    expect((await c.call('POST', 'bot-claim', { jobId: id })).status).toBe(200);
    workerStatus[id] = { status: 'done', result: { transcript: [{ start: 0, text: 'a' }], summary: 'Đủ' } };
    expect((await c.call('POST', 'bot-refresh', { jobId: id }, '', e)).body.meeting).toMatchObject({ status: 'done', ready: true, imported: false });
    expect((await c.call('POST', 'bot-claim', { jobId: id })).body.result.summary).toBe('Đủ');
  });

  it('recovers a job by id: hidden rows come back, unknown long ids are adopted, other accounts are refused', async () => {
    const a = await new Client().signup('rec1@kim.test');
    const b = await new Client().signup('rec2@kim.test');
    const id = 'aaaa9003f18b6437ba347163ecad3ef5';
    const result = { title: 'Họp nhóm', transcript: [{ start: 2.4, t: 2, speaker: 'An', text: 'Chào' }], summary: 'Tóm tắt', key_points: ['Ý'] };

    // never tracked (e.g. removed before soft-delete existed): adopted by whoever has the id
    calls.length = 0;
    workerStatus[id] = { status: 'done', result };
    const r = await a.call('POST', 'bot-recover', { jobId: ` ${id} ` });
    expect(r.body.meeting).toMatchObject({ jobId: id, title: 'Họp nhóm', status: 'done', ready: true });
    expect(calls.some((x) => x.url.includes('/join'))).toBe(false);
    // now owned: the other account can't take, see or refresh it
    expect((await b.call('POST', 'bot-recover', { jobId: id })).status).toBe(404);
    expect((await b.call('POST', 'bot-refresh', { jobId: id })).status).toBe(404);
    expect((await a.call('POST', 'bot-claim', { jobId: id })).body.result).toEqual(result);

    // "remove from list" hides; recovering brings the same row back
    await a.call('POST', 'bot-dismiss', { jobId: id });
    expect((await a.call('GET', 'bot-list')).body.meetings.find((m: { jobId: string }) => m.jobId === id)).toBeUndefined();
    expect((await b.call('POST', 'bot-recover', { jobId: id })).status).toBe(404);
    expect((await a.call('POST', 'bot-recover', { jobId: id })).body.meeting).toMatchObject({ jobId: id, imported: true });
    expect((await a.call('GET', 'bot-list')).body.meetings.find((m: { jobId: string }) => m.jobId === id)).toBeTruthy();

    // short (guessable) unknown ids and ids the worker doesn't know are refused
    expect((await a.call('POST', 'bot-recover', { jobId: '1234567890' })).status).toBe(404);
    expect((await a.call('POST', 'bot-recover', { jobId: 'bbbb9003f18b6437ba347163ecad3ef5' })).status).toBe(404);
    expect((await a.call('POST', 'bot-recover', { jobId: '../x' })).body.code).toBe('bad_job_id');
  });
});
