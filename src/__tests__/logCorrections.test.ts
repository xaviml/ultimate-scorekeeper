import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { createInitialState, defaultConfig, gameReducer } from '../state/gameReducer';
import { pointStories } from '../state/pointStory';
import { playerStatLines } from '../state/stats';
import type { Action, GameConfig, GameState } from '../state/types';

/** What the log, the stats and the point records say once something was corrected. */
const config: GameConfig = {
  ...defaultConfig,
  startingOffense: 'A',
  statsMode: 'players',
  trackedTeam: 'A',
  trackTurnovers: true,
  trackGoalPlayers: true,
  trackTurnoverPlayers: true,
  trackPasses: true,
  lines: { ...defaultConfig.lines, enabled: true },
  players: {
    A: [
      { id: 'a1', number: '1', name: 'Ada' },
      { id: 'a2', number: '2', name: 'Bea' },
      { id: 'a3', number: '3', name: 'Cat' },
    ],
    B: [],
  },
};

const run = (state: GameState, ...actions: Action[]) => actions.reduce(gameReducer, state);
const ticks = (state: GameState, n: number) =>
  run(state, ...Array.from({ length: n }, (): Action => ({ type: 'TICK' })));
const live = () =>
  run(
    createInitialState(config),
    { type: 'START_GAME', config },
    { type: 'BEGIN_PLAY' },
    { type: 'PULL_THROWN' },
  );
const t = (key: keyof typeof en) => en[key] as string;

const goalByAda: Action[] = [
  { type: 'GOAL', team: 'A' },
  { type: 'SET_GOAL_PLAYERS', team: 'A', scorerId: 'a1', assistId: 'a2' },
];

describe('an undone goal', () => {
  it('leaves nothing on the players once something was logged after it', () => {
    const s = run(
      live(),
      ...goalByAda,
      { type: 'NOTE', text: 'x' },
      { type: 'UNDO_GOAL', team: 'A' },
    );
    expect(s.scores.A).toBe(0);
    expect(s.log.some((e) => e.type === 'goal')).toBe(true); // the visible-correction path
    expect(playerStatLines(s, ['A'], t)).toEqual([]);
  });

  it('is never given the scorer of the goal that stands', () => {
    let s = run(live(), ...goalByAda, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' });
    const undone = s.log[s.log.length - 1].id;
    s = run(
      s,
      { type: 'NOTE', text: 'x' },
      { type: 'UNDO_GOAL', team: 'A' },
      { type: 'UNDO_GOAL', team: 'A' },
      { type: 'GOAL', team: 'A' },
      { type: 'SET_GOAL_PLAYERS', team: 'A', scorerId: 'a3', assistId: null },
    );
    expect(s.log.find((e) => e.id === undone)?.scorerId).toBeUndefined();
    const cat = playerStatLines(s, ['A'], t).find((l) => l.playerId === 'a3');
    expect(cat?.goals).toBe(1);
  });
});

it('does not count an undone turnover against the player named on it', () => {
  const s = run(
    live(),
    { type: 'TURNOVER', turnoverId: 'a1' },
    { type: 'NOTE', text: 'x' },
    { type: 'UNDO_TURNOVER' },
  );
  expect(s.log.some((e) => e.type === 'turnover')).toBe(true);
  expect(playerStatLines(s, ['A'], t)).toEqual([]);
});

describe('a line changed mid-point with the clock or play stopped', () => {
  it.each<[string, Action]>([
    ['a timeout', { type: 'TIMEOUT_START', team: 'A' }],
    ['a pause', { type: 'SOTG_TOGGLE', silent: true }],
  ])('keeps whoever came off on the point (%s)', (_, stop) => {
    const s = run(live(), { type: 'SET_LINE', playerIds: ['a1', 'a2'] }, stop, {
      type: 'SET_LINE',
      playerIds: ['a1', 'a3'],
    });
    expect(s.status).not.toBe('live');
    expect(s.pointLine).toEqual([
      { playerId: 'a1' },
      { playerId: 'a2', off: true },
      { playerId: 'a3', sub: true },
    ]);
  });

  it('still replaces the line in a timeout taken before the pull', () => {
    const s = run(
      live(),
      { type: 'GOAL', team: 'A' },
      { type: 'SET_LINE', playerIds: ['a1', 'a2'] },
      { type: 'TIMEOUT_START', team: 'A' },
      { type: 'SET_LINE', playerIds: ['a1', 'a3'] },
    );
    expect(s.pointLine).toEqual([{ playerId: 'a1' }, { playerId: 'a3' }]);
  });
});

it('takes a stoppage inside a call off a possession only once', () => {
  let s = ticks(live(), 10);
  s = ticks(run(s, { type: 'CALL_MADE', kind: 'foul', team: 'A' }), 10);
  s = ticks(run(s, { type: 'STOPPAGE', kind: 'injury', team: 'A' }), 20);
  s = ticks(run(s, { type: 'STOPPAGE_RESOLVED' }), 10);
  s = ticks(run(s, { type: 'CALL_RESOLVED', resolution: 'contested' }), 5);
  s = run(s, { type: 'GOAL', team: 'A' });
  const story = pointStories(s).flatMap((i) => (i.kind === 'point' ? [i.story] : []))[0];
  expect(story.durationSeconds).toBe(55);
  expect(story.possessions?.[0].seconds).toBe(15);
  expect(story.aliveSeconds).toBe(15);
});

it('opens a possession on an accepted stall-out, so undoing it keeps the passes', () => {
  const before = run(live(), { type: 'PASS' }, { type: 'PASS' });
  const stalled = run(
    before,
    { type: 'CALL_MADE', kind: 'stallOut', team: 'B' },
    { type: 'CALL_RESOLVED', resolution: 'accepted' },
  );
  expect(stalled.passRuns).toEqual([
    { team: 'A', passes: 2 },
    { team: 'B', passes: 0 },
  ]);
  const undone = run(stalled, { type: 'UNDO_TURNOVER' });
  expect(undone.passRuns).toEqual(before.passRuns);
  expect(undone.passesCompleted).toEqual(before.passesCompleted);
});

describe('leaving the game with a short stoppage open', () => {
  const left = () =>
    run(
      ticks(run(ticks(live(), 5), { type: 'STOPPAGE', kind: 'injury', team: 'A' }), 30),
      { type: 'END_GAME' },
      { type: 'BACK_TO_GAME' },
    );

  it('stops the clock', () => {
    const s = left();
    expect(s.status).toBe('paused');
    // Long enough to cross two minutes: the rule has nothing left to stop.
    const later = ticks(s, 200);
    expect(later.gameSeconds).toBe(s.gameSeconds);
    expect(later.log.some((e) => e.type === 'stoppageClockStopped')).toBe(false);
  });

  it('resumes and resolves the stoppage in one step, with no end left in the log', () => {
    const s = run(ticks(left(), 10), { type: 'STOPPAGE_RESOLVED' });
    expect(s).toMatchObject({ status: 'live', pendingStoppage: null, pauseSilent: false });
    expect(s.log.some((e) => e.type === 'gameEnd')).toBe(false);
    expect(s.log.slice(-3).map((e) => [e.type, e.resolutionSeconds])).toEqual([
      ['pauseStart', undefined],
      ['pauseEnd', 10],
      ['stoppageResolved', 40],
    ]);
    expect(ticks(s, 3).gameSeconds).toBe(s.gameSeconds + 3);
  });

  it('logs one end when left twice, and goes back to the timeout it was in', () => {
    const s = run(
      live(),
      { type: 'TIMEOUT_START', team: 'A' },
      { type: 'STOPPAGE', kind: 'technical' },
      { type: 'END_GAME' },
      { type: 'BACK_TO_GAME' },
      { type: 'END_GAME' },
      { type: 'BACK_TO_GAME' },
    );
    expect(s.log.filter((e) => e.type === 'gameEnd')).toHaveLength(1);
    expect(run(s, { type: 'STOPPAGE_RESOLVED' }).status).toBe('timeout');
  });
});
