import { describe, expect, it } from 'vitest';
import { gameOnScreen, receiveEvents } from '../followGame';
import {
  advanceClock,
  applyEvent,
  emptyReplay,
  recordAction,
  replayGame,
  type GameEvent,
  type GameReplay,
  type RecordableAction,
} from '../gameEvent';
import { defaultConfig } from '../gameReducer';
import type { GameConfig, GameState, LogEntry } from '../types';
import { deepFreeze, randomness, scoreGame, sent, T0 } from './randomGames';

const SECOND = 1000;
const MINUTE = 60 * SECOND;

describe('following random games', () => {
  const games = Array.from({ length: 40 }, (_, i) => [100 + i, scoreGame(100 + i)] as const);

  it.each(games)('game %i looks the same on both screens between events', (_seed, game) => {
    let confirmed = emptyReplay(game.gameId);
    for (const { events, atMs, state } of game.screens.filter((_, i) => i % 10 === 0)) {
      for (const event of game.events.slice(confirmed.events.length, events)) {
        confirmed = deepFreeze(receiveEvents(confirmed, [event]).confirmed);
        // The screen runs well past the next event before that one arrives.
        for (const late of [SECOND, 20 * SECOND, 5 * MINUTE])
          gameOnScreen(confirmed, event.atMs + late);
      }
      expect(sent(gameOnScreen(confirmed, atMs))).toEqual(sent(state));
    }
  });

  it.each(games)('game %i survives delays, repeats and disorder', (seed, game) => {
    const r = randomness(seed);
    // Each event arrives once or twice, from at once to minutes later.
    const arrivals = game.events
      .flatMap((event) => (r.chance(0.2) ? [event, event] : [event]))
      .map((event) => ({
        event,
        atMs: event.atMs + (r.chance(0.05) ? r.int(1, 5) * MINUTE : r.int(100, 15_000)),
      }))
      .sort((a, b) => a.atMs - b.atMs);

    let confirmed = emptyReplay(game.gameId);
    const received: GameEvent[] = [];
    let gaps = 0;
    while (arrivals.length) {
      const batch = arrivals.splice(0, r.int(1, 6));
      received.push(...batch.map((a) => a.event).reverse());
      const result = receiveEvents(confirmed, received);
      confirmed = deepFreeze(result.confirmed);

      const orders = new Set(received.map((e) => e.order));
      let firstMissing = 1;
      while (orders.has(firstMissing)) firstMissing++;
      const isGap = Math.max(...orders) > firstMissing;
      if (isGap) gaps++;
      expect(result.missingFrom).toBe(isGap ? firstMissing : null);
      expect(confirmed.events).toHaveLength(firstMissing - 1);

      gameOnScreen(confirmed, batch[batch.length - 1].atMs + r.int(0, 90) * SECOND);
    }
    expect(gaps).toBeGreaterThan(0);
    expect(confirmed.events).toEqual(game.events);
    const { state } = game.checkpoints[game.checkpoints.length - 1];
    expect(sent(confirmed.state)).toEqual(sent(state));
  });
});

describe('an event that arrives late', () => {
  const config: GameConfig = {
    ...defaultConfig,
    targetScore: 15,
    halfScore: 8,
    timeLimitMinutes: 10,
    halfTimeLimitMinutes: 5,
    halfTimeEnabled: false,
    endCap: { kind: 'cap', plus: 1 },
    statsMode: 'teams',
    trackTurnovers: true,
  };

  /** The scorekeeper's phone: each action at its second of the game. */
  function score(taps: [seconds: number, action: RecordableAction][], setup = config) {
    return taps.reduce(
      (game, [seconds, action], i) =>
        recordAction(game, action, { atMs: T0 + seconds * SECOND, control: 1, id: `e${i + 3}` }),
      [{ type: 'START_GAME', config: setup } as const, { type: 'BEGIN_PLAY' } as const].reduce(
        (game: GameReplay, action, i) =>
          recordAction(game, action, { atMs: T0, control: 1, id: `e${i + 1}` }),
        emptyReplay('g'),
      ),
    );
  }

  /**
   * Follows `real` with its last event held back until `arrives`. Gives what was on
   * screen just before it arrived, and just after.
   */
  function holdBackLast(real: GameReplay, arrives: number) {
    const atMs = T0 + arrives * SECOND;
    const events = sent(real.events);
    const last = events[events.length - 1];
    const { confirmed } = receiveEvents(emptyReplay('g'), events.slice(0, -1));
    const before = gameOnScreen(confirmed, atMs);
    const after = receiveEvents(confirmed, [last]).confirmed;
    const scorekeeper = advanceClock(real, atMs).state;
    expect(sent(gameOnScreen(after, atMs))).toEqual(sent(scorekeeper));
    // What must not be done: adding the event to the game on screen.
    const drifted = applyEvent(advanceClock(confirmed, atMs), last);
    expect(sent(advanceClock(drifted, atMs).state)).not.toEqual(sent(scorekeeper));
    return { before, after: gameOnScreen(after, atMs) };
  }
  const row = (state: GameState, type: LogEntry['type']) => state.log.find((e) => e.type === type);

  it('puts a goal scored just before the cap before the cap', () => {
    const real = score([
      [20, { type: 'PULL_THROWN' }],
      [598, { type: 'GOAL', team: 'A' }],
    ]);
    const { before, after } = holdBackLast(real, 610);
    expect(row(before, 'timeCap')?.gameSeconds).toBe(600);
    expect(before.scores).toEqual({ A: 0, B: 0 });

    expect(after.scores).toEqual({ A: 1, B: 0 });
    expect(after.points[0].durationSeconds).toBe(578);
    const types = after.log.map((e) => e.type);
    expect(types.indexOf('goal')).toBeLessThan(types.indexOf('timeCap'));
    expect(after.gameSeconds).toBe(610);
  });

  it('takes back a timeout that ended on screen', () => {
    // An injury is called just before the timeout is over, which holds it. One called
    // after the pull lasts 15 seconds more.
    const over = 30 + config.timeouts.durationSeconds + 15;
    const real = score([
      [20, { type: 'PULL_THROWN' }],
      [30, { type: 'TIMEOUT_START', team: 'A' }],
      [over - 2, { type: 'STOPPAGE', kind: 'injury' }],
    ]);
    const { before, after } = holdBackLast(real, over + 5);
    expect(before.status).toBe('live');
    expect(after.status).toBe('timeout');
    expect(after.pendingStoppage?.elapsedSeconds).toBe(7);
  });

  it('takes back a half-time that ended on screen', () => {
    const setup = { ...config, halfTimeEnabled: true, halfScore: 1, halfTimeLimitMinutes: 9 };
    const over = 60 + setup.halfTimeBreakSeconds;
    const real = score(
      [
        [20, { type: 'PULL_THROWN' }],
        [60, { type: 'GOAL', team: 'A' }],
        [over - 2, { type: 'STOPPAGE', kind: 'injury' }],
      ],
      setup,
    );
    const { before, after } = holdBackLast(real, over + 5);
    expect(before.status).toBe('awaitingPull');
    expect(after.status).toBe('halftime');
  });

  it('undoes a goal, with the point still running from where it was', () => {
    const real = score([
      [20, { type: 'PULL_THROWN' }],
      [30, { type: 'TURNOVER' }],
      [50, { type: 'GOAL', team: 'A' }],
      [55, { type: 'UNDO_GOAL', team: 'A' }],
    ]);
    const { before, after } = holdBackLast(real, 90);
    expect(before.scores.A).toBe(1);
    expect(after.scores.A).toBe(0);
    expect(after.points).toHaveLength(0);
    expect(after.status).toBe('live');
    expect(after.pointTurnovers).toBe(1);
  });

  describe('the game received', () => {
    const real = score([
      [20, { type: 'PULL_THROWN' }],
      [30, { type: 'TURNOVER' }],
      [50, { type: 'GOAL', team: 'A' }],
    ]);
    const { events } = real;
    const upTo = (order: number) => replayGame('g', events.slice(0, order));

    it('is left as it was by events it already has', () => {
      const game = upTo(5);
      const result = receiveEvents(game, [events[4], events[0], events[4]]);
      expect(result).toEqual({ confirmed: game, missingFrom: null, newerVersion: false });
      expect(result.confirmed).toBe(game);
      expect(receiveEvents(game, []).confirmed).toBe(game);
    });

    it('says where a gap starts, and goes on once it is filled', () => {
      const { confirmed, missingFrom } = receiveEvents(upTo(1), [events[4], events[1]]);
      expect(missingFrom).toBe(3);
      expect(confirmed.state).toEqual(upTo(2).state);
      const filled = receiveEvents(confirmed, events.slice(missingFrom! - 1));
      expect(filled.missingFrom).toBeNull();
      expect(filled.confirmed.state).toEqual(real.state);
    });

    it('stops at an event from a newer version', () => {
      for (const newer of [{ v: 2 }, { rules: 2 }]) {
        const batch = [events[2], { ...events[3], ...newer }, events[4]];
        const result = receiveEvents(upTo(2), batch);
        expect(result.newerVersion).toBe(true);
        expect(result.missingFrom).toBeNull();
        expect(result.confirmed.state).toEqual(upTo(3).state);
        expect(gameOnScreen(result.confirmed, T0 + 40 * SECOND).gameSeconds).toBe(40);
      }
    });

    it('asks for what is missing before saying a newer version is needed', () => {
      const result = receiveEvents(upTo(2), [{ ...events[4], v: 2 }]);
      expect(result).toMatchObject({ missingFrom: 3, newerVersion: false });
    });

    it('refuses two different events in one position', () => {
      expect(() => receiveEvents(upTo(5), [{ ...events[3], id: 'other' }])).toThrow('order 4');
    });

    it('is never shown earlier than its last event', () => {
      const game = upTo(5);
      expect(gameOnScreen(game, T0)).toEqual(gameOnScreen(game, events[4].atMs));
      expect(gameOnScreen(game, T0).gameSeconds).toBe(50);
    });

    it('is a game not set up yet until its first event', () => {
      expect(gameOnScreen(emptyReplay('g'), T0).phase).toBe('config');
    });
  });
});
