import {
  createInitialState,
  defaultConfig,
  gameReducer,
  type GameConfig,
  type GameState,
  type ReducerAction,
} from '@scorekeeper/core';
import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import type { TFunc } from '../i18n/useT';
import { liveFeed, liveNow, liveTarget } from '../state/liveGame';
import { pointsModel } from '../state/pointsModel';

const t: TFunc = (key, vars = {}) =>
  (en[key] as string).replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ''));

const config: GameConfig = {
  ...defaultConfig,
  division: 'open',
  halfTimeEnabled: false,
  teams: { A: { name: 'RAVENS', color: '#111111' }, B: { name: 'FOXES', color: '#eeeeee' } },
  startingOffense: 'A',
  statsMode: 'teams',
  trackTurnovers: true,
};
const START: ReducerAction[] = [{ type: 'START_GAME', config }, { type: 'BEGIN_PLAY' }];
const PULL: ReducerAction = { type: 'PULL_THROWN' };
const TICK: ReducerAction = { type: 'TICK' };

const play = (actions: ReducerAction[], from?: GameState) =>
  actions.reduce(gameReducer, from ?? START.reduce(gameReducer, createInitialState()));
const now = (...actions: ReducerAction[]) => liveNow(play(actions), t);

describe('what is going on', () => {
  it('is who has the disc, for how long the point has lasted', () => {
    expect(now(PULL, TICK, TICK)).toEqual({
      text: 'RAVENS in possession',
      team: 'A',
      seconds: 2,
      playing: true,
    });
    expect(now(PULL, TICK, { type: 'TURNOVER' }, TICK)).toMatchObject({ team: 'B', seconds: 2 });
  });

  it('is only that the disc is in play where nobody records turnovers', () => {
    const untracked = play(
      [{ type: 'START_GAME', config: { ...config, trackTurnovers: false } }, START[1], PULL],
      createInitialState(),
    );
    expect(liveNow(untracked, t)).toMatchObject({ text: 'Disc in play', team: null });
  });

  it('is the pull to come between points', () => {
    expect(now().text).toBe('FOXES pulls to RAVENS');
    expect(now(PULL, { type: 'GOAL', team: 'A' }, TICK)).toMatchObject({
      text: 'RAVENS pulls to FOXES',
      seconds: 1,
    });
  });

  it('is what stopped play, over whatever was going on', () => {
    expect(now(PULL, { type: 'TIMEOUT_START', team: 'A' })).toMatchObject({
      text: 'Timeout · RAVENS',
      playing: false,
    });
    const call: ReducerAction = { type: 'CALL_MADE', kind: 'foul', team: 'B' };
    expect(now(PULL, call, TICK)).toMatchObject({ text: 'Foul · FOXES', seconds: 1 });
    expect(now(PULL, call, { type: 'SOTG_TOGGLE' }).text).toBe('Spirit stoppage');
    expect(now(PULL, call, { type: 'STOPPAGE', kind: 'injury' }).text).toBe('Injury');
  });
});

it('names the target only once it is near', () => {
  const goals = (n: number, team: 'A' | 'B') =>
    Array.from({ length: n }, (): ReducerAction[] => [PULL, { type: 'GOAL', team }]).flat();
  expect(liveTarget(play(goals(3, 'A')), t)).toBeNull();
  const near = play(goals(14, 'A'));
  expect(liveTarget(near, t)).toEqual({ text: 'Game at 15', universe: false });
  expect(liveTarget(play(goals(14, 'B'), near), t)).toEqual({
    text: 'Universe point at 15',
    universe: true,
  });
});

it('tells the points backwards, on a scale the one in progress does not move', () => {
  const ticks = (n: number) => Array.from({ length: n }, () => TICK);
  const state = play([PULL, ...ticks(10), { type: 'GOAL', team: 'A' }, PULL, ...ticks(60)]);
  const told = pointsModel(state, t);
  const feed = liveFeed(told, t);
  expect(feed.rows.map((row) => (row.kind === 'point' ? row.number : row.text))).toEqual([
    '2',
    '1',
    'Game start',
  ]);
  const [current, first] = feed.rows;
  expect(current).toMatchObject({ outcome: 'In progress' });
  const last = first.kind === 'point' ? first.timeline : [];
  expect(last[0].goal).toBe(true);
  expect(last[last.length - 1].text).toBe('Pull to RAVENS');
  expect(told.trackScaleSeconds).toBe(60);
  expect(feed.trackScaleSeconds).toBe(10);
});
