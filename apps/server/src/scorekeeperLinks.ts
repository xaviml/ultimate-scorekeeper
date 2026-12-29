import {
  eventBatchRequestSchema,
  gameRegistrationSchema,
  type DivisionLink,
  statsConfig,
  type ScorekeeperEntry,
} from '@scorekeeper/contracts';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { divisionOfTournament, UUID, type DivisionEnv, type TournamentEnv } from './access';
import type { Database } from './db/connect';
import { divisions, scorekeeperLinks, tournaments } from './db/schema';
import { jsonBody } from './jsonBody';
import { addEventsFromLink, registerGame, type LinkDivision } from './linkGames';
import { withinLimit } from './rateLimit';
import { divisionTeams } from './teams';

/**
 * How often an address may open links in a minute. A venue's wifi is one address for all
 * its volunteers, and a token is far too long to guess at any rate.
 */
export const LINK_REQUESTS_PER_MINUTE = 100;
/** The games an address may start in a minute, as a venue's whole round does at once. */
export const REGISTRATIONS_PER_MINUTE = 60;
/** A phone sends one request for each tap, and dozens of phones may share an address. */
export const EVENT_REQUESTS_PER_MINUTE = 1200;
/** Far more than a full batch of events takes. */
const MAX_BODY_BYTES = 1024 * 1024;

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
export async function findLink(db: Database, token: string) {
  if (!TOKEN.test(token)) return null;
  const [found] = await db
    .select({
      tournamentId: scorekeeperLinks.tournamentId,
      divisionId: scorekeeperLinks.divisionId,
      tournament: tournaments.name,
      slug: tournaments.slug,
      division: divisions.name,
      rules: divisions.rules,
      stats: divisions.stats,
      revokedAt: scorekeeperLinks.revokedAt,
    })
    .from(scorekeeperLinks)
    .innerJoin(divisions, eq(divisions.id, scorekeeperLinks.divisionId))
    .innerJoin(tournaments, eq(tournaments.id, scorekeeperLinks.tournamentId))
    .where(eq(scorekeeperLinks.tokenHash, hashOf(token)));
  if (!found) return null;
  const { revokedAt, ...link } = found;
  return { ...link, revoked: revokedAt !== null };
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

/** Whether this address may ask once more for what `what` counts. */
const allowed = (db: Database, c: Context, what: string, perMinute: number) => {
  // The last one is what our own proxy saw: whatever comes before, anyone can write.
  const address = c.req.header('X-Forwarded-For')?.split(',').at(-1)?.trim() ?? '';
  return withinLimit(db, `${what}:${address}`, perMinute, 60_000);
};

/**
 * The link of a request that does something with it, or the status that turns it away:
 * 429, 404 for a token no link has, 410 for a revoked one.
 */
async function workingLink(
  db: Database,
  c: Context,
  what: string,
  perMinute: number,
): Promise<LinkDivision | 404 | 410 | 429> {
  if (!(await allowed(db, c, what, perMinute))) return 429;
  const link = await findLink(db, c.req.param('token') ?? '');
  if (!link) return 404;
  return link.revoked ? 410 : link;
}

const limitedBody = bodyLimit({ maxSize: MAX_BODY_BYTES });

/** What anyone holding a scorekeeper link may do: read what it opens, and score games. */
export function publicLinkRoutes(db: Database) {
  const routes = new Hono();

  routes.get('/:token', async (c) => {
    c.header('Cache-Control', 'no-store');
    if (!(await allowed(db, c, 'links', LINK_REQUESTS_PER_MINUTE))) return c.body(null, 429);
    const link = await findLink(db, c.req.param('token'));
    if (!link) return c.body(null, 404);
    const { tournamentId, tournament, slug, division, divisionId, rules, stats, revoked } = link;
    const setup = async () => {
      const own = await divisionTeams(db, tournamentId, divisionId);
      // Whoever holds the link is told the players' names only if a game asks for them.
      const named = statsConfig(stats).statsMode === 'players';
      const teams = named ? own : own.map((team) => ({ ...team, players: [] }));
      return { divisionId, rules, stats, teams };
    };
    return c.json<ScorekeeperEntry>({
      tournament,
      slug,
      division,
      revoked,
      setup: revoked ? null : await setup(),
    });
  });

  routes.put('/:token/games/:gameId', limitedBody, jsonBody(gameRegistrationSchema), async (c) => {
    const link = await workingLink(db, c, 'games', REGISTRATIONS_PER_MINUTE);
    if (typeof link === 'number') return c.body(null, link);
    const gameId = c.req.param('gameId');
    if (!UUID.test(gameId)) return c.body(null, 400);
    const registered = await registerGame(db, link, gameId, c.req.valid('json'));
    if (registered === 'invalid') return c.body(null, 400);
    return c.json(registered);
  });

  routes.post(
    '/:token/games/:gameId/events',
    limitedBody,
    jsonBody(eventBatchRequestSchema),
    async (c) => {
      const link = await workingLink(db, c, 'events', EVENT_REQUESTS_PER_MINUTE);
      if (typeof link === 'number') return c.body(null, link);
      const { events } = c.req.valid('json');
      return c.json(await addEventsFromLink(db, link, c.req.param('gameId'), events));
    },
  );

  return routes;
}
