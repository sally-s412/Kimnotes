/**
 * Storage for sync. Production: Postgres (Neon over HTTP, set up from the Vercel
 * Marketplace, which provides DATABASE_URL). Tests and the local server: PGlite.
 * Every write is a single statement, so no interactive transactions are needed:
 * optimistic concurrency is an UPDATE … WHERE rev = $base.
 */
export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}

export async function neonDb(url: string): Promise<Db> {
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(url);
  return { query: async <T,>(text: string, params: unknown[] = []) => (await sql.query(text, params)) as T[] };
}

export const SCHEMA = [
  `create sequence if not exists kim_seq`,
  `create table if not exists kim_users (
     id text primary key,
     email text unique not null,
     pw text not null,
     created_at bigint not null,
     fails int not null default 0,
     locked_until bigint not null default 0
   )`,
  `create table if not exists kim_sessions (
     token text primary key,
     user_id text not null references kim_users(id) on delete cascade,
     created_at bigint not null,
     expires_at bigint not null
   )`,
  `create table if not exists kim_items (
     kind text not null,
     id text not null,
     owner_id text not null,
     notebook_id text,
     data jsonb,
     rev int not null,
     seq bigint not null,
     deleted boolean not null default false,
     updated_at bigint not null,
     updated_by text,
     primary key (kind, id)
   )`,
  `create index if not exists kim_items_owner_seq on kim_items (owner_id, seq)`,
  `create index if not exists kim_items_nb_seq on kim_items (notebook_id, seq)`,
  `create table if not exists kim_shares (
     notebook_id text not null,
     email text not null,
     role text not null,
     seq bigint not null,
     deleted boolean not null default false,
     created_at bigint not null,
     primary key (notebook_id, email)
   )`,
  `create index if not exists kim_shares_email on kim_shares (email, seq)`,
  `create table if not exists kim_links (
     token text primary key,
     notebook_id text not null,
     created_at bigint not null,
     revoked boolean not null default false
   )`,
  `create table if not exists kim_versions (
     id bigserial primary key,
     page_id text not null,
     notebook_id text not null,
     rev int not null,
     data jsonb not null,
     created_at bigint not null,
     author_id text
   )`,
  `create index if not exists kim_versions_page on kim_versions (page_id, created_at desc)`,
  `create table if not exists kim_assets (
     id text primary key,
     owner_id text not null,
     mime text not null,
     size int not null,
     chunks int not null,
     complete boolean not null default false,
     created_at bigint not null
   )`,
  `create table if not exists kim_asset_refs (
     asset_id text not null,
     notebook_id text not null,
     primary key (asset_id, notebook_id)
   )`,
  `create table if not exists kim_chunks (
     asset_id text not null,
     idx int not null,
     data text not null,
     primary key (asset_id, idx)
   )`,
];

const ready = new WeakMap<Db, Promise<void>>();
/** Create the tables on first use (idempotent). */
export function ensureSchema(db: Db): Promise<void> {
  let p = ready.get(db);
  if (!p) {
    p = (async () => {
      for (const s of SCHEMA) await db.query(s);
    })();
    p.catch(() => ready.delete(db));
    ready.set(db, p);
  }
  return p;
}

export const num = (x: unknown) => (x === null || x === undefined ? 0 : Number(x));
