import type { GameListing } from '@scorekeeper/contracts';
import { clockSeconds, type GameSummary } from '@scorekeeper/core';
import { gameDayKey, groupByDay, type GameDay } from './dateFormat';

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
  return [...groups.values()].sort(byDivision);
}

type Division = GameListing['division'];
const byDivision = (a: { division: Division }, b: { division: Division }) =>
  a.division.name.localeCompare(b.division.name) || a.division.id.localeCompare(b.division.id);

/** The games in the public page's order: those being played, and then all of them by day. */
export interface GameSchedule<G extends GameListing> {
  /** Being played at `atMs`, in the order they started. */
  playing: G[];
  /** Every game with a time to start, the latest first. */
  days: GameDay<G>[];
  /** The ones without it, which are on no day yet. */
  undated: G[];
}

const startOf = (game: GameListing) => game.summary?.startedAtMs ?? null;

const playedAt = (game: GameListing) => ({
  atMs: startOf(game)!,
  timeZone: game.summary?.timeZone,
});

/**
 * The games with a time to start, by the day they had where they were played: the latest
 * day first, and the latest game first in each.
 */
export function gameDays<G extends GameListing>(games: readonly G[]): GameDay<G>[] {
  const dated = games
    .filter((game) => startOf(game) !== null)
    .sort((a, b) => startOf(b)! - startOf(a)! || a.id.localeCompare(b.id));
  return groupByDay(dated, playedAt);
}

export function gameSchedule<G extends GameListing>(
  games: readonly G[],
  atMs: number,
): GameSchedule<G> {
  return {
    playing: games
      .filter((game) => startOf(game) !== null && gameProgress(game.summary, atMs) === 'playing')
      .sort((a, b) => startOf(a)! - startOf(b)! || a.id.localeCompare(b.id)),
    days: gameDays(games),
    undated: games.filter((game) => startOf(game) === null),
  };
}

/** Which games to show. Whatever is left out lets them all through. */
export interface GameFilter {
  /** A `GameDay`'s key. A game without a time to start is on none. */
  day?: string;
  /** Its id. */
  division?: string;
  /** By name and division, since two divisions can have teams with the same name. */
  team?: { division: string; name: string };
}

export const filterGames = <G extends GameListing>(
  games: readonly G[],
  { day, division, team }: GameFilter,
): G[] =>
  games.filter(
    (game) =>
      (day === undefined ||
        (startOf(game) !== null &&
          gameDayKey(playedAt(game).atMs, playedAt(game).timeZone) === day)) &&
      (division === undefined || game.division.id === division) &&
      (team === undefined ||
        (game.division.id === team.division &&
          game.summary !== null &&
          [game.summary.teams.A.name, game.summary.teams.B.name].includes(team.name))),
  );

/** The divisions that have games, and the teams that have played in each, all by name. */
export function teamsByDivision(
  games: readonly GameListing[],
): { division: Division; teams: string[] }[] {
  const found = new Map<string, { division: Division; names: Set<string> }>();
  for (const { division, summary } of games) {
    const { names } = found.get(division.id) ?? { names: new Set<string>() };
    if (summary) names.add(summary.teams.A.name).add(summary.teams.B.name);
    found.set(division.id, { division, names });
  }
  return [...found.values()]
    .map(({ division, names }) => ({
      division,
      teams: [...names].sort((a, b) => a.localeCompare(b)),
    }))
    .sort(byDivision);
}
