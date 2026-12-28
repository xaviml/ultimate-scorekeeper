import {
  EVENT_FORMAT,
  RULES_VERSION,
  defaultConfig,
  emptyReplay,
  recordAction,
  replayGame,
} from '@scorekeeper/core';
import type {
  GameConfig,
  GameEvent,
  GameEventAction,
  GameReplay,
  LogEdit,
  LogType,
  PlayerInfo,
  RecordableAction,
} from '@scorekeeper/core';
import { describe, expect, it } from 'vitest';
import { gameConfigSchema, gameRulesSchema, parseGameEvent } from '..';

const T0 = Date.UTC(2026, 11, 27, 10, 0);

/** What arrives is text, whatever the phone had in memory. */
const sent = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const roster = (team: string): PlayerInfo[] =>
  Array.from({ length: 9 }, (_, i) => ({
    id: `${team}${i}`,
    number: `${i}`,
    name: `${team} ${i}`,
    ...(i % 3 ? { gender: i % 2 ? 'male' : 'female' } : {}),
  }));

const config: GameConfig = {
  ...defaultConfig,
  targetScore: 5,
  halfScore: 3,
  timeLimitMinutes: 60,
  halfTimeLimitMinutes: 55,
  waterBreaks: { enabled: true, atScores: [2], durationSeconds: 60 },
  startingTime: { enabled: true, time: '12:01' },
  statsMode: 'players',
  trackedTeam: 'A',
  trackTurnovers: true,
  trackTurnoverPlayers: true,
  trackPasses: true,
  lines: { ...defaultConfig.lines, enabled: true },
  players: { A: roster('a'), B: roster('b') },
};

/** Scores a game tap by tap, as the app does. A tap the rules refuse is an error. */
function scorer(gameId: string) {
  let replay: GameReplay = emptyReplay(gameId);
  let atMs = T0;
  return {
    get replay() {
      return replay;
    },
    wait(minutes: number) {
      atMs += minutes * 60_000;
    },
    tap(...actions: RecordableAction[]) {
      for (const action of actions) {
        atMs += 5_300;
        const { length } = replay.events;
        replay = recordAction(replay, action, { atMs, control: 1 });
        if (replay.events.length === length) throw new Error(`${action.type} was refused`);
      }
    },
    /** The id of the newest row of the log of one type. */
    row(type: LogType) {
      return replay.state.log.filter((row) => row.type === type).slice(-1)[0].id;
    },
  };
}

/** A whole game, with every kind of action and every kind of correction in it. */
function wholeGame() {
  const game = scorer('whole');
  const { tap } = game;
  const line = ['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6'];
  const edit = (type: LogType, change: LogEdit) =>
    tap({ type: 'EDIT_LOG_ENTRY', id: game.row(type), edit: change });

  tap(
    { type: 'START_GAME', config, startingAtMs: T0 + 60_000, timeZone: 'Europe/Madrid' },
    { type: 'SET_SAVED_LINES', lines: [{ id: 'l1', name: 'O1', playerKeys: ['0|a 0'] }] },
    { type: 'ADD_PLAYER', team: 'A', id: 'new', number: '', name: 'Núria' },
    { type: 'SET_PLAYER_GENDER', team: 'A', id: 'new', gender: 'female' },
    { type: 'SET_PLAYER_GENDER', team: 'A', id: 'new', gender: null },
    { type: 'SET_LINE', playerIds: line, lineName: 'O1' },
    { type: 'BEGIN_PLAY' },
    { type: 'PULL_THROWN' },
    { type: 'PASS' },
    { type: 'PASS' },
    { type: 'UNDO_PASS' },
    { type: 'TURNOVER', turnoverId: 'a1', defenseId: 'b1' },
    { type: 'UNDO_TURNOVER' },
    { type: 'TURNOVER' },
  );
  edit('turnover', { kind: 'turnoverPlayers', turnoverId: 'a2' });
  tap(
    { type: 'TRAVEL', team: 'B' },
    { type: 'CALL_MADE', kind: 'stallOut', team: 'A' },
    { type: 'CALL_RESOLVED', resolution: 'accepted' },
  );
  edit('travel', { kind: 'team', team: 'A' });
  edit('callResolved', { kind: 'callResolution', team: 'A', resolution: 'contested' });
  tap(
    { type: 'SET_NEXT_LINE', playerIds: line, lineName: null },
    { type: 'CLEAR_NEXT_LINE' },
    { type: 'SET_NEXT_LINE', playerIds: line },
    { type: 'GOAL', team: 'A' },
    { type: 'UNDO_GOAL', team: 'A' },
    { type: 'GOAL', team: 'A' },
    { type: 'SET_GOAL_PLAYERS', team: 'A', scorerId: 'a1', assistId: null, callahan: true },
    { type: 'REVEAL_NEXT_RATIO' },
    { type: 'SHOW_RATIO_SIGNAL' },
  );
  edit('goal', { kind: 'goalPlayers', scorerId: 'a3', assistId: 'a4' });
  tap({ type: 'NOTE', text: 'A dog 🐕 on the field' });
  edit('note', { kind: 'note', text: 'Two dogs' });
  tap(
    { type: 'DELETE_LOG_ENTRY', id: game.row('note') },
    { type: 'WATER_BREAK_START' },
    { type: 'WATER_BREAK_END' },
    { type: 'TIMEOUT_START', team: 'B' },
    { type: 'TIMEOUT_END' },
    { type: 'STOPPAGE', kind: 'injury', players: [{ team: 'A', playerId: 'a5' }] },
    { type: 'STOPPAGE_RESOLVED' },
  );
  edit('stoppage', { kind: 'injury', players: [{ team: 'B', playerId: 'b5' }] });
  tap(
    { type: 'SOTG_TOGGLE', team: 'A' },
    { type: 'SOTG_TOGGLE' },
    { type: 'REMOVE_PLAYER', team: 'A', id: 'a8' },
    {
      type: 'EDIT_GAME_INFO',
      fieldNumber: 'Beach 2',
      teams: { A: { name: 'Ravens', color: '#111' }, B: { name: 'Foxes', color: 'red' } },
      load: { B: { players: [{ id: 'loaded', number: '8', name: '' }], lines: [] } },
    },
    { type: 'END_GAME' },
    { type: 'BACK_TO_GAME' },
    { type: 'SOTG_TOGGLE' },
    { type: 'PULL_THROWN' },
    { type: 'GOAL', team: 'A' },
    { type: 'WATER_BREAK_END' },
    { type: 'PULL_THROWN' },
    { type: 'GOAL', team: 'A' },
    { type: 'HALFTIME_END' },
  );
  game.wait(60);
  tap(
    { type: 'SET_CAP_TARGET', which: 'game', target: 4 },
    { type: 'PULL_THROWN' },
    { type: 'GOAL', team: 'A' },
    { type: 'OPEN_REPORT' },
  );
  return game.replay;
}

/** The plain game of somebody who only keeps the score: every optional answer missing. */
function scoreOnlyGame() {
  const game = scorer('plain');
  game.tap(
    { type: 'START_GAME', config: { ...defaultConfig, winConditionsEnabled: false } },
    { type: 'BEGIN_PLAY' },
    { type: 'PULL_THROWN' },
    { type: 'CALL_MADE', kind: 'generic' },
    { type: 'CALL_RESOLVED', resolution: 'retracted' },
    { type: 'TRAVEL' },
    { type: 'STOPPAGE', kind: 'technical' },
    { type: 'STOPPAGE_RESOLVED' },
    { type: 'SOTG_TOGGLE', silent: true },
    { type: 'SOTG_TOGGLE' },
    { type: 'GOAL', team: 'B' },
    { type: 'END_GAME' },
  );
  return game.replay;
}

function read(input: unknown): GameEvent {
  const parsed = parseGameEvent(input);
  if (!parsed.ok)
    throw new Error(parsed.reason === 'malformed' ? parsed.error.message : parsed.reason);
  return parsed.event;
}

const event = (action: unknown, envelope: object = {}): unknown => ({
  v: EVENT_FORMAT,
  id: 'e1',
  order: 1,
  atMs: T0,
  control: 1,
  rules: RULES_VERSION,
  action,
  ...envelope,
});
const verdict = (input: unknown) => {
  const parsed = parseGameEvent(input);
  return parsed.ok ? 'ok' : parsed.reason;
};
const start = (changes: object) => event({ type: 'START_GAME', config: { ...config, ...changes } });

describe('events of a game that was played', () => {
  const games = { whole: wholeGame(), plain: scoreOnlyGame() };

  it.each(Object.entries(games))('%s: are read back as they were, and rebuild it', (id, game) => {
    const events = sent(game.events).map(read);
    expect(events).toEqual(sent(game.events));
    expect(sent(replayGame(id, events).state)).toEqual(sent(game.state));
    // The phone's own copy too, where an answer nobody gave is there as undefined.
    expect(game.events.map(verdict)).toEqual(game.events.map(() => 'ok'));
  });

  it('cover every action and every correction of the log', () => {
    const all = <T extends string>(kinds: Record<T, true>) => Object.keys(kinds).sort();
    const actions = games.whole.events.map((e) => e.action);
    const edits = actions.flatMap((a) => (a.type === 'EDIT_LOG_ENTRY' ? [a.edit.kind] : []));
    // Typed as complete records, so a new kind has to be played above.
    expect([...new Set(actions.map((a) => a.type))].sort()).toEqual(
      all<GameEventAction['type']>({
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
    expect([...new Set(edits)].sort()).toEqual(
      all<LogEdit['kind']>({
        goalPlayers: true,
        turnoverPlayers: true,
        team: true,
        callResolution: true,
        injury: true,
        note: true,
      }),
    );
  });

  it('need every part of the envelope', () => {
    const [first] = sent(games.whole.events);
    for (const key of Object.keys(first))
      expect([key, verdict({ ...first, [key]: undefined })]).toEqual([key, 'malformed']);
  });

  it('need every setting of the game', () => {
    for (const key of Object.keys(config))
      expect([key, verdict(start({ [key]: undefined }))]).toEqual([key, 'malformed']);
  });
});

describe('events from another version', () => {
  it('are told apart from malformed ones, whatever else they carry', () => {
    const later = { type: 'SOMETHING_NEW' };
    expect(verdict(event(later, { v: EVENT_FORMAT + 1 }))).toBe('newerVersion');
    expect(verdict(event(later, { rules: RULES_VERSION + 1 }))).toBe('newerVersion');
    expect(verdict({ v: EVENT_FORMAT + 1 })).toBe('newerVersion');
    expect(verdict(event(later))).toBe('malformed');
  });

  it('are malformed when the version is not one', () => {
    for (const v of [0, -1, 1.5, '2', null, 1e300]) {
      expect(verdict(event({ type: 'PASS' }, { v }))).toBe('malformed');
      expect(verdict(event({ type: 'PASS' }, { rules: v }))).toBe('malformed');
    }
  });
});

describe('malformed events', () => {
  it.each([null, undefined, 'PASS', 7, [], {}, [event({ type: 'PASS' })]])('refuses %j', (input) =>
    expect(verdict(input)).toBe('malformed'),
  );

  it.each<[string, object]>([
    ['an empty id', { id: '' }],
    ['a long id', { id: 'x'.repeat(65) }],
    ['order 0', { order: 0 }],
    ['a fractional order', { order: 1.5 }],
    ['an endless order', { order: 1e9 }],
    ['a time as text', { atMs: '2026-12-27' }],
    ['a time no date can hold', { atMs: 8_640_000_000_000_001 }],
    ['control 0', { control: 0 }],
  ])('refuses %s', (_, envelope) =>
    expect(verdict(event({ type: 'PASS' }, envelope))).toBe('malformed'),
  );

  it.each<[string, unknown]>([
    ['no action', undefined],
    ['an action that is not recorded', { type: 'TICK', now: T0 }],
    ['a goal for nobody', { type: 'GOAL' }],
    ['a goal for a third team', { type: 'GOAL', team: 'C' }],
    ['a correction by position', { type: 'DELETE_LOG_ENTRY', id: 3 }],
    ['an undo without its target', { type: 'UNDO_GOAL', team: 'A' }],
    ['an unknown call', { type: 'CALL_MADE', kind: 'spike' }],
    ['an unknown edit', { type: 'EDIT_LOG_ENTRY', target: 'e1', edit: { kind: 'score' } }],
    ['a target past any score', { type: 'SET_CAP_TARGET', which: 'game', target: 100 }],
    ['an oversized note', { type: 'NOTE', text: 'x'.repeat(10_001) }],
    [
      'an oversized name',
      { type: 'ADD_PLAYER', team: 'A', id: 'p', number: '1', name: 'x'.repeat(201) },
    ],
    ['an oversized line', { type: 'SET_LINE', playerIds: Array(501).fill('p') }],
    [
      'too many lines',
      { type: 'SET_SAVED_LINES', lines: Array(201).fill({ id: 'l', name: 'O', playerKeys: [] }) },
    ],
  ])('refuses %s', (_, action) => expect(verdict(event(action))).toBe('malformed'));

  it.each<[string, object]>([
    ['a target of 0', { targetScore: 0 }],
    ['a target of 100', { targetScore: 100 }],
    ['a target that is not a number', { targetScore: null }],
    ['a cap that does not exist', { endCap: { kind: 'cap', plus: 3 } }],
    ['a cap without its number', { endCap: { kind: 'conditional', plus: 1 } }],
    ['a week of game', { timeLimitMinutes: 10_080 }],
    [
      'an endless list of water breaks',
      { waterBreaks: { ...config.waterBreaks, atScores: Array(100).fill(1) } },
    ],
    ['one team', { teams: { A: config.teams.A } }],
    ['an oversized roster', { players: { A: Array(501).fill(roster('a')[0]), B: [] } }],
  ])('refuses a game with %s', (_, changes) => expect(verdict(start(changes))).toBe('malformed'));

  it('drops what it does not know', () => {
    const extra = { ...(event({ type: 'GOAL', team: 'A', points: 7 }) as object), admin: true };
    expect(read(extra)).toEqual(event({ type: 'GOAL', team: 'A' }));
  });
});

describe('what the setup screen lets through', () => {
  const rules = gameRulesSchema.parse(config);

  it('is the rules at both ends of every field', () => {
    const lowest = {
      ...rules,
      targetScore: 1,
      halfScore: 1,
      timeLimitMinutes: 1,
      halfTimeLimitMinutes: 1,
      halfTimeBreakSeconds: 0,
      endCap: { kind: 'none' },
      halfCap: { kind: 'none' },
      timeouts: { ...rules.timeouts, perHalf: 0, perGame: null, durationSeconds: 15 },
      waterBreaks: { enabled: true, atScores: [], durationSeconds: 15 },
    };
    const highest = {
      ...rules,
      targetScore: 99,
      halfScore: 99,
      timeLimitMinutes: 180,
      halfTimeLimitMinutes: 180,
      halfTimeBreakSeconds: 1800,
      endCap: { kind: 'conditional', plus: 2, minDiff: 3 },
      timeouts: { ...rules.timeouts, perHalf: null, perGame: 10, durationSeconds: 300 },
      waterBreaks: {
        enabled: true,
        atScores: Array.from({ length: 99 }, (_, i) => i + 1),
        durationSeconds: 900,
      },
    };
    for (const each of [lowest, highest]) {
      expect(gameRulesSchema.parse(each)).toEqual(each);
      expect(gameConfigSchema.parse({ ...config, ...each })).toEqual({ ...config, ...each });
    }
  });

  it('is only the rules, without the rest of the game', () => {
    expect(Object.keys(rules).sort()).toEqual([
      'endCap',
      'halfCap',
      'halfScore',
      'halfTimeBreakSeconds',
      'halfTimeEnabled',
      'halfTimeLimitMinutes',
      'targetScore',
      'timeLimitMinutes',
      'timeouts',
      'waterBreaks',
      'winConditionsEnabled',
    ]);
  });

  it('is a whole club on the roster, a typed colour and an empty field', () => {
    const club = Array.from({ length: 300 }, (_, i) => ({
      id: `5b0c6a0e-1111-4222-8333-${String(i).padStart(12, '0')}`,
      number: '888',
      name: 'x'.repeat(40),
    }));
    const changes = {
      fieldNumber: '',
      teams: {
        A: { name: 'ß'.repeat(40).toUpperCase(), color: 'rebeccapurple' },
        B: config.teams.B,
      },
      players: { A: club, B: [] },
      startingTime: { enabled: false, time: '' },
    };
    expect(verdict(start(changes))).toBe('ok');
  });
});
