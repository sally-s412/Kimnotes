/**
 * Vercel function for sync, sharing and version history: /api/sync?op=…
 *
 * Environment:
 *   DATABASE_URL (or POSTGRES_URL)  Postgres connection string; set automatically when a Neon
 *                                   database is connected to the project from the Vercel Marketplace.
 *   KIM_SIGNUP_CODE                 optional: only people who know this code can create accounts.
 */
import { handleSync } from '../server/sync/handler.js';
import { neonDb, type Db } from '../server/sync/db.js';

export const config = { maxDuration: 30 };

let dbp: Promise<Db> | null = null;

async function run(request: Request) {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    if (new URL(request.url).searchParams.get('op') === 'status') return Response.json({ ok: false, configured: false }, { headers: { 'cache-control': 'no-store' } });
    return Response.json({ code: 'not_configured' }, { status: 503 });
  }
  dbp ??= neonDb(url);
  return handleSync(request, await dbp, { signupCode: process.env.KIM_SIGNUP_CODE || undefined, secure: new URL(request.url).protocol === 'https:' });
}

export const GET = run;
export const POST = run;
