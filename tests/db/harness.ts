/**
 * Runs the real migrations in PGlite (Postgres compiled to WASM) on top of a minimal stub of the
 * Supabase-provided schemas (auth, storage, roles). Lets the test suite verify constraints, RLS,
 * and triggers without Docker.
 */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const SUPABASE_STUB = readFileSync(new URL('./supabase-stub.sql', import.meta.url), 'utf8');

export async function freshDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../supabase/migrations');
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    try {
      await db.exec(readFileSync(path.join(dir, file), 'utf8'));
    } catch (e) {
      throw new Error(`Migration ${file} failed: ${(e as Error).message}`);
    }
  }
  return db;
}

export async function createUser(db: PGlite, email: string): Promise<string> {
  await db.exec('reset role');
  const r = await db.query<{ id: string }>('insert into auth.users (email) values ($1) returning id', [email]);
  return r.rows[0]!.id;
}

/** Run statements as an authenticated user, the way PostgREST would. */
export async function asUser<T>(db: PGlite, userId: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}
