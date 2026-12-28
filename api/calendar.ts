/**
 * Vercel function for Google Calendar and the meeting bot: /api/calendar?op=…
 *
 * Environment:
 *   DATABASE_URL (or POSTGRES_URL)        the same Postgres as /api/sync (accounts live there).
 *   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET  an OAuth "Web application" client from Google Cloud,
 *                                         with redirect URI https://<your-domain>/api/calendar?op=callback.
 *   ADOLF_WORKER_URL, ADOLF_WORKER_TOKEN  the Adolf KimKim meeting worker: base URL (a path prefix
 *                                         such as …/kimnotes is kept) and its Bearer token. Paths
 *                                         used: /health, /api/meet-bot/join|status/{id}|stop/{id}.
 * Without the Google pair the calendar stays hidden; without the worker pair the bot button does.
 */
import { handleMeet, type MeetEnv } from '../server/meet/handler.js';
import { neonDb, type Db } from '../server/sync/db.js';

export const config = { maxDuration: 30 };

let dbp: Promise<Db> | null = null;

export function meetEnvFromProcess(): MeetEnv {
  const e = process.env;
  return {
    google: e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET ? { clientId: e.GOOGLE_CLIENT_ID, clientSecret: e.GOOGLE_CLIENT_SECRET, redirectUri: e.GOOGLE_REDIRECT_URI || undefined } : undefined,
    worker: e.ADOLF_WORKER_URL && e.ADOLF_WORKER_TOKEN ? { url: e.ADOLF_WORKER_URL, token: e.ADOLF_WORKER_TOKEN } : undefined,
  };
}

async function run(request: Request) {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    if (new URL(request.url).searchParams.get('op') === 'status') return Response.json({ calendar: false, bot: false, connected: false }, { headers: { 'cache-control': 'no-store' } });
    return Response.json({ code: 'not_configured' }, { status: 503 });
  }
  dbp ??= neonDb(url);
  return handleMeet(request, await dbp, meetEnvFromProcess());
}

export const GET = run;
export const POST = run;
