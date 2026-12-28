import {
  defaultConfig,
  emptyReplay,
  recordAction,
  type GameConfig,
  type GameReplay,
  type RecordableAction,
} from '@scorekeeper/core';
import { expect } from 'vitest';

const T0 = Date.UTC(2027, 3, 10, 10, 0);

const roster = (team: string) =>
  Array.from({ length: 7 }, (_, i) => ({ id: `${team}${i}`, number: `${i}`, name: `P${i}` }));

const config: GameConfig = {
  ...defaultConfig,
  targetScore: 5,
  halfScore: 3,
  statsMode: 'players',
  trackedTeam: 'A',
  trackTurnovers: true,
  trackGoalPlayers: true,
  trackPasses: true,
  players: { A: roster('a'), B: roster('b') },
};

/** A game as the phone that scores it records it: undos, corrections and all. */
export function recordGame(gameId: string): GameReplay {
  let replay = emptyReplay(gameId);
  let atMs = T0;
  let n = 0;
  const tap = (action: RecordableAction, seconds = 30) => {
    atMs += seconds * 1000 + 137;
    const next = recordAction(replay, action, { atMs, control: 1, id: `event-${++n}` });
    // A tap the rules refuse would leave this test proving less than it says.
    expect(next.events, action.type).toHaveLength(replay.events.length + 1);
    replay = next;
  };
  const point = (team: 'A' | 'B') => {
    tap({ type: 'PULL_THROWN' });
    tap({ type: 'PASS' }, 4);
    tap({ type: 'TURNOVER' }, 4);
    tap({ type: 'PASS' }, 4);
    tap({ type: 'GOAL', team });
  };

  tap({ type: 'START_GAME', config, timeZone: 'Europe/Madrid' });
  tap({ type: 'BEGIN_PLAY' });
  point('A');
  tap({ type: 'SET_GOAL_PLAYERS', team: 'A', scorerId: 'a1', assistId: 'a2' });
  tap({ type: 'TIMEOUT_START', team: 'B' });
  tap({ type: 'TIMEOUT_END' });
  point('B');
  tap({ type: 'UNDO_GOAL', team: 'B' });
  tap({ type: 'GOAL', team: 'A' });
  // Half a character, as a text cut short in the middle of an emoji leaves it.
  tap({ type: 'NOTE', text: 'wind \ud83d' });
  point('A');
  tap({ type: 'HALFTIME_END' });
  point('B');
  point('A');
  point('A');
  tap({ type: 'OPEN_REPORT' });
  return replay;
}
