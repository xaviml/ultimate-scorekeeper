import type { GameListing } from '@scorekeeper/contracts';
import { clockSeconds, type GameSummary } from '@scorekeeper/core';

export type GameProgress = 'waiting' | 'playing' | 'left' | 'finished';

/** Where a game is at `atMs`. It waits until its clock starts, which a kickoff time does by itself. */
export function gameProgress(summary: GameSummary | null, atMs: number): GameProgress {
  if (!summary) return 'waiting';
  if (summary.status !== 'inProgress') return summary.status;
  return clockSeconds(summary.clock, atMs) > 0 ? 'playing' : 'waiting';
}

const RANK: Record<GameProgress, number> = { playing: 0, waiting: 1, left: 2, finished: 2 };

export interface DivisionGames<G extends GameListing> {
  division: GameListing['division'];
  games: G[];
}

/**
 * The games by division, by name. In each, the ones being played come first and then the
 * ones about to be, both in the order they start; the ones that are over go last, the
 * latest first.
 */
export function gamesByDivision<G extends GameListing>(
  games: readonly G[],
  atMs: number,
): DivisionGames<G>[] {
  const groups = new Map<string, DivisionGames<G>>();
  for (const game of games) {
    const { division } = game;
    const group = groups.get(division.id) ?? { division, games: [] };
    group.games.push(game);
    groups.set(division.id, group);
  }

  const rank = (game: G) => RANK[gameProgress(game.summary, atMs)];
  // One without a time to start goes after those that have it.
  const start = (game: G) => game.summary?.startedAtMs ?? Number.MAX_SAFE_INTEGER;
  for (const group of groups.values()) {
    group.games.sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (rank(a) === RANK.finished ? start(b) - start(a) : start(a) - start(b)) ||
        a.id.localeCompare(b.id),
    );
  }
  return [...groups.values()].sort(
    (a, b) =>
      a.division.name.localeCompare(b.division.name) || a.division.id.localeCompare(b.division.id),
  );
}
