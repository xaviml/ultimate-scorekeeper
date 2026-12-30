import {
  gameDetailsSchema,
  preparedGameSchema,
  type GameDetails,
  type OrganizerGame,
  type PreparedGame,
} from '@scorekeeper/contracts';
import { and, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { UUID, type TournamentEnv } from './access';
import type { Database } from './db/connect';
import { divisions, games, scorekeeperLinks, teams } from './db/schema';
import { announce, type GameRef } from './gameEvents';
import { forOrganizers, gameList } from './gameList';
import { eventStream, streamGame } from './gameStream';
import { jsonBody } from './jsonBody';
import type { LiveEvents } from './liveEvents';
import { gameLinkRoutes, newLinkSecrets } from './scorekeeperLinks';

/**
 * Stores a game prepared in advance, with the link that starts it. Returns its id, or why
 * not: the division is not the tournament's, or the teams are not two of the division.
 */
const prepareGame = (
  db: Database,
  tournamentId: string,
  { divisionId, teams: chosen, ...prepared }: PreparedGame,
  linkSecret: string,
) =>
  db.transaction(async (tx) => {
    // Locked, so that neither the division nor its teams go before the game is stored.
    const [division] = await tx
      .select({ id: divisions.id })
      .from(divisions)
      .where(and(eq(divisions.tournamentId, tournamentId), eq(divisions.id, divisionId)))
      .for('update');
    if (!division) return 'noDivision';
    const found = await tx
      .select({ id: teams.id })
      .from(teams)
      .where(and(eq(teams.divisionId, division.id), inArray(teams.id, [chosen.A, chosen.B])))
      .for('share');
    if (found.length !== 2) return 'noTeams';
    const [game] = await tx
      .insert(games)
      .values({ tournamentId, divisionId, teamAId: chosen.A, teamBId: chosen.B, prepared })
      .returning({ id: games.id });
    const gameId = game!.id;
    await tx
      .insert(scorekeeperLinks)
      .values({ tournamentId, divisionId, gameId, ...newLinkSecrets(linkSecret) });
    await announce(tx, { tournamentId, gameId });
    return { id: gameId };
  });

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

/** Sets what its organizers say about a game, and says whether there is one. */
const editGame = (db: Database, { tournamentId, gameId }: GameRef, details: GameDetails) =>
  db.transaction(async (tx) => {
    const [edited] = await tx
      .update(games)
      .set(details)
      .where(and(eq(games.tournamentId, tournamentId), eq(games.id, gameId)))
      .returning({ id: games.id });
    if (edited) await announce(tx, { tournamentId, gameId });
    return edited !== undefined;
  });

/**
 * A tournament's games, as its organizers see them. It goes under `/:tournamentId`,
 * where whoever asks is already known to organize that tournament.
 */
export function gameRoutes(db: Database, live: LiveEvents, linkSecret: string) {
  const routes = new Hono<TournamentEnv>();

  routes.get('/', async (c) => {
    const list = await gameList(db, c.var.tournament.id).read();
    return c.json<OrganizerGame[]>(list.map(forOrganizers));
  });

  routes.post('/', jsonBody(preparedGameSchema), async (c) => {
    const game = await prepareGame(db, c.var.tournament.id, c.req.valid('json'), linkSecret);
    if (game === 'noDivision') return c.body(null, 404);
    if (game === 'noTeams') return c.body(null, 409);
    return c.json(game, 201);
  });

  routes.route('/:gameId/link', gameLinkRoutes(db, linkSecret));

  routes.get('/live', (c) => eventStream(live.streamOrganizerGames(c.var.tournament.id)));

  routes.put('/:gameId', jsonBody(gameDetailsSchema), async (c) => {
    const gameId = c.req.param('gameId');
    const ref = { tournamentId: c.var.tournament.id, gameId };
    const edited = UUID.test(gameId) && (await editGame(db, ref, c.req.valid('json')));
    return c.body(null, edited ? 204 : 404);
  });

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
