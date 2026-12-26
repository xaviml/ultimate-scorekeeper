import { beforeEach, describe, expect, it } from 'vitest';
import { createInitialState, defaultConfig } from '../gameReducer';
import { lineResults, pointStories, type PointStory } from '../pointStory';
import type { GameState, LogEntry, PointRecord } from '../types';

let nextLogId = 1;
function entry(type: LogEntry['type'], patch: Partial<LogEntry> = {}): LogEntry {
  return { id: nextLogId++, wallClock: '10:00:00', atMs: 0, gameSeconds: 0, type, ...patch };
}

function point(patch: Partial<PointRecord> = {}): PointRecord {
  return {
    scoredBy: 'A',
    offense: 'A',
    isBreak: false,
    durationSeconds: 10,
    half: 1,
    turnovers: 0,
    ...patch,
  };
}

function tracked(): GameState {
  const state = createInitialState({
    ...defaultConfig,
    statsMode: 'teams',
    trackTurnovers: true,
  });
  state.phase = 'report';
  state.status = 'finished';
  return state;
}

const stories = (state: GameState): PointStory[] =>
  pointStories(state).flatMap((i) => (i.kind === 'point' ? [i.story] : []));

beforeEach(() => {
  nextLogId = 1;
});

describe('pointStories', () => {
  // UNDO_GOAL leaves the goal row standing once something was logged after it, and
  // appends an `undo`: the point resumed, so what was logged in between rejoins it.
  it('reopens a point whose goal was undone after something else was logged', () => {
    const state = tracked();
    state.points = [point({ scoredBy: 'B', offense: 'A', isBreak: true, turnovers: 1 })];
    state.log = [
      entry('goal', { team: 'A', gameSeconds: 20, pointSeconds: 20 }),
      entry('note', { detail: 'wrong team', gameSeconds: 21 }),
      entry('undo', { team: 'A', gameSeconds: 22 }),
      entry('turnover', { team: 'A', gameSeconds: 25 }),
      entry('goal', { team: 'B', gameSeconds: 40, pointSeconds: 40 }),
    ];
    const [story] = stories(state);
    expect(story.goal?.team).toBe('B');
    expect(story.events.map((e) => e.type)).toEqual(['note']);
    expect(story.possessions?.map((p) => [p.team, p.end, p.turnover?.gameSeconds])).toEqual([
      ['A', 'turn', 25],
      ['B', 'goal', undefined],
    ]);
  });
});

describe('lineResults', () => {
  it("counts each named line's O points held and D points broken, in name order", () => {
    const state = tracked();
    state.config.trackedTeam = 'A';
    state.points = [
      point({ offense: 'A', scoredBy: 'A', lineName: 'O1' }),
      point({ offense: 'A', scoredBy: 'B', lineName: 'O1' }),
      point({ offense: 'B', scoredBy: 'A', isBreak: true, lineName: 'D10' }),
      point({ offense: 'B', scoredBy: 'B', lineName: 'D2' }),
      point({ offense: 'B', scoredBy: 'B' }),
    ];
    expect(lineResults(state)).toEqual([
      { name: 'D2', oPlayed: 0, oHeld: 0, dPlayed: 1, dBroken: 0 },
      { name: 'D10', oPlayed: 0, oHeld: 0, dPlayed: 1, dBroken: 1 },
      { name: 'O1', oPlayed: 2, oHeld: 1, dPlayed: 0, dBroken: 0 },
    ]);
  });
});
