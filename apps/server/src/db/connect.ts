import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';
import * as schema from './schema';

/** The database, whichever driver it is opened with: tests use PGlite. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Opens the database named by `DATABASE_URL`, the only place its address comes from. */
export function connect() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is not set. See .env.example.');

  const pool = new Pool({ connectionString });
  // The database may close idle connections. The pool replaces them, but without a
  // listener the error would stop the server.
  pool.on('error', (error) => console.error('Idle database connection lost:', error.message));

  return drizzle(pool, { schema });
}
