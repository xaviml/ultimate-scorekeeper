import { divisionDetailsSchema, type TournamentDivision } from '@scorekeeper/contracts';
import { and, asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { divisionOfTournament, UUID, type TournamentEnv } from './access';
import type { Database } from './db/connect';
import { divisions } from './db/schema';
import { jsonBody } from './jsonBody';
import { teamRoutes } from './teams';

const details = jsonBody(divisionDetailsSchema);

/** What the API says of a division: not its tournament, which is in the address. */
const columns = { id: divisions.id, name: divisions.name, rules: divisions.rules };

/** The one in the address, only if it belongs to the tournament in the address. */
const addressed = (tournamentId: string, divisionId: string) =>
  and(eq(divisions.tournamentId, tournamentId), eq(divisions.id, divisionId));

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
    const [removed] = UUID.test(id)
      ? await db.delete(divisions).where(addressed(c.var.tournament.id, id)).returning(columns)
      : [];
    return c.body(null, removed ? 204 : 404);
  });

  routes.use('/:divisionId/teams/*', divisionOfTournament(db));
  routes.route('/:divisionId/teams', teamRoutes(db));

  return routes;
}
