import { createInitialState, recordAction, replayFrom } from '@scorekeeper/core';
import type { Action, GameReplay } from '@scorekeeper/core';
import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import type { TFunc } from '../i18n/useT';
import { unsentActions } from '../state/unsentActions';

const t: TFunc = (key, vars) =>
  String(en[key]).replace(/\{(\w+)\}/g, (_, name) => String(vars?.[name] ?? ''));

type Tap = Exclude<Action, { type: 'TICK' | 'BACK_TO_CONFIG' }>;

function play(...actions: Tap[]): GameReplay {
  const base = createInitialState();
  const start: Tap = {
    type: 'START_GAME',
    config: {
      ...base.config,
      teams: { A: { name: 'FOXES', color: '#0a0' }, B: { name: 'RAVENS', color: '#111' } },
      statsMode: 'players',
      trackedTeam: null,
      trackTurnovers: true,
      trackPasses: true,
      trackGoalPlayers: true,
      players: {
        A: [
          { id: 'a1', number: '3', name: 'Dani' },
          { id: 'a2', number: '9', name: 'Eli' },
        ],
        B: [],
      },
    },
  };
  return [start, ...actions].reduce(
    (replay, action, i) => recordAction(replay, action, { atMs: 1_000_000 + i * 1000, control: 1 }),
    replayFrom(base),
  );
}

const lines = (replay: GameReplay, confirmed: number) =>
  unsentActions(replay.state.id, replay.events, confirmed, t).lines.map((l) =>
    l.times > 1 ? `${l.text} ×${l.times}` : l.text,
  );

describe('unsentActions', () => {
  it('tells what was done since the last event the server has', () => {
    const replay = play(
      { type: 'BEGIN_PLAY' },
      { type: 'PULL_THROWN' },
      { type: 'PASS' },
      { type: 'PASS' },
      { type: 'TURNOVER' },
      { type: 'UNDO_TURNOVER' },
      { type: 'GOAL', team: 'A' },
      { type: 'REVEAL_NEXT_RATIO' },
      { type: 'SET_GOAL_PLAYERS', team: 'A', scorerId: 'a2', assistId: 'a1' },
      { type: 'NOTE', text: 'Wind picking up' },
    );
    const told = lines(replay, 2);
    expect(told).toHaveLength(7);
    expect(told[0]).toBe('Pull thrown');
    expect(told[1]).toMatch(/^Pass — \w+ ×2$/);
    expect(told[2]).toContain('Turnover');
    expect(told[3]).toMatch(/^Turnover undone — /);
    expect(told[4]).toBe('Goal — FOXES (1-0) — Goal: #9 Eli - Assist: #3 Dani');
    expect(told[5]).toBe('Goal players — FOXES: Goal: #9 Eli - Assist: #3 Dani');
    expect(told[6]).toContain('Wind picking up');
  });

  it('tells a goal taken back, and a correction of what was already sent', () => {
    const scored = play(
      { type: 'BEGIN_PLAY' },
      { type: 'PULL_THROWN' },
      { type: 'GOAL', team: 'A' },
    );
    const replay = recordAction(
      scored,
      { type: 'UNDO_GOAL', team: 'A' },
      { atMs: 1_010_000, control: 1 },
    );
    expect(lines(replay, scored.events.length)).toEqual(['Goal undone — FOXES (0-0)']);
  });
});
