import { defaultConfig, type GameEvent } from '@scorekeeper/core';
import { demoEvents } from '../demo/games';

/*
 * What the load test (script.ts) plays: the preview's demo games, which go through the
 * rules at about the pace of a real one.
 */

/** Everything a division can record but who turned it over: as many taps as there can be. */
export const STATS = { goals: true, turnovers: true, turnoverPlayers: false, passes: true };
/** The app's own defaults. The server takes from them what is a division's to set. */
export const RULES = { ...defaultConfig, division: 'open' as const };

/** An address may register 60 games a minute, and a round is started over two. */
export const MAX_SCOREKEEPERS = 80;
const ROUND_STARTS_OVER_SECONDS = 120;
const BETWEEN_GAMES_SECONDS = 300;
const PLAYERS = 20;

/** A team of a scorekeeper's games. Each has two of its own, as no team plays two at once. */
export const team = (scorekeeper: number, side: 'A' | 'B') => ({
  name: `LOAD ${scorekeeper + 1}${side}`,
  color: side === 'A' ? '#d94141' : '#2f6fd9',
  players: Array.from({ length: PLAYERS }, (_, i) => ({
    id: `load-${scorekeeper}-${side}-${i}`,
    number: String(i + 1),
    name: `Player ${i + 1}`,
  })),
});

export interface LoadGame {
  scorekeeper: number;
  /** Seconds from the start of the test to its first event. */
  startsAt: number;
  endsAt: number;
  /** Their `atMs` count from the game's first event. */
  events: GameEvent[];
}

/** A whole game. `seed` gives each its own course. */
export function playedGame(scorekeeper: number, startsAt: number, seed: string): LoadGame {
  const events = demoEvents(
    {
      gameId: seed,
      rules: RULES,
      field: String(scorekeeper + 1),
      teams: { A: team(scorekeeper, 'A'), B: team(scorekeeper, 'B') },
      atMs: 0,
      end: { kind: 'finished' },
    },
    0,
  );
  const first = events[0]!.atMs;
  return {
    scorekeeper,
    startsAt,
    endsAt: startsAt + (events.at(-1)!.atMs - first) / 1000,
    events: events.map((event) => ({ ...event, atMs: event.atMs - first })),
  };
}

/** The games of a test: each scorekeeper's, one after another until the time is up. */
export function schedule(scorekeepers: number, seconds: number): LoadGame[] {
  const games: LoadGame[] = [];
  for (let s = 0; s < scorekeepers; s++) {
    let startsAt = (s * Math.min(ROUND_STARTS_OVER_SECONDS, seconds / 4)) / scorekeepers;
    for (let round = 1; startsAt < seconds; round++) {
      const game = playedGame(s, startsAt, `load game ${s} of round ${round}`);
      games.push(game);
      startsAt = game.endsAt + BETWEEN_GAMES_SECONDS;
    }
  }
  return games;
}
