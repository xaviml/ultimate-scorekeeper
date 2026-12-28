import {
  divisionDetailsSchema,
  type DivisionContents,
  type TournamentDivision,
} from '@scorekeeper/contracts';
import { and, asc, count, countDistinct, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { divisionOfTournament, UUID, type TournamentEnv } from './access';
import type { Database } from './db/connect';
import { divisions, gameEvents, games, teams } from './db/schema';
import { jsonBody } from './jsonBody';
import { teamRoutes } from './teams';

const details = jsonBody(divisionDetailsSchema);

/** What the API says of a division: not its tournament, which is in the address. */
const columns = { id: divisions.id, name: divisions.name, rules: divisions.rules };

/** The one in the address, only if it belongs to the tournament in the address. */
const addressed = (tournamentId: string, divisionId: string) =>
  and(eq(divisions.tournamentId, tournamentId), eq(divisions.id, divisionId));

/**
 * Removes a division and all that is in it. One with teams or played games stays, and
 * its contents are answered, unless `accepted` is the number of games it has now: what
 * is lost is what was last shown to whoever asks. Null when there is no such division.
 */
const removeDivision = (
  db: Database,
  tournamentId: string,
  divisionId: string,
  accepted: string | undefined,
) =>
  db.transaction(async (tx): Promise<DivisionContents | null | undefined> => {
    // Until the end of the transaction no team or game can be added to it, and no
    // event to its games (`appendEvents` locks the game), so what is counted holds.
    const [found] = await tx
      .select({ id: divisions.id })
      .from(divisions)
      .where(addressed(tournamentId, divisionId))
      .for('update');
    if (!found) return null;
    const inDivision = and(eq(games.tournamentId, tournamentId), eq(games.divisionId, divisionId));
    await tx.select({ id: games.id }).from(games).where(inDivision).for('update');

    const [played] = await tx
      .select({ games: countDistinct(gameEvents.gameId) })
      .from(gameEvents)
      .innerJoin(games, eq(games.id, gameEvents.gameId))
      .where(inDivision);
    const [own] = await tx
      .select({ teams: count() })
      .from(teams)
      .where(and(eq(teams.tournamentId, tournamentId), eq(teams.divisionId, divisionId)));
    const contents = { games: played!.games, teams: own!.teams };

    const empty = contents.games === 0 && contents.teams === 0;
    if (!empty && accepted !== String(contents.games)) return contents;
    await tx.delete(divisions).where(addressed(tournamentId, divisionId));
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
    return edited ? c.json<TournamentDivision>(edited) : c.body(null, 404);
  });

  routes.delete('/:divisionId', async (c) => {
    const id = c.req.param('divisionId');
    if (!UUID.test(id)) return c.body(null, 404);
    const refused = await removeDivision(db, c.var.tournament.id, id, c.req.query('games'));
    if (refused === null) return c.body(null, 404);
    return refused ? c.json<DivisionContents>(refused, 409) : c.body(null, 204);
  });

  routes.use('/:divisionId/teams/*', divisionOfTournament(db));
  routes.route('/:divisionId/teams', teamRoutes(db));

  return routes;
}
