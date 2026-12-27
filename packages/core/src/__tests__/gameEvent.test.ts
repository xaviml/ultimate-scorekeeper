import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyEvent,
  createEvent,
  emptyReplay,
  replayGame,
  type GameEvent,
  type GameReplay,
  type RecordableAction,
} from '../gameEvent';
import { defaultConfig } from '../gameReducer';
import type { GameConfig, LogEntry } from '../types';
import { scoreGame, sent, T0 } from './randomGames';

const GAMES = 60;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Reads the clock and mints ids unlike the phone that scored: neither may matter. */
function onAnotherDevice<T>(work: () => T): T {
  let n = 0;
  vi.stubGlobal('crypto', { randomUUID: () => `another-device-${n++}` });
  const now = vi.spyOn(Date, 'now').mockImplementation(() => {
    throw new Error('a replay must not read the clock');
  });
  try {
    return work();
  } finally {
    now.mockRestore();
    vi.unstubAllGlobals();
  }
}

describe('replaying random games', () => {
  const games = Array.from({ length: GAMES }, (_, seed) => scoreGame(seed));

  it.each(games.map((game, seed) => [seed, game] as const))(
    'game %i is rebuilt exactly, at every point of it',
    (_seed, { gameId, events, checkpoints }) => {
      onAnotherDevice(() => {
        let replay = emptyReplay(gameId);
        for (const { events: count, state } of checkpoints) {
          replay = events.slice(replay.events.length, count).reduce(applyEvent, replay);
          expect(sent(replay.state)).toEqual(sent(state));
        }
        // Late, repeated and out of order, it is still the same game.
        const messy = [...events, ...events].reverse();
        expect(replayGame(gameId, messy).state).toEqual(replay.state);
      });
    },
  );

  it('covers every action and every kind of log row', () => {
    const all = <T extends string>(kinds: Record<T, true>) => Object.keys(kinds).sort();
    const actions = new Set(games.flatMap((g) => g.events.map((e) => e.action.type)));
    const rows = new Set(
      games.flatMap((g) => g.checkpoints.flatMap((c) => c.state.log.map((e) => e.type))),
    );
    // Typed as complete records, so a new action or log row has to be added here.
    expect([...actions].sort()).toEqual(
      all<GameEvent['action']['type']>({
        START_GAME: true,
        BEGIN_PLAY: true,
        PULL_THROWN: true,
        GOAL: true,
        UNDO_GOAL: true,
        REVEAL_NEXT_RATIO: true,
        SHOW_RATIO_SIGNAL: true,
        TIMEOUT_START: true,
        TIMEOUT_END: true,
        STOPPAGE: true,
        STOPPAGE_RESOLVED: true,
        TURNOVER: true,
        UNDO_TURNOVER: true,
        PASS: true,
        UNDO_PASS: true,
        TRAVEL: true,
        CALL_MADE: true,
        CALL_RESOLVED: true,
        NOTE: true,
        SOTG_TOGGLE: true,
        HALFTIME_END: true,
        WATER_BREAK_START: true,
        WATER_BREAK_END: true,
        SET_CAP_TARGET: true,
        END_GAME: true,
        OPEN_REPORT: true,
        BACK_TO_GAME: true,
        EDIT_GAME_INFO: true,
        ADD_PLAYER: true,
        REMOVE_PLAYER: true,
        SET_PLAYER_GENDER: true,
        SET_LINE: true,
        SET_NEXT_LINE: true,
        CLEAR_NEXT_LINE: true,
        SET_SAVED_LINES: true,
        SET_GOAL_PLAYERS: true,
        EDIT_LOG_ENTRY: true,
        DELETE_LOG_ENTRY: true,
      }),
    );
    expect([...rows].sort()).toEqual(
      all<LogEntry['type']>({
        gameStart: true,
        goal: true,
        undo: true,
        latePull: true,
        timeout: true,
        timeoutEnd: true,
        stoppage: true,
        stoppageResolved: true,
        stoppageClockStopped: true,
        turnover: true,
        undoTurnover: true,
        travel: true,
        call: true,
        callResolved: true,
        note: true,
        sotgStart: true,
        sotgEnd: true,
        pauseStart: true,
        pauseEnd: true,
        halftimeStart: true,
        halftimeEnd: true,
        waterBreakStart: true,
        waterBreakEnd: true,
        timeCap: true,
        halfTimeCap: true,
        capTargetSet: true,
        gameEnd: true,
      }),
    );
  });
});

describe('events', () => {
  const config: GameConfig = {
    ...defaultConfig,
    targetScore: 2,
    halfTimeEnabled: false,
    statsMode: 'players',
    trackTurnovers: true,
    trackPasses: true,
    players: { A: [{ id: 'a1', number: '1', name: 'Ada' }], B: [] },
  };

  /** Records each action ten seconds after the last one. Refused actions are an error. */
  function record(replay: GameReplay, ...actions: RecordableAction[]): GameReplay {
    return actions.reduce((game, action) => {
      const order = game.events.length + 1;
      const event = createEvent(game, action, {
        id: `e${order}`,
        atMs: T0 + order * 10_000,
        control: 1,
      });
      if (!event) throw new Error(`${action.type} was refused`);
      return applyEvent(game, event);
    }, replay);
  }
  const live = () =>
    record(
      emptyReplay('g'),
      { type: 'START_GAME', config },
      { type: 'BEGIN_PLAY' },
      { type: 'PULL_THROWN' },
    );
  const lastEvent = (replay: GameReplay) => replay.events[replay.events.length - 1];

  it('carries its own id, order, time, control number and versions', () => {
    expect(lastEvent(live())).toEqual({
      v: 1,
      id: 'e3',
      order: 3,
      atMs: T0 + 30_000,
      control: 1,
      rules: 1,
      action: { type: 'PULL_THROWN' },
    });
  });

  it('runs the clock up to an event before applying it', () => {
    const { state } = record(live(), { type: 'GOAL', team: 'A' });
    expect(state.points[0].durationSeconds).toBe(10);
    expect(state.log[state.log.length - 1].atMs).toBe(T0 + 40_000);
  });

  it('is not created for what the rules refuse', () => {
    const between = record(live(), { type: 'GOAL', team: 'A' });
    const meta = { atMs: T0 + 50_000, control: 1 };
    expect(createEvent(between, { type: 'GOAL', team: 'A' }, meta)).toBeNull();
    expect(createEvent(between, { type: 'UNDO_GOAL', team: 'B' }, meta)).toBeNull();
  });

  it('changes nothing when it arrives again, whatever it says the second time', () => {
    const game = record(live(), { type: 'GOAL', team: 'A' });
    expect(applyEvent(game, lastEvent(game))).toBe(game);
    const altered: GameEvent = { ...lastEvent(game), action: { type: 'GOAL', team: 'B' } };
    expect(applyEvent(game, altered)).toBe(game);
  });

  it('is refused when one is missing before it, or a newer version wrote it', () => {
    const { events } = live();
    expect(() => replayGame('g', [events[0], events[2]])).toThrow('expected 2');
    const next = { ...events[2], id: 'next', order: 4 };
    expect(() => applyEvent(live(), { ...next, v: 2 })).toThrow('newer version');
    expect(() => applyEvent(live(), { ...next, rules: 2 })).toThrow('newer version');
  });

  it('undoes by the id of what it undoes, and keeps both', () => {
    let game = record(live(), { type: 'PASS' }, { type: 'TURNOVER' }, { type: 'PASS' });
    game = record(game, { type: 'UNDO_PASS' });
    expect(lastEvent(game).action).toEqual({ type: 'UNDO_PASS', target: 'e6' });
    game = record(game, { type: 'UNDO_TURNOVER' });
    expect(lastEvent(game).action).toEqual({ type: 'UNDO_TURNOVER', target: 'e5' });
    // Back in the first possession, whose pass is the one left to undo.
    game = record(game, { type: 'UNDO_PASS' });
    expect(lastEvent(game).action).toEqual({ type: 'UNDO_PASS', target: 'e4' });
    expect(game.events).toHaveLength(9);
  });

  it('finds what is left to undo behind an undone goal', () => {
    const game = record(
      live(),
      { type: 'TURNOVER' }, // e4
      { type: 'GOAL', team: 'B' }, // e5
      { type: 'PULL_THROWN' },
      { type: 'TURNOVER' }, // e7, in the point that goes with the goal
      { type: 'UNDO_GOAL', team: 'B' },
      { type: 'UNDO_TURNOVER' },
    );
    expect(game.events.slice(-2).map((e) => e.action)).toEqual([
      { type: 'UNDO_GOAL', target: 'e5' },
      { type: 'UNDO_TURNOVER', target: 'e4' },
    ]);
  });

  it('does nothing when its target no longer stands', () => {
    const game = record(live(), { type: 'GOAL', team: 'A' }, { type: 'PULL_THROWN' });
    const stale: GameEvent = {
      ...lastEvent(game),
      id: 'stale',
      order: 6,
      action: { type: 'UNDO_GOAL', target: 'e1' },
    };
    const after = applyEvent(game, stale);
    expect(after.state).toEqual(game.state);
    expect(after.events).toHaveLength(6);
  });

  it('tells apart the two rows an accepted stall-out writes', () => {
    let game = record(
      live(),
      { type: 'CALL_MADE', kind: 'stallOut', team: 'B' },
      { type: 'CALL_RESOLVED', resolution: 'accepted' },
    );
    const [call, turnover] = game.state.log.slice(-2);
    expect(turnover.type).toBe('turnover');
    const edits: RecordableAction[] = [
      {
        type: 'EDIT_LOG_ENTRY',
        id: call.id,
        edit: { kind: 'callResolution', team: 'A', resolution: 'accepted' },
      },
      {
        type: 'EDIT_LOG_ENTRY',
        id: turnover.id,
        edit: { kind: 'turnoverPlayers', turnoverId: 'a1' },
      },
    ];
    game = record(game, ...edits);
    expect(game.events.slice(-2).map((e) => 'target' in e.action && e.action.target)).toEqual([
      'e5',
      'e5',
    ]);
    expect(game.state.log.slice(-2)).toMatchObject([{ team: 'A' }, { turnoverId: 'a1' }]);
  });

  it('corrects a finished game with one more event', () => {
    const finished = record(
      live(),
      { type: 'GOAL', team: 'A' },
      { type: 'PULL_THROWN' },
      { type: 'GOAL', team: 'A' },
      { type: 'OPEN_REPORT' },
    );
    expect(finished.state.status).toBe('finished');
    const before = sent(finished.events);
    const corrected = record(finished, {
      type: 'EDIT_LOG_ENTRY',
      id: finished.state.log.find((row) => row.type === 'goal')!.id,
      edit: { kind: 'goalPlayers', scorerId: 'a1' },
    });
    expect(corrected.events.slice(0, -1)).toEqual(before);
    expect(corrected.state.points.map((p) => p.scorerId)).toEqual(['a1', undefined]);
    expect(corrected.state.scores).toEqual(finished.state.scores);
  });
});
