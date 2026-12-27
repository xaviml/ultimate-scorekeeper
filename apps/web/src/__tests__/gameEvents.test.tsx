import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createInitialState,
  defaultConfig,
  gameReducer,
  type Action,
  type GameConfig,
  type GameEvent,
  type GameState,
} from '@scorekeeper/core';
import { GameProvider } from '../state/GameContext';
import { useGame, useGameDispatch } from '../state/gameHooks';

const EVENTS_KEY = 'ultimate-scorekeeper:game-events';
const LEGACY_KEY = 'ultimate-scorekeeper:game-state';
const T = new Date('2026-12-26T10:00:00').getTime();

const config: GameConfig = {
  ...defaultConfig,
  statsMode: 'players',
  trackTurnovers: true,
  trackPasses: true,
  players: {
    A: [
      { id: 'a1', number: '1', name: 'Ada' },
      { id: 'a2', number: '2', name: 'Bo' },
    ],
    B: [{ id: 'b1', number: '1', name: 'Cat' }],
  },
};

let game: GameState;
let dispatch: (action: Action) => void;
function Probe() {
  game = useGame();
  dispatch = useGameDispatch();
  return null;
}
const mount = () =>
  render(
    <GameProvider>
      <Probe />
    </GameProvider>,
  );
/** What a reload does: the page goes, and a new one starts from what was stored. */
function reload() {
  cleanup();
  mount();
}

/** Taps, seven and a bit seconds apart. */
function tap(...actions: Action[]) {
  for (const action of actions) {
    act(() => void vi.advanceTimersByTime(7_300));
    act(() => dispatch(action));
  }
}
const events = () =>
  (JSON.parse(sessionStorage.getItem(EVENTS_KEY)!) as { events: GameEvent[] }).events;
const plain = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(T);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const start: Action[] = [
  { type: 'START_GAME', config },
  { type: 'BEGIN_PLAY' },
  { type: 'PULL_THROWN' },
];

describe('the game in progress is stored as events', () => {
  it('comes back identical from a reload, corrections and roster changes included', () => {
    mount();
    tap(
      ...start,
      { type: 'PASS' },
      { type: 'TURNOVER', turnoverId: 'b1' },
      { type: 'GOAL', team: 'A' },
      { type: 'SET_GOAL_PLAYERS', team: 'A', scorerId: 'a1', assistId: 'a2' },
      { type: 'ADD_PLAYER', team: 'A', id: 'a3', number: '3', name: 'Dee' },
      { type: 'REMOVE_PLAYER', team: 'A', id: 'a2' },
      { type: 'PULL_THROWN' },
      { type: 'NOTE', text: 'windy' },
    );
    const note = game.log[game.log.length - 1];
    const goal = game.log.find((row) => row.type === 'goal')!;
    tap(
      { type: 'EDIT_LOG_ENTRY', id: note.id, edit: { kind: 'note', text: 'very windy' } },
      { type: 'EDIT_LOG_ENTRY', id: goal.id, edit: { kind: 'goalPlayers', scorerId: 'a3' } },
      { type: 'GOAL', team: 'B' },
      { type: 'UNDO_GOAL', team: 'B' },
      { type: 'TIMEOUT_START', team: 'A' },
    );
    act(() => void vi.advanceTimersByTime(5_000));

    const before = plain(game);
    expect(before.scores).toEqual({ A: 1, B: 0 });
    expect(before.points[0].scorerId).toBe('a3');
    reload();
    expect(plain(game)).toEqual(before);

    // And what was scored before the reload can still be undone after it.
    tap({ type: 'TIMEOUT_END' }, { type: 'UNDO_GOAL', team: 'A' });
    expect(game.scores).toEqual({ A: 0, B: 0 });
    // Back in the point, after the turnover that gave B the disc.
    expect(game.possessionTeam).toBe('B');
  });

  it('only ever adds to the list, and stores no figure', () => {
    mount();
    tap(...start, { type: 'GOAL', team: 'A' });
    const stored = events();
    tap({ type: 'UNDO_GOAL', team: 'A' });

    expect(events().slice(0, stored.length)).toEqual(stored);
    const added = events().slice(stored.length);
    expect(added.map((e) => e.action)).toEqual([
      { type: 'REVEAL_NEXT_RATIO' },
      { type: 'UNDO_GOAL', target: stored[stored.length - 1].id },
    ]);
    expect(Object.keys(JSON.parse(sessionStorage.getItem(EVENTS_KEY)!)).sort()).toEqual([
      'events',
      'id',
    ]);
  });

  it('writes nothing down for a tap the rules refuse', () => {
    mount();
    tap(...start);
    const stored = events();
    tap({ type: 'PULL_THROWN' }, { type: 'UNDO_GOAL', team: 'A' }, { type: 'UNDO_TURNOVER' });
    expect(events()).toEqual(stored);
  });

  it('brings the clock up to date before a tap, however late the heartbeat is', () => {
    mount();
    tap(...start);
    const pulledAt = game.gameSeconds;
    // The phone was busy: twenty seconds pass without a heartbeat, then the goal.
    vi.setSystemTime(Date.now() + 20_000);
    act(() => dispatch({ type: 'GOAL', team: 'A' }));
    expect(game.points[0].durationSeconds).toBe(20);
    expect(game.log[game.log.length - 1].gameSeconds).toBe(pulledAt + 20);
  });

  it('starts the next game with an empty list', () => {
    mount();
    tap(...start, { type: 'BACK_TO_CONFIG' });
    expect(events()).toEqual([]);
    reload();
    expect(game.phase).toBe('config');
    tap(...start);
    expect(events()).toHaveLength(3);
  });
});

describe('a game an older build stored as state', () => {
  /** That build's game after one goal by A, with the undo stack it kept. */
  function storeOldGame() {
    const reduce = (state: GameState, ...actions: Parameters<typeof gameReducer>[1][]) =>
      actions.reduce(gameReducer, state);
    const before = reduce(
      createInitialState(config),
      { type: 'START_GAME', config },
      { type: 'BEGIN_PLAY' },
      { type: 'PULL_THROWN' },
      { type: 'PASS' },
      { type: 'TURNOVER' },
      { type: 'PASS' },
      { type: 'PASS' },
    );
    const after = reduce(
      before,
      { type: 'GOAL', team: 'A' },
      { type: 'NOTE', text: 'windy' },
      { type: 'PULL_THROWN' },
      { type: 'PASS' },
    );
    // Its undo stack kept some of the fields; these are the ones this test looks at.
    const { scores, status, possessionTeam, pointTurnovers, passRuns, pointStartSeconds } = before;
    const history = [
      { scores, status, possessionTeam, pointTurnovers, passRuns, pointStartSeconds },
    ];
    sessionStorage.setItem(LEGACY_KEY, JSON.stringify({ ...after, history }));
    return { before, after };
  }

  it('is picked up where it was, and goes on as events across another reload', () => {
    const { after } = storeOldGame();
    mount();
    expect(game.scores).toEqual({ A: 1, B: 0 });
    expect(game.log).toEqual(plain(after.log));
    expect('history' in game).toBe(false);

    const note = game.log[game.log.length - 1];
    tap(
      { type: 'EDIT_LOG_ENTRY', id: note.id, edit: { kind: 'note', text: 'calm' } },
      { type: 'UNDO_PASS' },
      { type: 'GOAL', team: 'B' },
    );
    const before = plain(game);
    expect(before.scores).toEqual({ A: 1, B: 1 });
    reload();
    expect(plain(game)).toEqual(before);
    expect(game.log.find((row) => row.type === 'note')?.detail).toBe('calm');
  });

  it('can still undo what was scored before the update', () => {
    const { before } = storeOldGame();
    mount();
    tap({ type: 'UNDO_GOAL', team: 'A' });
    expect(game.scores).toEqual({ A: 0, B: 0 });
    expect(game.status).toBe('live');
    expect(game.passRuns).toEqual(before.passRuns);
    tap(
      { type: 'UNDO_PASS' },
      { type: 'UNDO_PASS' },
      { type: 'UNDO_TURNOVER' },
      { type: 'UNDO_PASS' },
    );
    expect(game.possessionTeam).toBe(before.offenseTeam);
    expect(game.passRuns).toEqual([{ team: before.offenseTeam, passes: 0 }]);
  });

  it('does not come back once a new game has been started over it', () => {
    storeOldGame();
    mount();
    tap({ type: 'BACK_TO_CONFIG' });
    reload();
    expect(game.phase).toBe('config');
    tap(...start);
    reload();
    expect(game.phase).toBe('game');
    expect(game.scores).toEqual({ A: 0, B: 0 });
  });
});
