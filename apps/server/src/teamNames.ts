import type { TeamNames } from '@scorekeeper/core';
import { and, eq, or } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Database } from './db/connect';
import { games, teams } from './db/schema';
import { announce } from './gameEvents';

/*
 * What a game's two teams are called now. A game's events say what they were called when
 * they were written, and never change, so whatever shows a game takes the names from here,
 * and only for a team that is gone from the events (core's `withTeamNames`).
 */

/** A game's teams, to be joined with `isTeamA` and `isTeamB`. */
export const teamA = alias(teams, 'team_a');
export const teamB = alias(teams, 'team_b');
export const isTeamA = eq(teamA.id, games.teamAId);
export const isTeamB = eq(teamB.id, games.teamBId);

/** Selected as they are, for `teamNames`. */
export const nameColumns = { nameA: teamA.name, nameB: teamB.name };
export const teamNames = (row: { nameA: string | null; nameB: string | null }): TeamNames => ({
  A: row.nameA,
  B: row.nameB,
});

/** Tells whoever watches a game of this team to read again. Before removing it, or none is found. */
export async function announceTeam(
  db: Pick<Database, 'select' | 'execute'>,
  tournamentId: string,
  teamId: string,
): Promise<void> {
  const own = await db
    .select({ gameId: games.id })
    .from(games)
    .where(
      and(
        eq(games.tournamentId, tournamentId),
        or(eq(games.teamAId, teamId), eq(games.teamBId, teamId)),
      ),
    );
  for (const { gameId } of own) await announce(db, { tournamentId, gameId });
}
