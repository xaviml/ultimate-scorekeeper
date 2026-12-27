import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyEvent,
  createEvent,
  emptyReplay,
  replayGame,
  type GameEvent,
  type GameReplay,
} from '../gameEvent';
import {
  canDeleteLogEntry,
  capTargetOptions,
  createInitialState,
  defaultConfig,
  logEditKind,
  rosterTeams,
} from '../gameReducer';
import type { Action, CallKind, GameConfig, GameState, LogEdit, LogEntry, TeamId } from '../types';
import { play as gameReducer } from './play';

const T0 = Date.UTC(2026, 11, 26, 10, 0);
const GAMES = 60;

type Recordable = Exclude<Action, { type: 'TICK' | 'BACK_TO_CONFIG' }>;

/** What travels between devices is text, so every comparison and every resend goes through it. */
const sent = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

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
  /** Seeded, so a game that fails fails again. */
  function randomness(seed: number) {
    let a = seed;
    const next = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
      chance: (p: number) => next() < p,
      int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
      pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)],
    };
  }
  type Random = ReturnType<typeof randomness>;

  const roster = (team: string) =>
    Array.from({ length: 9 }, (_, i) => ({
      id: `${team}${i}`,
      number: `${i}`,
      name: `${team} ${i}`,
    }));

  function randomConfig(r: Random): GameConfig {
    const statsMode = r.pick(['none', 'teams', 'players', 'players', 'players'] as const);
    return {
      ...defaultConfig,
      division: r.pick(['mixed', 'open'] as const),
      mixedRule: r.pick(['A', 'A', 'B'] as const),
      startingOffense: r.pick(['A', 'B'] as const),
      winConditionsEnabled: r.chance(0.85),
      targetScore: r.pick([5, 9, 15]),
      halfTimeEnabled: r.chance(0.8),
      halfScore: r.pick([3, 4]),
      timeLimitMinutes: r.pick([15, 30, 100]),
      halfTimeLimitMinutes: r.pick([5, 12, 55]),
      endCap: r.pick([
        { kind: 'none' },
        { kind: 'cap', plus: 1 },
        { kind: 'cap', plus: 2 },
        { kind: 'conditional', plus: 1, minDiff: 2 },
      ] as const),
      halfCap: r.pick([{ kind: 'none' }, { kind: 'cap', plus: 1 }] as const),
      waterBreaks: { enabled: r.chance(0.5), atScores: [2, 6], durationSeconds: 60 },
      statsMode,
      trackedTeam: r.pick(['A', 'A', 'B', null] as const),
      trackTurnovers: r.chance(0.85),
      trackTurnoverPlayers: r.chance(0.5),
      trackPasses: r.chance(0.8),
      lines: { ...defaultConfig.lines, enabled: r.chance(0.7) },
      players: { A: roster('a'), B: roster('b') },
    };
  }

  const KINDS: CallKind[] = ['foul', 'pick', 'stallOut', 'discDown'];

  /** Another answer to the question a log row asks. */
  function randomEdit(r: Random, s: GameState, row: LogEntry): LogEdit | null {
    const team = r.pick(['A', 'B'] as const);
    const player = (t: TeamId) => r.pick([undefined, ...s.config.players[t].map((p) => p.id)]);
    switch (logEditKind(s, row)) {
      case 'goalPlayers':
        return { kind: 'goalPlayers', scorerId: player(row.team!), callahan: r.chance(0.3) };
      case 'turnoverPlayers':
        return { kind: 'turnoverPlayers', turnoverId: player(row.team!) };
      case 'team':
        return { kind: 'team', team };
      case 'callResolution':
        return { kind: 'callResolution', team, resolution: r.pick(['contested', 'retracted']) };
      case 'injury':
        return { kind: 'injury', team };
      case 'note':
        return { kind: 'note', text: `corrected ${r.int(1, 99)}` };
      default:
        return null;
    }
  }

  /** What moves the game on from where it is. */
  function play(r: Random, s: GameState): Recordable {
    if (s.phase === 'report') return { type: 'BACK_TO_GAME' };
    if (s.pendingStoppage) return { type: 'STOPPAGE_RESOLVED' };
    if (s.status === 'paused') return { type: 'SOTG_TOGGLE' };
    if (s.pendingCall)
      return { type: 'CALL_RESOLVED', resolution: r.pick(['accepted', 'accepted', 'contested']) };
    switch (s.status) {
      case 'notStarted':
      case 'awaitingStart':
        return { type: 'BEGIN_PLAY' };
      case 'awaitingPull':
        return { type: 'PULL_THROWN' };
      case 'timeout':
        return { type: 'TIMEOUT_END' };
      case 'halftime':
        return { type: 'HALFTIME_END' };
      case 'waterBreak':
        return { type: 'WATER_BREAK_END' };
      case 'finished':
        return { type: 'OPEN_REPORT' };
      default:
        return r.pick<Recordable>([
          { type: 'PASS' },
          { type: 'PASS' },
          { type: 'PASS' },
          { type: 'TURNOVER' },
          { type: 'TURNOVER', turnoverId: r.pick(['a1', 'b1']) },
          { type: 'GOAL', team: r.pick(['A', 'B']) },
          { type: 'GOAL', team: r.pick(['A', 'B']) },
          { type: 'CALL_MADE', kind: r.pick(KINDS), team: r.pick(['A', 'B']) },
        ]);
    }
  }

  /** Anything else a scorekeeper can tap, at the right moment or not. */
  function meddle(r: Random, s: GameState, mint: () => string): Recordable {
    const team = r.pick(['A', 'B'] as const);
    const squad = s.config.players[team].map((p) => p.id);
    const line = (s.config.players[s.config.trackedTeam ?? 'A'] ?? [])
      .map((p) => p.id)
      .filter(() => r.chance(0.7));
    const newest = s.log[s.log.length - 1] as LogEntry | undefined;
    const options: Recordable[] = [
      { type: 'UNDO_GOAL', team },
      { type: 'UNDO_GOAL', team: s.points[s.points.length - 1]?.scoredBy ?? team },
      { type: 'UNDO_TURNOVER' },
      { type: 'UNDO_PASS' },
      { type: 'UNDO_PASS' },
      { type: 'TRAVEL', team },
      { type: 'NOTE', text: `note ${r.int(1, 99)}` },
      { type: 'TIMEOUT_START', team },
      { type: 'STOPPAGE', kind: 'technical', team },
      {
        type: 'STOPPAGE',
        kind: 'injury',
        players: squad.length ? [{ team, playerId: r.pick(squad) }] : [],
      },
      { type: 'SOTG_TOGGLE', silent: r.chance(0.5), team },
      { type: 'WATER_BREAK_START' },
      { type: 'REVEAL_NEXT_RATIO' },
      { type: 'SHOW_RATIO_SIGNAL' },
      { type: 'ADD_PLAYER', team, id: mint(), number: `${r.int(10, 99)}`, name: 'New' },
      { type: 'REMOVE_PLAYER', team, id: squad.length ? r.pick(squad) : 'nobody' },
      { type: 'SET_PLAYER_GENDER', team, id: r.pick(['a1', 'b1']), gender: 'female' },
      { type: 'SET_LINE', playerIds: line },
      { type: 'SET_NEXT_LINE', playerIds: line, lineName: 'O1' },
      { type: 'CLEAR_NEXT_LINE' },
      { type: 'SET_SAVED_LINES', lines: [{ id: mint(), name: 'O1', playerKeys: ['1|a 1'] }] },
      ...(newest && canDeleteLogEntry(s, newest)
        ? [{ type: 'DELETE_LOG_ENTRY', id: newest.id } as const]
        : []),
    ];
    if (r.chance(0.05)) return { type: 'END_GAME' };
    if (r.chance(0.05))
      return {
        type: 'EDIT_GAME_INFO',
        fieldNumber: `${r.int(1, 9)}`,
        teams: { A: { name: 'Ravens', color: '#111111' }, B: { name: 'Foxes', color: '#eeeeee' } },
        load: { [team]: { players: [{ id: mint(), number: '8', name: 'Loaded' }], lines: [] } },
      };
    for (const which of ['game', 'half'] as const) {
      const targets = capTargetOptions(s, which);
      if (targets.length && r.chance(0.3))
        return { type: 'SET_CAP_TARGET', which, target: r.pick(targets) };
    }
    const scorer = s.points[s.points.length - 1]?.scoredBy;
    if (scorer && rosterTeams(s.config).includes(scorer) && r.chance(0.3))
      return {
        type: 'SET_GOAL_PLAYERS',
        team: scorer,
        scorerId: r.pick([null, ...s.config.players[scorer].map((p) => p.id)]),
        assistId: null,
      };
    if (s.log.length && r.chance(0.3)) {
      const row = r.pick(s.log);
      const edit = randomEdit(r, s, row);
      if (edit) return { type: 'EDIT_LOG_ENTRY', id: row.id, edit };
    }
    return r.pick(options);
  }

  /**
   * Scores a whole game the way the app does, straight on the reducer: a heartbeat
   * at irregular moments, and one more right before each action. The events are only
   * written down on the side, so nothing here depends on the code being tested.
   */
  function scoreGame(seed: number) {
    const r = randomness(seed);
    const gameId = `game-${seed}`;
    let nowMs = T0 + seed * 86_400_000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => nowMs);
    let minted = 0;
    const mint = () => `player-${seed}-${minted++}`;

    let live: GameState = { ...createInitialState(), id: gameId };
    let written = emptyReplay(gameId);
    /** The live game after some of the events, to compare against a partial replay. */
    const checkpoints: { events: number; state: GameState }[] = [];

    const act = (action: Recordable) => {
      live = gameReducer(live, { type: 'TICK', now: nowMs });
      live = gameReducer(live, action);
      const event = createEvent(written, action, {
        atMs: nowMs,
        control: 1,
        id: `event-${seed}-${written.events.length + 1}`,
      });
      if (!event) return;
      written = applyEvent(written, deepFreeze(sent(event)));
      if (r.chance(0.1)) checkpoints.push({ events: event.order, state: live });
    };
    const wait = (ms: number) => {
      const until = nowMs + ms;
      while (nowMs < until) {
        // A hidden tab goes minutes without a heartbeat; a visible one, about a second.
        nowMs = Math.min(until, nowMs + (r.chance(0.02) ? 180_000 : r.int(900, 1_400)));
        live = gameReducer(live, { type: 'TICK', now: nowMs });
      }
      nowMs += r.int(0, 999);
    };

    const scheduled = r.chance(0.3);
    const config = randomConfig(r);
    act({
      type: 'START_GAME',
      config,
      startingAtMs: scheduled ? nowMs + 90_000 : undefined,
      timeZone: 'Australia/Sydney',
    });
    if (scheduled) wait(r.pick([30_000, 100_000]));
    for (let i = 0; i < 350 && live.status !== 'finished'; i++) {
      act(r.chance(0.35) ? meddle(r, live, mint) : play(r, live));
      wait(r.chance(0.08) ? r.int(60_000, 200_000) : r.int(300, 12_000));
    }
    if (live.status !== 'finished') act({ type: 'END_GAME' });
    // Corrections made once it is over: a rename, and the attribution of what is logged.
    act({
      type: 'EDIT_GAME_INFO',
      fieldNumber: '7',
      teams: { A: { name: 'Owls', color: '#123456' }, B: { name: 'Crows', color: '#654321' } },
    });
    act({ type: 'OPEN_REPORT' });
    for (const row of live.log.slice(0, 10)) {
      const edit = randomEdit(r, live, row);
      if (edit) act({ type: 'EDIT_LOG_ENTRY', id: row.id, edit });
    }
    checkpoints.push({ events: written.events.length, state: live });
    clock.mockRestore();
    return { gameId, events: sent(written.events), checkpoints };
  }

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
  function record(replay: GameReplay, ...actions: Recordable[]): GameReplay {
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
    const edits: Recordable[] = [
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
