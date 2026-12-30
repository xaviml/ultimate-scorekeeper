import {
  eventBatchRequestSchema,
  gameRegistrationSchema,
  type DivisionLink,
  type GameLink,
  statsConfig,
  type ScorekeeperEntry,
} from '@scorekeeper/contracts';
import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { divisionOfTournament, UUID, type DivisionEnv, type TournamentEnv } from './access';
import type { Database } from './db/connect';
import { divisions, games, scorekeeperLinks, tournaments } from './db/schema';
import { hasEvents } from './gameEvents';
import { jsonBody } from './jsonBody';
import { addEventsFromLink, registerGame, type LinkScope } from './linkGames';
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
      gameId: scorekeeperLinks.gameId,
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

/** A division's working link, or with a game the working link of that one. */
const working = (tournamentId: string, divisionId: string, gameId: string | null = null) =>
  and(
    eq(scorekeeperLinks.tournamentId, tournamentId),
    eq(scorekeeperLinks.divisionId, divisionId),
    gameId === null ? isNull(scorekeeperLinks.gameId) : eq(scorekeeperLinks.gameId, gameId),
    isNull(scorekeeperLinks.revokedAt),
  );

/** What is stored of a new link. */
export function newLinkSecrets(secret: string) {
  const seed = randomBytes(32).toString('base64url');
  return { seed, tokenHash: hashOf(tokenOf(secret, seed)) };
}

/** A working link as its organizers are given it. */
function shown(secret: string, { seed, tokenHash }: { seed: string; tokenHash: string }) {
  const token = tokenOf(secret, seed);
  return { token: hashOf(token) === tokenHash ? token : null };
}

/** Revokes the division's link, or the game's, and makes another if its secrets are given. */
const replaceLink = (
  db: Database,
  { tournamentId, divisionId, gameId }: Pick<LinkScope, 'tournamentId' | 'divisionId' | 'gameId'>,
  next?: ReturnType<typeof newLinkSecrets>,
) =>
  db.transaction(async (tx) => {
    // Two replacements at once would both find no link to revoke.
    await tx.select().from(divisions).where(eq(divisions.id, divisionId)).for('update');
    await tx
      .update(scorekeeperLinks)
      .set({ revokedAt: new Date() })
      .where(working(tournamentId, divisionId, gameId));
    if (next)
      await tx.insert(scorekeeperLinks).values({ tournamentId, divisionId, gameId, ...next });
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
        and(
          eq(scorekeeperLinks.divisionId, divisions.id),
          isNull(scorekeeperLinks.gameId),
          isNull(scorekeeperLinks.revokedAt),
        ),
      )
      .where(eq(divisions.tournamentId, c.var.tournament.id))
      .orderBy(asc(divisions.name), asc(divisions.id));
    return c.json<DivisionLink[]>(
      rows.map(({ id, name, seed, tokenHash }) => ({
        division: { id, name },
        link: seed === null ? null : shown(secret, { seed, tokenHash: tokenHash! }),
      })),
      200,
      { 'Cache-Control': 'no-store' },
    );
  });

  const one = new Hono<DivisionEnv>();
  const ofDivision = (c: Context<DivisionEnv>) => ({
    tournamentId: c.var.tournament.id,
    divisionId: c.var.divisionId,
    gameId: null,
  });
  // A new link, which revokes the one there was.
  one.post('/', async (c) => {
    await replaceLink(db, ofDivision(c), newLinkSecrets(secret));
    return c.body(null, 204);
  });
  one.delete('/', async (c) => {
    await replaceLink(db, ofDivision(c));
    return c.body(null, 204);
  });

  routes.use('/:divisionId', divisionOfTournament(db));
  routes.route('/:divisionId', one);

  return routes;
}

/**
 * The link of each prepared game. It goes under `/:tournamentId/games/:gameId/link`,
 * where whoever asks is already known to organize that tournament.
 */
export function gameLinkRoutes(db: Database, secret: string) {
  const routes = new Hono<TournamentEnv>();

  /** The prepared game in the address, if the tournament has it. */
  const addressed = async (c: Context<TournamentEnv>) => {
    const gameId = c.req.param('gameId') ?? '';
    const tournamentId = c.var.tournament.id;
    const [game] = UUID.test(gameId)
      ? await db
          .select({ gameId: games.id, divisionId: games.divisionId })
          .from(games)
          .where(
            and(
              eq(games.tournamentId, tournamentId),
              eq(games.id, gameId),
              isNotNull(games.prepared),
            ),
          )
      : [];
    return game && { tournamentId, ...game };
  };

  routes.get('/', async (c) => {
    const game = await addressed(c);
    if (!game) return c.body(null, 404);
    const [link] = await db
      .select({ seed: scorekeeperLinks.seed, tokenHash: scorekeeperLinks.tokenHash })
      .from(scorekeeperLinks)
      .where(working(game.tournamentId, game.divisionId, game.gameId));
    return c.json<GameLink>({ link: link ? shown(secret, link) : null }, 200, {
      'Cache-Control': 'no-store',
    });
  });
  routes.post('/', async (c) => {
    const game = await addressed(c);
    if (!game) return c.body(null, 404);
    await replaceLink(db, game, newLinkSecrets(secret));
    return c.body(null, 204);
  });
  routes.delete('/', async (c) => {
    const game = await addressed(c);
    if (!game) return c.body(null, 404);
    await replaceLink(db, game);
    return c.body(null, 204);
  });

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
): Promise<LinkScope | 404 | 410 | 429> {
  if (!(await allowed(db, c, what, perMinute))) return 429;
  const link = await findLink(db, c.req.param('token') ?? '');
  if (!link) return 404;
  return link.revoked ? 410 : link;
}

/** What a working link sets a game up with, and the one game it is for, if it is. */
async function opens(
  db: Database,
  link: LinkScope,
): Promise<Pick<ScorekeeperEntry, 'game' | 'setup'>> {
  const { tournamentId, divisionId, gameId } = link;
  let { rules, stats } = link;
  let game: ScorekeeperEntry['game'] = null;
  let chosen: (string | null)[] | null = null;
  if (gameId !== null) {
    const [found] = await db
      .select({
        prepared: games.prepared,
        teamAId: games.teamAId,
        teamBId: games.teamBId,
        started: hasEvents(db).mapWith(Boolean),
      })
      .from(games)
      .where(and(eq(games.tournamentId, tournamentId), eq(games.id, gameId)));
    // Removing the game takes its links with it, so only one removed this instant is missing.
    if (!found?.prepared) return { game: null, setup: null };
    ({ rules, stats } = found.prepared);
    game = { id: gameId, field: found.prepared.field, started: found.started };
    chosen = [found.teamAId, found.teamBId];
  }
  const all = await divisionTeams(db, tournamentId, divisionId);
  const own = chosen ? chosen.flatMap((id) => all.find((team) => team.id === id) ?? []) : all;
  // Whoever holds the link is told the players' names only if a game asks for them.
  const named = statsConfig(stats).statsMode === 'players';
  const teams = named ? own : own.map((team) => ({ ...team, players: [] }));
  return { game, setup: { divisionId, rules, stats, teams } };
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
    const { tournament, slug, division, revoked } = link;
    const { game, setup } = revoked ? { game: null, setup: null } : await opens(db, link);
    return c.json<ScorekeeperEntry>({ tournament, slug, division, revoked, game, setup });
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
