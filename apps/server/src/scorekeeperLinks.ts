import type { DivisionLink, ScorekeeperEntry } from '@scorekeeper/contracts';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { divisionOfTournament, type DivisionEnv, type TournamentEnv } from './access';
import type { Database } from './db/connect';
import { divisions, scorekeeperLinks, tournaments } from './db/schema';
import { withinLimit } from './rateLimit';

/**
 * How often an address may open links in a minute. A venue's wifi is one address for all
 * its volunteers, and a token is far too long to guess at any rate.
 */
export const LINK_REQUESTS_PER_MINUTE = 100;

/** 32 bytes in base64url. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/*
 * A link's token is the HMAC of a random seed with the server's secret. Only the seed and
 * the token's hash are stored, so the database alone opens nothing, and the organizers can
 * still be given the link again.
 */
const tokenOf = (secret: string, seed: string) =>
  createHmac('sha256', secret).update(`scorekeeper-link:${seed}`).digest('base64url');

const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

/** What a token opens, or null for one no link has. A revoked link must open nothing else. */
export async function findLink(db: Database, token: string): Promise<ScorekeeperEntry | null> {
  if (!TOKEN.test(token)) return null;
  const [found] = await db
    .select({
      tournament: tournaments.name,
      division: divisions.name,
      revokedAt: scorekeeperLinks.revokedAt,
    })
    .from(scorekeeperLinks)
    .innerJoin(divisions, eq(divisions.id, scorekeeperLinks.divisionId))
    .innerJoin(tournaments, eq(tournaments.id, scorekeeperLinks.tournamentId))
    .where(eq(scorekeeperLinks.tokenHash, hashOf(token)));
  if (!found) return null;
  const { revokedAt, ...names } = found;
  return { ...names, revoked: revokedAt !== null };
}

const working = (tournamentId: string, divisionId: string) =>
  and(
    eq(scorekeeperLinks.tournamentId, tournamentId),
    eq(scorekeeperLinks.divisionId, divisionId),
    isNull(scorekeeperLinks.revokedAt),
  );

/** Revokes the division's link, and makes another if a seed is given. */
const replaceLink = (
  db: Database,
  tournamentId: string,
  divisionId: string,
  next?: { seed: string; tokenHash: string },
) =>
  db.transaction(async (tx) => {
    // Two replacements at once would both find no link to revoke.
    await tx.select().from(divisions).where(eq(divisions.id, divisionId)).for('update');
    await tx
      .update(scorekeeperLinks)
      .set({ revokedAt: new Date() })
      .where(working(tournamentId, divisionId));
    if (next) await tx.insert(scorekeeperLinks).values({ tournamentId, divisionId, ...next });
  });

/**
 * A tournament's scorekeeper links, one for each division. It goes under `/:tournamentId`,
 * where whoever asks is already known to organize that tournament.
 */
export function linkRoutes(db: Database, secret: string) {
  const routes = new Hono<TournamentEnv>();

  routes.get('/', async (c) => {
    const rows = await db
      .select({
        id: divisions.id,
        name: divisions.name,
        seed: scorekeeperLinks.seed,
        tokenHash: scorekeeperLinks.tokenHash,
      })
      .from(divisions)
      .leftJoin(
        scorekeeperLinks,
        and(eq(scorekeeperLinks.divisionId, divisions.id), isNull(scorekeeperLinks.revokedAt)),
      )
      .where(eq(divisions.tournamentId, c.var.tournament.id))
      .orderBy(asc(divisions.name), asc(divisions.id));
    return c.json<DivisionLink[]>(
      rows.map(({ id, name, seed, tokenHash }) => {
        if (seed === null) return { division: { id, name }, link: null };
        const token = tokenOf(secret, seed);
        return {
          division: { id, name },
          link: { token: hashOf(token) === tokenHash ? token : null },
        };
      }),
      200,
      { 'Cache-Control': 'no-store' },
    );
  });

  const one = new Hono<DivisionEnv>();
  // A new link, which revokes the one there was.
  one.post('/', async (c) => {
    const seed = randomBytes(32).toString('base64url');
    const tokenHash = hashOf(tokenOf(secret, seed));
    await replaceLink(db, c.var.tournament.id, c.var.divisionId, { seed, tokenHash });
    return c.body(null, 204);
  });
  one.delete('/', async (c) => {
    await replaceLink(db, c.var.tournament.id, c.var.divisionId);
    return c.body(null, 204);
  });

  routes.use('/:divisionId', divisionOfTournament(db));
  routes.route('/:divisionId', one);

  return routes;
}

/** What anyone holding a scorekeeper link may read. */
export function publicLinkRoutes(db: Database) {
  const routes = new Hono();

  routes.get('/:token', async (c) => {
    c.header('Cache-Control', 'no-store');
    // The last one is what our own proxy saw: whatever comes before, anyone can write.
    const address = c.req.header('X-Forwarded-For')?.split(',').at(-1)?.trim() ?? '';
    if (!(await withinLimit(db, `links:${address}`, LINK_REQUESTS_PER_MINUTE, 60_000)))
      return c.body(null, 429);
    const found = await findLink(db, c.req.param('token'));
    return found ? c.json<ScorekeeperEntry>(found) : c.body(null, 404);
  });

  return routes;
}
