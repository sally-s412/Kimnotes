/**
 * Full-stack local server: the built app (dist/) plus /api/sync, /api/kim and /api/calendar, with an
 * embedded Postgres (PGlite) instead of Neon. For trying sync between browsers on one
 * machine and for the end-to-end tests. Not for production: deploy to Vercel instead.
 *
 *   npm run build && npm run local            # data kept in .kimdata/
 *   npx tsx server/local.ts --port 4174 --memory   # throwaway database
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { handleSync } from './sync/handler.js';
import type { Db } from './sync/db.js';
import * as kim from '../api/kim.js';
import { handleMeet } from './meet/handler.js';
import { meetEnvFromProcess } from '../api/calendar.js';

const args = process.argv.slice(2);
const port = Number(args[args.indexOf('--port') + 1]) || 4174;
const memory = args.includes('--memory');
const root = resolve('dist');
if (!existsSync(join(root, 'index.html'))) {
  console.error('dist/ is missing: run `npm run build` first.');
  process.exit(1);
}

const pg = memory ? new PGlite() : new PGlite(resolve('.kimdata'));
const db: Db = { query: async <T,>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows };

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
};

async function toRequest(req: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks);
  return new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers, body });
}

async function send(res: ServerResponse, r: Response) {
  const headers: Record<string, string | string[]> = {};
  r.headers.forEach((v, k) => (headers[k] = v));
  const cookies = r.headers.getSetCookie?.();
  if (cookies?.length) headers['set-cookie'] = cookies;
  res.writeHead(r.status, headers);
  res.end(Buffer.from(await r.arrayBuffer()));
}

createServer(async (req, res) => {
  try {
    const path = (req.url ?? '/').split('?')[0];
    if (path === '/api/sync') return send(res, await handleSync(await toRequest(req), db, { secure: false, signupCode: process.env.KIM_SIGNUP_CODE }));
    if (path === '/api/kim') {
      const r = await toRequest(req);
      return send(res, req.method === 'POST' ? await kim.POST(r) : kim.GET());
    }
    if (path === '/api/calendar') return send(res, await handleMeet(await toRequest(req), db, meetEnvFromProcess()));
    if (path.startsWith('/api/')) return send(res, Response.json({ code: 'unknown' }, { status: 404 }));
    let file = normalize(join(root, decodeURIComponent(path)));
    if (!file.startsWith(root)) return send(res, new Response('forbidden', { status: 403 }));
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(port, () => console.log(`KimNotes local server: http://localhost:${port}${memory ? ' (temporary database)' : ''}`));
