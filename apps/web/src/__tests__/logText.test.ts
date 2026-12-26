import { describe, expect, it } from 'vitest';
import { createInitialState, defaultConfig, gameReducer } from '@scorekeeper/core';
import type { Action, GameConfig, GameState, LogEntry } from '@scorekeeper/core';
import { en } from '../i18n/en';
import type { TFunc } from '../i18n/useT';
import { formatSeconds } from '../state/durationFormat';
import {
  goalPassLine,
  goalPlayersDetail,
  logRow,
  logTextLines,
  pointDurationDetail,
  stoppageDetail,
} from '../state/logText';

const t: TFunc = (key, vars) => {
  let s: string = en[key] ?? String(key);
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
};

const entry = (patch: Partial<LogEntry>): LogEntry => ({
  id: 1,
  wallClock: '10:00:00',
  atMs: 0,
  gameSeconds: 0,
  type: 'stoppage',
  ...patch,
});

describe('stoppageDetail', () => {
  it('shows just the kind when no player is attached', () => {
    const e = entry({ stoppageKind: 'technical' });
    expect(stoppageDetail(e, t)).toBe('Technical');
  });

  // Regression: e.detail (the injured player) and the kind label used to be
  // printed side by side with no separator by the callers, reading as
  // "XaviInjury". stoppageDetail now composes the two itself.
  it('puts a separator between the kind and the injured player, not "XaviInjury"', () => {
    const e = entry({ stoppageKind: 'injury', detail: '#7 Xavi' });
    expect(stoppageDetail(e, t)).toBe('Injury — #7 Xavi');
  });

  it('shows the resolution duration once resolved, with no player repeated', () => {
    const e = entry({ type: 'stoppageResolved', stoppageKind: 'injury', resolutionSeconds: 42 });
    expect(stoppageDetail(e, t)).toBe('Injury — resolved in 42s');
  });

  it('returns nothing for entries with no stoppage kind', () => {
    expect(stoppageDetail(entry({ type: 'note', stoppageKind: undefined }), t)).toBe('');
  });
});

describe('formatSeconds', () => {
  it('drops the minutes below a minute and shows them from a minute up', () => {
    expect(formatSeconds(0)).toBe('0s');
    expect(formatSeconds(25)).toBe('25s');
    expect(formatSeconds(59)).toBe('59s');
    expect(formatSeconds(60)).toBe('1m 0s');
    expect(formatSeconds(90)).toBe('1m 30s');
    expect(formatSeconds(605)).toBe('10m 5s');
  });
});

describe('pointDurationDetail', () => {
  it('prints how long the point took on the goal that ended it', () => {
    expect(pointDurationDetail(entry({ type: 'goal', pointSeconds: 90 }), t)).toBe(' — in 1m 30s');
  });

  // A point with no recorded start says nothing, rather than claiming it took no time.
  it('says nothing without a recorded duration, or on a non-goal', () => {
    expect(pointDurationDetail(entry({ type: 'goal' }), t)).toBe('');
    expect(pointDurationDetail(entry({ type: 'turnover', pointSeconds: 30 }), t)).toBe('');
  });
});

const cfg = (patch: Partial<GameConfig> = {}): GameConfig => ({ ...defaultConfig, ...patch });
function run(state: GameState, ...actions: Action[]): GameState {
  return actions.reduce(gameReducer, state);
}
function liveGame(config = cfg()): GameState {
  const started = gameReducer(createInitialState(config), { type: 'START_GAME', config });
  const begun = gameReducer(started, { type: 'BEGIN_PLAY' });
  return gameReducer(begun, { type: 'PULL_THROWN' });
}

function withRoster(): GameState {
  const config = cfg({
    statsMode: 'players',
    trackTurnovers: true,
    players: {
      A: [
        { id: 'a1', number: '', name: 'Alex' },
        { id: 'a2', number: '', name: 'Sam' },
        { id: 'a3', number: '', name: 'Bench' },
      ],
      B: [{ id: 'b1', number: '', name: 'Jo' }],
    },
  });
  let s = liveGame(config);
  s = gameReducer(s, { type: 'GOAL', team: 'A' });
  s = gameReducer(s, { type: 'SET_GOAL_PLAYERS', team: 'A', scorerId: 'a1', assistId: 'a2' });
  s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'B' });
  s = gameReducer(s, { type: 'SET_GOAL_PLAYERS', team: 'B', scorerId: 'b1', assistId: null });
  s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' });
  s = gameReducer(s, { type: 'SET_GOAL_PLAYERS', team: 'A', scorerId: 'a2', assistId: 'a1' });
  return s;
}

// Regression: removing someone mid-game used to drop them from the log line
// ("0-1 — assist: #12 Liam").
it('still names a player removed from the roster mid-game', () => {
  const s = gameReducer(withRoster(), { type: 'REMOVE_PLAYER', team: 'A', id: 'a1' });
  const goal = s.log.find((e) => e.type === 'goal' && e.team === 'A')!;
  expect(goalPlayersDetail(s, goal, t)).toBe(' — Goal: Alex - Assist: Sam');
});

describe('goalPassLine', () => {
  const goal = (patch: Partial<LogEntry>): LogEntry => ({
    id: 99,
    wallClock: '',
    atMs: 0,
    gameSeconds: 0,
    type: 'goal',
    team: 'A',
    ...patch,
  });

  it('reads thrower to scorer', () => {
    expect(goalPassLine(withRoster(), goal({ assistId: 'a2', scorerId: 'a1' }), t)).toBe(
      'Sam → Alex',
    );
  });

  it('names the one known half with its label instead of a one-ended arrow', () => {
    const s = withRoster();
    expect(goalPassLine(s, goal({ scorerId: 'a1' }), t)).toBe('Goal: Alex');
    expect(goalPassLine(s, goal({ assistId: 'a2' }), t)).toBe('Assist: Sam');
    expect(goalPassLine(s, goal({}), t)).toBe('');
  });

  it('names a Callahan after the scorer, with no thrower', () => {
    expect(goalPassLine(withRoster(), goal({ scorerId: 'a1', callahan: true }), t)).toBe(
      'Alex (Callahan)',
    );
  });
});

describe('the log row of a goal', () => {
  it('records the score and whether it was a break on the goal entry', () => {
    // A receives the first pull and holds; B then receives, and A breaks.
    const s = run(
      liveGame(),
      { type: 'GOAL', team: 'A' },
      { type: 'PULL_THROWN' },
      {
        type: 'GOAL',
        team: 'A',
      },
    );
    const goals = s.log.filter((e) => e.type === 'goal');

    expect(goals.map((g) => [g.score, g.isBreak])).toEqual([
      [{ A: 1, B: 0 }, false],
      [{ A: 2, B: 0 }, true],
    ]);
    // The score has a column of its own now; nothing is left for the detail.
    expect(goals.every((g) => g.detail === undefined)).toBe(true);
  });

  it('puts the score in its own column and "(break)" in the event, leaving the duration', () => {
    const state = createInitialState();
    const goal = entry({
      type: 'goal',
      team: 'A',
      score: { A: 2, B: 1 },
      isBreak: true,
      pointSeconds: 25,
    });

    expect(logRow(state, goal, t)).toEqual({
      clock: '00:00',
      score: '2-1',
      event: 'Goal (break) — TEAM A',
      detail: 'in 25s',
    });
    expect(logRow(state, { ...goal, isBreak: false }, t).event).toBe('Goal — TEAM A');
  });

  // TECH DEBT (see goalScore): drop with the legacy branch.
  it('reads the score out of a goal logged before it was a field of its own', () => {
    const state = createInitialState();
    const legacy = entry({ type: 'goal', team: 'B', detail: '3-4 (break)', pointSeconds: 90 });

    expect(logRow(state, legacy, t)).toEqual({
      clock: '00:00',
      score: '3-4',
      event: 'Goal (break) — TEAM B',
      detail: 'in 1m 30s',
    });
  });

  it('leaves the score column empty for anything that is not a goal', () => {
    const state = createInitialState();
    expect(logRow(state, entry({ type: 'note', detail: 'windy' }), t)).toEqual({
      clock: '00:00',
      score: '',
      event: 'Event',
      detail: 'windy',
    });
  });

  it('writes the same pieces into the copied text', () => {
    const state = createInitialState();
    const lines = logTextLines(
      state,
      [
        entry({ type: 'goal', team: 'A', score: { A: 2, B: 1 }, isBreak: true, pointSeconds: 25 }),
        entry({ type: 'note', detail: 'windy' }),
      ],
      t,
    );

    expect(lines).toEqual([
      '  [00:00] Goal (break) — TEAM A (2-1) — in 25s',
      '  [00:00] Event — windy',
    ]);
  });
});
