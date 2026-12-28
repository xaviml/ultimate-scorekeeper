import type { OrganizerGame } from '@scorekeeper/contracts';
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { UUID, type TournamentEnv } from './access';
import type { Database } from './db/connect';
import { games } from './db/schema';
import { announce, type GameRef } from './gameEvents';
import { forOrganizers, gameList } from './gameList';
import { eventStream, streamGame } from './gameStream';
import type { LiveEvents } from './liveEvents';

/** Removes a game with its events, and says whether there was one. */
const removeGame = (db: Database, { tournamentId, gameId }: GameRef) =>
  db.transaction(async (tx) => {
    const [removed] = await tx
      .delete(games)
      .where(and(eq(games.tournamentId, tournamentId), eq(games.id, gameId)))
      .returning({ id: games.id });
    if (removed) await announce(tx, { tournamentId, gameId });
    return removed !== undefined;
  });

/**
 * A tournament's games, as its organizers see them. It goes under `/:tournamentId`,
 * where whoever asks is already known to organize that tournament.
 */
export function gameRoutes(db: Database, live: LiveEvents) {
  const routes = new Hono<TournamentEnv>();

  routes.get('/', async (c) => {
    const list = await gameList(db, c.var.tournament.id).read();
    return c.json<OrganizerGame[]>(list.map(forOrganizers));
  });

  routes.get('/live', (c) => eventStream(live.streamOrganizerGames(c.var.tournament.id)));

  routes.delete('/:gameId', async (c) => {
    const gameId = c.req.param('gameId');
    const removed =
      UUID.test(gameId) && (await removeGame(db, { tournamentId: c.var.tournament.id, gameId }));
    return c.body(null, removed ? 204 : 404);
  });

  routes.get('/:gameId/events', (c) =>
    streamGame(
      db,
      live,
      { tournamentId: c.var.tournament.id, gameId: c.req.param('gameId') },
      c.req.raw,
    ),
  );

  return routes;
}
