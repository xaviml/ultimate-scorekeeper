import { vi } from 'vitest';
import { applyEvent, createEvent, emptyReplay, type RecordableAction } from '../gameEvent';
import {
  canDeleteLogEntry,
  capTargetOptions,
  createInitialState,
  defaultConfig,
  logEditKind,
  rosterTeams,
} from '../gameReducer';
import type { CallKind, GameConfig, GameState, LogEdit, LogEntry, TeamId } from '../types';
import { play as gameReducer } from './play';

/** Random games scored straight on the reducer, with the events they leave behind. */

export const T0 = Date.UTC(2026, 11, 26, 10, 0);

/** What travels between devices is text, so every comparison and every resend goes through it. */
export const sent = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

/** Seeded, so a game that fails fails again. */
export function randomness(seed: number) {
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
function play(r: Random, s: GameState): RecordableAction {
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
      return r.pick<RecordableAction>([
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
function meddle(r: Random, s: GameState, mint: () => string): RecordableAction {
  const team = r.pick(['A', 'B'] as const);
  const squad = s.config.players[team].map((p) => p.id);
  const line = (s.config.players[s.config.trackedTeam ?? 'A'] ?? [])
    .map((p) => p.id)
    .filter(() => r.chance(0.7));
  const newest = s.log[s.log.length - 1] as LogEntry | undefined;
  const options: RecordableAction[] = [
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
export function scoreGame(seed: number) {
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
  /** The live game between two events, as the scorekeeper's screen showed it. */
  const screens: { events: number; atMs: number; state: GameState }[] = [];

  const act = (action: RecordableAction) => {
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
    screens.push({ events: written.events.length, atMs: nowMs, state: live });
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
  return { gameId, events: sent(written.events), checkpoints, screens };
}
