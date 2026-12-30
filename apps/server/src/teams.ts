import { teamDetailsSchema, type TournamentTeam } from '@scorekeeper/contracts';
import { and, asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type { z } from 'zod';
import { UUID, type DivisionEnv } from './access';
import type { Database } from './db/connect';
import { databaseError } from './db/errors';
import { players, teams } from './db/schema';
import { jsonBody } from './jsonBody';
import { announceTeam } from './teamNames';

const details = jsonBody(teamDetailsSchema);
type Details = z.output<typeof teamDetailsSchema>;
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** What the API says of a team and of a player: not where they are, which is in the address. */
const teamColumns = { id: teams.id, name: teams.name, color: teams.color };
const playerColumns = {
  id: players.id,
  teamId: players.teamId,
  number: players.number,
  name: players.name,
  gender: players.gender,
};
type StoredTeam = Pick<TournamentTeam, 'id' | 'name' | 'color'>;
type StoredPlayer = Pick<
  typeof players.$inferSelect,
  'id' | 'teamId' | 'number' | 'name' | 'gender'
>;

/** A team as the API answers it, with those of `roster` that are its own. */
const withPlayers = (team: StoredTeam, roster: StoredPlayer[]): TournamentTeam => ({
  ...team,
  players: roster
    .filter((p) => p.teamId === team.id)
    .map(({ id, number, name, gender }) => ({ id, number, name, ...(gender && { gender }) })),
});

/** The one in the address, only if it belongs to the division in the address. */
const addressed = ({ tournament, divisionId }: DivisionEnv['Variables'], teamId: string) =>
  and(
    eq(teams.tournamentId, tournament.id),
    eq(teams.divisionId, divisionId),
    eq(teams.id, teamId),
  );

/** A division's teams, by name, each with its roster in its order. */
export async function divisionTeams(
  db: Database,
  tournamentId: string,
  divisionId: string,
): Promise<TournamentTeam[]> {
  const inDivision = and(eq(teams.tournamentId, tournamentId), eq(teams.divisionId, divisionId));
  const [own, roster] = await Promise.all([
    db.select(teamColumns).from(teams).where(inDivision).orderBy(asc(teams.name)),
    db
      .select(playerColumns)
      .from(players)
      .innerJoin(teams, eq(players.teamId, teams.id))
      .where(and(eq(players.tournamentId, tournamentId), inDivision))
      .orderBy(asc(players.position)),
  ]);
  return own.map((team) => withPlayers(team, roster));
}

/** Writes the roster of a team that has none stored, and answers the team with it. */
async function storeRoster(
  tx: Transaction,
  tournamentId: string,
  team: StoredTeam,
  roster: Details['players'],
  /** The ids its players already had, which they keep. */
  own = new Set<string>(),
) {
  if (roster.length === 0) return withPlayers(team, []);
  const rows = roster.map(({ id, number, name, gender }, position) => ({
    // `delete` so that an id sent twice is only kept once.
    id: id !== undefined && own.delete(id) ? id : crypto.randomUUID(),
    tournamentId,
    teamId: team.id,
    position,
    number,
    name,
    gender: gender ?? null,
  }));
  await tx.insert(players).values(rows);
  return withPlayers(team, rows);
}

/** Whether the database refused a team because its division has another of that name. */
const nameTaken = (error: unknown) =>
  databaseError(error).constraint === 'teams_division_id_name_unique';

/** Null instead of the error when the name is another team's. */
const unlessNameTaken = <T>(work: Promise<T>) =>
  work.catch((error: unknown) => {
    if (nameTaken(error)) return null;
    throw error;
  });

/**
 * A division's teams and their rosters. It goes under `/:divisionId`, where the division
 * is already known to be one of the tournament's.
 */
export function teamRoutes(db: Database) {
  const routes = new Hono<DivisionEnv>();

  routes.get('/', async (c) => {
    const { tournament, divisionId } = c.var;
    return c.json<TournamentTeam[]>(await divisionTeams(db, tournament.id, divisionId));
  });

  routes.post('/', details, async (c) => {
    const { tournament, divisionId } = c.var;
    const { name, color, players: roster } = c.req.valid('json');
    const added = await unlessNameTaken(
      db.transaction(async (tx) => {
        const [team] = await tx
          .insert(teams)
          .values({ tournamentId: tournament.id, divisionId, name, color })
          .returning(teamColumns);
        return storeRoster(tx, tournament.id, team!, roster);
      }),
    );
    return added ? c.json<TournamentTeam>(added, 201) : c.body(null, 409);
  });

  routes.put('/:teamId', details, async (c) => {
    const id = c.req.param('teamId');
    if (!UUID.test(id)) return c.body(null, 404);
    const { name, color, players: roster } = c.req.valid('json');
    const edited = await unlessNameTaken(
      db.transaction(async (tx) => {
        const [team] = await tx
          .update(teams)
          .set({ name, color })
          .where(addressed(c.var, id))
          .returning(teamColumns);
        if (!team) return undefined;
        await announceTeam(tx, c.var.tournament.id, id);
        const before = await tx
          .delete(players)
          .where(and(eq(players.tournamentId, c.var.tournament.id), eq(players.teamId, id)))
          .returning({ id: players.id });
        return storeRoster(tx, c.var.tournament.id, team, roster, new Set(before.map((p) => p.id)));
      }),
    );
    if (edited === null) return c.body(null, 409);
    return edited ? c.json<TournamentTeam>(edited) : c.body(null, 404);
  });

  routes.delete('/:teamId', async (c) => {
    const id = c.req.param('teamId');
    const [removed] = UUID.test(id)
      ? await db.transaction(async (tx) => {
          await announceTeam(tx, c.var.tournament.id, id);
          return tx.delete(teams).where(addressed(c.var, id)).returning(teamColumns);
        })
      : [];
    return c.body(null, removed ? 204 : 404);
  });

  return routes;
}
