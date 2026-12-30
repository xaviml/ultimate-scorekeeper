import type { PublicTournament } from '@scorekeeper/contracts';
import type { GameEvent } from '@scorekeeper/core';
import { and, eq, isNull, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { UUID } from './access';
import type { Database } from './db/connect';
import { games, tournaments } from './db/schema';
import { hasEvents, readEvents } from './gameEvents';
import { eventStream, streamGame } from './gameStream';
import type { LiveEvents } from './liveEvents';

interface PublicEnv {
  Variables: { tournamentId: string; tournament: PublicTournament };
}

/** What a slug can be (see slug.ts). */
const SLUG = /^[a-z0-9-]+$/;
/** The order of an event, no longer than the database can take. */
const ORDER = /^[1-9]\d{0,8}$/;

/** How long a copy of a game's stored events may outlive the game, if it is deleted. */
const STORED_FOR_SECONDS = 60 * 60;

/** Whether a game is one prepared in advance that has not started, which is not public yet. */
async function isWaiting(db: Database, tournamentId: string, gameId: string) {
  if (!UUID.test(gameId)) return false;
  const [open] = await db
    .select({ id: games.id })
    .from(games)
    .where(
      and(
        eq(games.tournamentId, tournamentId),
        eq(games.id, gameId),
        or(isNull(games.prepared), hasEvents(db)),
      ),
    );
  return !open;
}

/**
 * What anyone with a tournament's public link may read. Nobody is asked who they are, so
 * nothing here may answer with the scorekeepers' names or with who organizes it.
 */
export function publicRoutes(db: Database, live: LiveEvents) {
  const routes = new Hono<PublicEnv>();

  routes.use('/:slug/*', async (c, next) => {
    const slug = c.req.param('slug');
    const [found] = SLUG.test(slug)
      ? await db
          .select({
            id: tournaments.id,
            slug: tournaments.slug,
            name: tournaments.name,
            startsOn: tournaments.startsOn,
            endsOn: tournaments.endsOn,
            venue: tournaments.venue,
          })
          .from(tournaments)
          .where(eq(tournaments.slug, slug))
      : [];
    if (!found) return c.body(null, 404, { 'Cache-Control': 'no-store' });
    const { id, ...tournament } = found;
    c.set('tournamentId', id);
    c.set('tournament', tournament);
    await next();
  });

  routes.get('/:slug', (c) => c.json<PublicTournament>(c.var.tournament));

  routes.get('/:slug/games/live', (c) => eventStream(live.streamPublicGames(c.var.tournamentId)));

  routes.get('/:slug/games/:gameId/events', async (c) => {
    const ref = { tournamentId: c.var.tournamentId, gameId: c.req.param('gameId') };
    // One that does not exist answers the same.
    if (await isWaiting(db, ref.tournamentId, ref.gameId)) return c.body(null, 404);
    return streamGame(db, live, ref, c.req.raw);
  });

  // A game's events up to the order `last`, for one that is over (`GameListing.lastEvent`).
  // Stored events never change and a correction is one more, with another address, so
  // whatever is on the way can keep the answer. Only deleting the game makes it wrong.
  routes.get('/:slug/games/:gameId/events/:last', async (c) => {
    const { gameId, last } = c.req.param();
    const events =
      UUID.test(gameId) && ORDER.test(last)
        ? await readEvents(db, { tournamentId: c.var.tournamentId, gameId }, 1, Number(last))
        : [];
    if (events.length === 0 || events.length < Number(last))
      return c.body(null, 404, { 'Cache-Control': 'no-store' });
    return c.json<GameEvent[]>(events, 200, {
      'Cache-Control': `public, max-age=${STORED_FOR_SECONDS}`,
    });
  });

  return routes;
}
