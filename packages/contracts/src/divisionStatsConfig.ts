import type { GameConfig } from '@scorekeeper/core';
import type { DivisionStats } from './division';

/*
 * Apart from the schemas so that the app can use it without carrying Zod.
 */

/**
 * A division's choice of statistics as a game's config says it, for both teams. The phone
 * sets a game up with it and the server checks that it did. A player is only asked for
 * (`statsMode: 'players'`) where something names one, and only then are rosters needed.
 */
export function statsConfig({ goals, turnovers, turnoverPlayers, passes }: DivisionStats) {
  const named = goals || (turnovers && turnoverPlayers);
  return {
    statsMode: named ? 'players' : turnovers ? 'teams' : 'none',
    trackedTeam: null,
    trackTurnovers: turnovers,
    trackGoalPlayers: goals,
    trackTurnoverPlayers: turnovers && turnoverPlayers,
    trackPasses: turnovers && passes,
  } satisfies Partial<GameConfig>;
}
