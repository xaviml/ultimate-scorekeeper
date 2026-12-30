import { fileURLToPath } from 'node:url';
import { sql, type SQL } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client, Pool } from 'pg';
import { expect, vi } from 'vitest';
import * as schema from '../db/schema';

/*
 * A real Postgres, for what PGlite cannot show: it runs one transaction at a time, so in
 * it nobody ever waits for a lock.
 */

/**
 * The address of a Postgres server to test on. Never `DATABASE_URL`, which may be the one
 * of development. Undefined, these tests are skipped, except in CI, which has to have one.
 */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL || undefined;
if (!TEST_DATABASE_URL && process.env.CI)
  throw new Error('TEST_DATABASE_URL is not set, and in CI these tests may not be skipped.');

/** Creates a database of its own on the server, with the migrations applied. */
export async function openTestDatabase(server: string) {
  const name = `scorekeeper_test_${crypto.randomUUID().replaceAll('-', '')}`;
  const onServer = async (statement: string) => {
    const client = new Client({ connectionString: server });
    await client.connect();
    try {
      await client.query(statement);
    } finally {
      await client.end();
    }
  };
  await onServer(`CREATE DATABASE ${name}`);

  const address = new URL(server);
  address.pathname = `/${name}`;
  const url = address.href;
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  /** Apart from the pool, so that whoever holds something back never runs out of connections. */
  const holders = new Pool({ connectionString: url });

  const close = async () => {
    await Promise.all([pool.end(), holders.end()]);
    await onServer(`DROP DATABASE ${name} WITH (FORCE)`);
  };
  try {
    await migrate(db, {
      migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)),
    });
  } catch (error) {
    await close();
    throw error;
  }

  /** Waits until this many connections are waiting for a lock. */
  const waiting = (count: number) =>
    vi.waitFor(
      async () => {
        const { rows } = await db.execute(sql`
          select query from pg_stat_activity
          where datname = current_database() and wait_event_type = 'Lock'`);
        expect(rows, 'connections waiting for a lock').toHaveLength(count);
      },
      { timeout: 4000, interval: 5 },
    );

  /**
   * Runs two things that need what `held` locks, and answers what each gave. Both are
   * waiting before the lock is let go of, `first` ahead in the queue, so they overlap every
   * time and always in the same order.
   */
  async function race<A, B>(
    held: SQL,
    first: () => Promise<A>,
    second: () => Promise<B>,
  ): Promise<[A, B]> {
    const running: Promise<unknown>[] = [];
    const start = <T>(work: () => Promise<T>) => {
      const started = work();
      running.push(started);
      // One that fails early is reported at the end, by the `Promise.all`.
      started.catch(() => {});
      return started;
    };
    try {
      const both = await drizzle(holders).transaction(async (tx) => {
        await tx.execute(held);
        const one = start(first);
        await waiting(1);
        const two = start(second);
        await waiting(2);
        // Inside an object, or this would wait for them before letting go of the lock.
        return { one, two };
      });
      return await Promise.all([both.one, both.two]);
    } finally {
      // Nothing goes on into the next test, not even after a failure.
      await Promise.allSettled(running);
    }
  }

  return { url, db, race, close };
}
