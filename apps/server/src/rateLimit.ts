import { sql } from 'drizzle-orm';
import type { Database } from './db/connect';
import { rateLimits } from './db/schema';

/**
 * Counts one more of whatever `key` names, and says whether it fits in `limit` for each
 * window. The count is kept with sign-in's, in the database, as the server keeps nothing
 * in memory between requests.
 */
export async function withinLimit(db: Database, key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const expired = sql`${rateLimits.lastRequest} <= ${now - windowMs}`;
  const [{ count } = { count: 0 }] = await db
    .insert(rateLimits)
    .values({ key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      // `lastRequest` is when the window being counted started.
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        lastRequest: sql`case when ${expired} then ${now} else ${rateLimits.lastRequest} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return count <= limit;
}
