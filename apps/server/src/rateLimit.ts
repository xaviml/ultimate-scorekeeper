import { inArray, lte, sql } from 'drizzle-orm';
import type { Database } from './db/connect';
import { requestCounts } from './db/schema';

/**
 * Counts one more of whatever `key` names, and says whether it fits in `limit` for each
 * window. The count is kept in the database, as the server keeps nothing in memory
 * between requests, and apart from sign-in's, which Better Auth deletes by its own windows.
 */
export async function withinLimit(db: Database, key: string, limit: number, windowMs: number) {
  const now = new Date();
  const ended = lte(requestCounts.expiresAt, now);
  const [{ count } = { count: 0 }] = await db
    .insert(requestCounts)
    .values({ key, count: 1, expiresAt: new Date(now.getTime() + windowMs) })
    .onConflictDoUpdate({
      target: requestCounts.key,
      set: {
        count: sql`case when ${ended} then 1 else ${requestCounts.count} + 1 end`,
        expiresAt: sql`case when ${ended} then excluded.expires_at else ${requestCounts.expiresAt} end`,
      },
    })
    .returning({ count: requestCounts.count });
  if (count === 1) await deleteEnded(db, now);
  return count <= limit;
}

/**
 * Deletes the counts whose window has ended: their keys can have visitors' addresses.
 * It runs as each window starts, so there is never much to delete and no timer is needed.
 * Rows another request holds are left for the next time, so that neither waits.
 */
async function deleteEnded(db: Database, now: Date) {
  const ended = db
    .select({ key: requestCounts.key })
    .from(requestCounts)
    .where(lte(requestCounts.expiresAt, now))
    .for('update', { skipLocked: true });
  await db.delete(requestCounts).where(inArray(requestCounts.key, ended));
}
