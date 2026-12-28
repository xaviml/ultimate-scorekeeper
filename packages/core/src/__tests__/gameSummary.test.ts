import { describe, expect, it } from 'vitest';
import { gameOnScreen } from '../followGame';
import {
  applyEvent,
  emptyReplay,
  recordAction,
  type GameReplay,
  type RecordableAction,
} from '../gameEvent';
import { defaultConfig } from '../gameReducer';
import { clockSeconds, gameSummary } from '../gameSummary';
import type { GameState } from '../types';
import { scoreGame, T0 } from './randomGames';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

const score = (...taps: [atMs: number, action: RecordableAction][]) =>
  taps.reduce(
    (game: GameReplay, [atMs, action], i) =>
      recordAction(game, action, { atMs: T0 + atMs, control: 1, id: `e${i}` }),
    emptyReplay('g'),
  );
const summaryOf = (game: GameReplay) => gameSummary(game.state)!;

/** What the clock of the game itself shows: a finished one is read where it ended. */
const shownBy = (state: GameState) =>
  state.status === 'finished'
    ? [...state.log].reverse().find((row) => row.type === 'gameEnd')!.gameSeconds
    : state.gameSeconds;

describe('the clock of a summary', () => {
  const games = Array.from({ length: 30 }, (_, i) => [200 + i, scoreGame(200 + i)] as const);
  let openStoppages = 0;

  it.each(games)('of random game %i reads what the game does, whatever is next', (_seed, game) => {
    let replay = emptyReplay(game.gameId);
    game.events.forEach((event, i) => {
      replay = applyEvent(replay, event);
      if (replay.state.pendingStoppage) openStoppages++;
      else if (i % 5 !== 0) return;
      const { clock } = summaryOf(replay);
      for (const late of [0, 999, 30 * SECOND, 119 * SECOND, 121 * SECOND, 10 * MINUTE]) {
        const atMs = event.atMs + late;
        expect(clockSeconds(clock, atMs)).toBe(shownBy(gameOnScreen(replay, atMs)));
      }
    });
  });

  it('was checked in games with open stoppages', () => expect(openStoppages).toBeGreaterThan(20));

  it('starts by itself at a scheduled kickoff', () => {
    const startingAtMs = T0 + 10 * MINUTE + 300;
    const game = score([0, { type: 'START_GAME', config: defaultConfig, startingAtMs }]);
    const { clock, startedAtMs, status } = summaryOf(game);

    expect({ startedAtMs, status }).toEqual({ startedAtMs: startingAtMs, status: 'inProgress' });
    for (const atMs of [T0, startingAtMs - 1, startingAtMs + 5 * SECOND, startingAtMs + HOUR])
      expect(clockSeconds(clock, atMs)).toBe(gameOnScreen(game, atMs).gameSeconds);
    expect(clockSeconds(clock, T0)).toBe(0);
  });

  it('is the same after an event that does not touch it', () => {
    const start: [number, RecordableAction][] = [
      [0, { type: 'START_GAME', config: defaultConfig }],
      [250, { type: 'BEGIN_PLAY' }],
      [10_400, { type: 'PULL_THROWN' }],
    ];
    const goal: [number, RecordableAction] = [40_900, { type: 'GOAL', team: 'A' }];
    expect(summaryOf(score(...start, goal)).clock).toEqual(summaryOf(score(...start)).clock);
  });

  it('does not run for days in a game that nobody ended', () => {
    const game = score(
      [0, { type: 'START_GAME', config: defaultConfig }],
      [0, { type: 'BEGIN_PLAY' }],
    );
    expect(clockSeconds(summaryOf(game).clock, T0 + 72 * HOUR)).toBe(6 * 60 * 60);
  });
});

describe('a summary', () => {
  it('is nothing until the game has teams', () => {
    expect(gameSummary(emptyReplay('g').state)).toBeNull();
  });

  it('tells a game that was left from one the score decided', () => {
    const start: [number, RecordableAction][] = [
      [0, { type: 'START_GAME', config: { ...defaultConfig, targetScore: 1 } }],
      [0, { type: 'BEGIN_PLAY' }],
      [SECOND, { type: 'PULL_THROWN' }],
    ];
    const left = score(...start, [MINUTE, { type: 'END_GAME' }]);
    const won = score(...start, [MINUTE, { type: 'GOAL', team: 'B' }]);

    expect(summaryOf(left)).toMatchObject({
      status: 'left',
      clock: { running: false, seconds: 60 },
    });
    expect(summaryOf(won)).toMatchObject({
      status: 'finished',
      scores: { A: 0, B: 1 },
      clock: { running: false, seconds: 60 },
    });
  });
});
