import { divisionDetailsSchema, type TournamentDivision } from '@scorekeeper/contracts';
import { and, asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { divisionOfTournament, UUID, type TournamentEnv } from './access';
import type { Database } from './db/connect';
import { divisions, gameEvents, games } from './db/schema';
import { announce } from './gameEvents';
import { jsonBody } from './jsonBody';
import { teamRoutes } from './teams';

const details = jsonBody(divisionDetailsSchema);

/** What the API says of a division: not its tournament, which is in the address. */
const columns = {
  id: divisions.id,
  name: divisions.name,
  rules: divisions.rules,
  stats: divisions.stats,
};

/** The one in the address, only if it belongs to the tournament in the address. */
const addressed = (tournamentId: string, divisionId: string) =>
  and(eq(divisions.tournamentId, tournamentId), eq(divisions.id, divisionId));

/**
 * Removes a division, with its teams, unless it has games: one with an event stored,
 * played or being played, stays.
 */
const removeDivision = (db: Database, tournamentId: string, divisionId: string) =>
  db.transaction(async (tx) => {
    // Until the end of the transaction no game can be added to it, and no event to its
    // games (`appendEvents` locks the game), so what is read holds.
    const [found] = await tx
      .select({ id: divisions.id })
      .from(divisions)
      .where(addressed(tournamentId, divisionId))
      .for('update');
    if (!found) return 'notFound';
    const inDivision = and(eq(games.tournamentId, tournamentId), eq(games.divisionId, divisionId));
    const going = await tx.select({ id: games.id }).from(games).where(inDivision).for('update');

    const [played] = await tx
      .select({ id: games.id })
      .from(gameEvents)
      .innerJoin(games, eq(games.id, gameEvents.gameId))
      .where(inDivision)
      .limit(1);
    if (played) return 'hasGames';
    await tx.delete(divisions).where(addressed(tournamentId, divisionId));
    for (const { id: gameId } of going) await announce(tx, { tournamentId, gameId });
    return 'removed';
  });

/**
 * A tournament's divisions. It goes under `/:tournamentId`, where whoever asks is
 * already known to organize that tournament.
 */
export function divisionRoutes(db: Database) {
  const routes = new Hono<TournamentEnv>();

  routes.get('/', async (c) => {
    const own = await db
      .select(columns)
      .from(divisions)
      .where(eq(divisions.tournamentId, c.var.tournament.id))
      .orderBy(asc(divisions.name), asc(divisions.id));
    return c.json<TournamentDivision[]>(own);
  });

  routes.post('/', details, async (c) => {
    const [added] = await db
      .insert(divisions)
      .values({ ...c.req.valid('json'), tournamentId: c.var.tournament.id })
      .returning(columns);
    return c.json<TournamentDivision>(added!, 201);
  });

  routes.put('/:divisionId', details, async (c) => {
    const id = c.req.param('divisionId');
    const [edited] = UUID.test(id)
      ? await db
          .update(divisions)
          .set(c.req.valid('json'))
          .where(addressed(c.var.tournament.id, id))
          .returning(columns)
      : [];
    if (!edited) return c.body(null, 404);
    // Its name goes with its games in their list.
    await announce(db, { tournamentId: c.var.tournament.id });
    return c.json<TournamentDivision>(edited);
  });

  routes.delete('/:divisionId', async (c) => {
    const id = c.req.param('divisionId');
    const outcome = UUID.test(id) ? await removeDivision(db, c.var.tournament.id, id) : 'notFound';
    if (outcome === 'notFound') return c.body(null, 404);
    return c.body(null, outcome === 'hasGames' ? 409 : 204);
  });

  routes.use('/:divisionId/teams/*', divisionOfTournament(db));
  routes.route('/:divisionId/teams', teamRoutes(db));

  return routes;
}
