// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { handleSync } from '../../server/sync/handler';
import type { Db } from '../../server/sync/db';

let db: Db;
let clock = 1_000_000;
const env = { secure: false, now: () => clock };

beforeAll(async () => {
  const pg = new PGlite();
  db = { query: async <T,>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows };
});

class Client {
  cookie = '';
  async call(method: string, op: string, body?: unknown, qs = '') {
    const headers: Record<string, string> = { 'content-type': 'application/json', cookie: this.cookie };
    if (method === 'POST') headers['x-kim-sync'] = '1';
    const r = await handleSync(new Request(`http://x/api/sync?op=${op}${qs}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), db, env);
    const sc = r.headers.get('set-cookie');
    if (sc) this.cookie = sc.split(';')[0];
    return { status: r.status, body: await r.json() };
  }
  post = (op: string, body: unknown) => this.call('POST', op, body);
  get = (op: string, qs = '') => this.call('GET', op, undefined, qs);
}

async function account(email: string) {
  const c = new Client();
  const r = await c.post('signup', { email, password: 'correct horse' });
  expect(r.status).toBe(200);
  return c;
}
const nb = (id: string, extra: Record<string, unknown> = {}) => ({ kind: 'notebook', id, baseRev: 0, data: { id, title: 'Sổ ' + id, pageOrder: [], folderId: null, ...extra } });
const page = (id: string, notebookId: string, baseRev = 0, text = '') => ({ kind: 'page', id, baseRev, data: { id, notebookId, objects: [{ text }] } });

describe('sync server: accounts', () => {
  it('signs up, signs in, rejects bad passwords and locks after repeated failures', async () => {
    const a = new Client();
    expect((await a.post('signup', { email: 'x@y', password: '12345678' })).body.code).toBe('bad_email');
    expect((await a.post('signup', { email: 'acc@kim.test', password: 'short' })).body.code).toBe('weak_password');
    expect((await a.post('signup', { email: 'Acc@Kim.test', password: 'long enough' })).status).toBe(200);
    expect((await a.get('status')).body.user).toEqual({ email: 'acc@kim.test' });
    expect((await new Client().post('signup', { email: 'acc@kim.test', password: 'another one' })).body.code).toBe('email_taken');

    const b = new Client();
    for (let i = 0; i < 4; i++) expect((await b.post('login', { email: 'acc@kim.test', password: 'wrong pass' })).body.code).toBe('bad_login');
    expect((await b.post('login', { email: 'acc@kim.test', password: 'wrong pass' })).status).toBe(429);
    expect((await b.post('login', { email: 'acc@kim.test', password: 'long enough' })).body.code).toBe('locked');
    expect((await new Client().post('login', { email: 'nobody@kim.test', password: 'whatever1' })).body.code).toBe('bad_login');

    await a.post('logout', {});
    expect((await a.get('status')).body.user).toBeNull();
    expect((await a.get('changes', '&since=0')).status).toBe(401);
  });

  it('requires the CSRF header on writes and the signup code when set', async () => {
    const r = await handleSync(new Request('http://x/api/sync?op=signup', { method: 'POST', body: '{}' }), db, env);
    expect(r.status).toBe(403);
    const coded = { ...env, signupCode: 'mã-mời' };
    const req = (code?: string) => new Request('http://x/api/sync?op=signup', { method: 'POST', headers: { 'x-kim-sync': '1' }, body: JSON.stringify({ email: `c${code}@kim.test`, password: '12345678', code }) });
    expect((await handleSync(req('sai'), db, coded)).status).toBe(403);
    expect((await handleSync(req('mã-mời'), db, coded)).status).toBe(200);
  });
});

describe('sync server: push and pull', () => {
  it('stores items, bumps revs and reports conflicts with the server copy', async () => {
    const a = await account('owner1@kim.test');
    const r = await a.post('push', { items: [page('p1', 'n1'), nb('n1')] });
    // notebooks are written before their pages, whatever the order sent
    expect(r.body.results.map((x: { ok?: boolean }) => x.ok)).toEqual([true, true]);
    const pull = await a.get('changes', '&since=0');
    expect(pull.body.items.map((i: { id: string }) => i.id)).toEqual(['n1', 'p1']);
    const cursor = pull.body.cursor;

    expect((await a.post('push', { items: [page('p1', 'n1', 1, 'v2')] })).body.results[0]).toMatchObject({ ok: true, rev: 2 });
    const stale = (await a.post('push', { items: [page('p1', 'n1', 1, 'other device')] })).body.results[0];
    expect(stale.conflict).toBe(true);
    expect(stale.server.rev).toBe(2);
    expect(stale.server.data.objects[0].text).toBe('v2');

    const next = await a.get('changes', `&since=${cursor}`);
    expect(next.body.items.map((i: { id: string; rev: number }) => [i.id, i.rev])).toEqual([['p1', 2]]);
  });

  it('refuses pages for notebooks that do not exist or belong to someone else', async () => {
    const a = await account('owner2@kim.test');
    const b = await account('stranger2@kim.test');
    expect((await a.post('push', { items: [page('p-x', 'nope')] })).body.results[0].error).toBe('missing_notebook');
    await a.post('push', { items: [nb('n2'), page('p2', 'n2')] });
    expect((await b.post('push', { items: [page('p2b', 'n2')] })).body.results[0].error).toBe('forbidden');
    expect((await b.post('push', { items: [page('p2', 'n2', 1, 'hijack')] })).body.results[0].error).toBe('forbidden');
    expect((await b.post('push', { items: [{ ...nb('n2'), baseRev: 1 }] })).body.results[0].error).toBe('forbidden');
    expect((await b.get('changes', '&since=0')).body.items).toEqual([]);
    expect((await b.get('changes', '&since=0&notebook=n2')).status).toBe(403);
  });

  it('cascades a notebook delete to its pages', async () => {
    const a = await account('owner3@kim.test');
    await a.post('push', { items: [nb('n3'), page('p3', 'n3')] });
    const c = (await a.get('changes', '&since=0')).body.cursor;
    expect((await a.post('push', { items: [{ kind: 'notebook', id: 'n3', baseRev: 1, deleted: true }] })).body.results[0].ok).toBe(true);
    const items = (await a.get('changes', `&since=${c}`)).body.items;
    expect(items.map((i: { id: string; deleted: boolean; data: unknown }) => [i.id, i.deleted, i.data])).toEqual([
      ['n3', true, null],
      ['p3', true, null],
    ]);
  });
});

describe('sync server: sharing', () => {
  it('lets an editor change pages and the page order, a viewer only read', async () => {
    const owner = await account('owner4@kim.test');
    const ed = await account('editor4@kim.test');
    const vw = await account('viewer4@kim.test');
    await owner.post('push', { items: [nb('n4', { folderId: 'f-private', pinned: true }), page('p4', 'n4')] });
    expect((await ed.post('share', { notebookId: 'n4', email: 'editor4@kim.test', role: 'editor' })).status).toBe(403);
    expect((await owner.post('share', { notebookId: 'n4', email: 'EDITOR4@kim.test', role: 'editor' })).status).toBe(200);
    expect((await owner.post('share', { notebookId: 'n4', email: 'viewer4@kim.test', role: 'viewer' })).status).toBe(200);

    const edPull = (await ed.get('changes', '&since=0')).body;
    expect(edPull.shares).toEqual([expect.objectContaining({ notebookId: 'n4', role: 'editor', deleted: false, ownerEmail: 'owner4@kim.test' })]);
    expect(edPull.items.map((i: { id: string; mine: boolean }) => [i.id, i.mine])).toEqual([['n4', false], ['p4', false]]);

    expect((await ed.post('push', { items: [page('p4', 'n4', 1, 'edited'), page('p4b', 'n4')] })).body.results.every((x: { ok?: boolean }) => x.ok)).toBe(true);
    // editors change the title and page order, never the owner's own fields
    await ed.post('push', { items: [{ kind: 'notebook', id: 'n4', baseRev: 1, data: { id: 'n4', title: 'Đổi tên', pageOrder: ['p4', 'p4b'], folderId: 'f-editor', pinned: false } }] });
    const own = (await owner.get('changes', '&since=0')).body.items.find((i: { id: string }) => i.id === 'n4');
    expect(own.data).toMatchObject({ title: 'Đổi tên', pageOrder: ['p4', 'p4b'], folderId: 'f-private', pinned: true });
    expect((await ed.post('push', { items: [{ kind: 'notebook', id: 'n4', baseRev: 2, deleted: true }] })).body.results[0].error).toBe('forbidden');

    expect((await vw.post('push', { items: [page('p4', 'n4', 2, 'nope')] })).body.results[0].error).toBe('forbidden');
    expect((await vw.get('changes', '&since=0')).body.items.length).toBe(3);

    const list = (await owner.get('shares', '&notebook=n4')).body;
    expect(list).toMatchObject({ role: 'owner', owner: 'owner4@kim.test', hasLink: false });
    expect(list.members).toEqual([{ email: 'editor4@kim.test', role: 'editor' }, { email: 'viewer4@kim.test', role: 'viewer' }]);

    // removing access: the share event arrives, and the notebook's changes stop
    const c = (await vw.get('changes', '&since=0')).body.cursor;
    await owner.post('share', { notebookId: 'n4', email: 'viewer4@kim.test', remove: true });
    const after = (await vw.get('changes', `&since=${c}`)).body;
    expect(after.shares).toEqual([expect.objectContaining({ notebookId: 'n4', deleted: true })]);
    await owner.post('push', { items: [page('p4', 'n4', 2, 'secret')] });
    expect((await vw.get('changes', `&since=${after.cursor}`)).body.items).toEqual([]);
    expect((await vw.get('versions', '&page=p4')).status).toBe(403);
  });

  it('serves a read-only view link until it is revoked', async () => {
    const owner = await account('owner5@kim.test');
    await owner.post('push', { items: [nb('n5'), page('p5', 'n5'), page('p5b', 'n5')] });
    await owner.post('push', { items: [{ kind: 'notebook', id: 'n5', baseRev: 1, data: { id: 'n5', title: 'Công khai', pageOrder: ['p5b', 'p5'] } }] });
    const { token } = (await owner.post('link', { notebookId: 'n5' })).body;
    expect(token).toMatch(/^[\w-]{40,}$/);
    const anon = new Client();
    const v = (await anon.get('view', `&token=${token}`)).body;
    expect(v.notebook.title).toBe('Công khai');
    expect(v.pages.map((p: { id: string }) => p.id)).toEqual(['p5b', 'p5']);
    expect((await owner.get('shares', '&notebook=n5')).body.hasLink).toBe(true);
    await owner.post('link', { notebookId: 'n5', revoke: true });
    expect((await anon.get('view', `&token=${token}`)).status).toBe(404);
  });
});

describe('sync server: version history and assets', () => {
  it('keeps the replaced page state at most once per ten minutes', async () => {
    const a = await account('owner6@kim.test');
    await a.post('push', { items: [nb('n6'), page('p6', 'n6', 0, 'one')] });
    clock += 1000;
    await a.post('push', { items: [page('p6', 'n6', 1, 'two')] });
    clock += 1000;
    await a.post('push', { items: [page('p6', 'n6', 2, 'three')] });
    let vs = (await a.get('versions', '&page=p6')).body.versions;
    expect(vs.length).toBe(1);
    clock += 11 * 60_000;
    await a.post('push', { items: [page('p6', 'n6', 3, 'four')] });
    vs = (await a.get('versions', '&page=p6')).body.versions;
    expect(vs.map((v: { rev: number }) => v.rev)).toEqual([3, 1]);
    expect(vs[0].author).toBe('owner6@kim.test');
    const v = (await a.get('version', `&id=${vs[1].id}`)).body;
    expect(v.data.objects[0].text).toBe('one');
    expect((await (await account('other6@kim.test')).get('version', `&id=${vs[1].id}`)).status).toBe(404);
  });

  it('stores assets in chunks and serves them to people with access', async () => {
    const a = await account('owner7@kim.test');
    const b = await account('other7@kim.test');
    await a.post('push', { items: [nb('n7')] });
    const parts = ['aGVsbG8g', 'd29ybGQ='];
    const put = (idx: number) => a.post('asset-put', { id: 'as1', notebookId: 'n7', mime: 'image/png', size: 11, chunks: 2, idx, data: parts[idx] });
    expect((await put(0)).body.complete).toBe(false);
    expect((await a.post('asset-status', { ids: ['as1'], notebookId: 'n7' })).body.complete).toEqual([]);
    expect((await put(1)).body.complete).toBe(true);
    expect((await a.post('asset-status', { ids: ['as1', 'none'], notebookId: 'n7' })).body.complete).toEqual(['as1']);
    const got = (await a.get('asset', '&id=as1&idx=1')).body;
    expect(got).toEqual({ mime: 'image/png', size: 11, chunks: 2, data: 'd29ybGQ=' });
    expect((await b.get('asset', '&id=as1&idx=0')).status).toBe(404);
    expect((await a.post('asset-put', { id: 'as2', notebookId: 'n7', mime: 'x', size: 1, chunks: 1, idx: 0, data: 'not base64!' })).status).toBe(400);
    await a.post('share', { notebookId: 'n7', email: 'other7@kim.test', role: 'viewer' });
    expect((await b.get('asset', '&id=as1&idx=0')).body.data).toBe('aGVsbG8g');
  });

  it('deletes an account and everything it owns', async () => {
    const a = await account('gone8@kim.test');
    await a.post('push', { items: [nb('n8'), page('p8', 'n8')] });
    expect((await a.post('delete-account', { password: 'wrong one' })).status).toBe(401);
    expect((await a.post('delete-account', { password: 'correct horse' })).status).toBe(200);
    const again = new Client();
    expect((await again.post('login', { email: 'gone8@kim.test', password: 'correct horse' })).status).toBe(401);
    const rows = await db.query(`select id from kim_items where id in ('n8','p8')`);
    expect(rows).toEqual([]);
  });
});
