import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  defaultConfig,
  emptyReplay,
  recordAction,
  type GameReplay,
  type RecordableAction,
} from '@scorekeeper/core';
import { useLiveGame, type LiveGame } from '../hooks/useLiveGame';
import { gameEventsPath } from '../state/tournamentsApi';
import { FakeEventSource } from './fakeEventSource';

const T = new Date('2026-06-01T10:00:00').getTime();

const taps: [seconds: number, action: RecordableAction][] = [
  [0, { type: 'START_GAME', config: defaultConfig }],
  [0, { type: 'BEGIN_PLAY' }],
  [10, { type: 'PULL_THROWN' }],
  [40, { type: 'GOAL', team: 'A' }],
  [60, { type: 'PULL_THROWN' }],
];
const events = taps.reduce(
  (game: GameReplay, [seconds, action], i) =>
    recordAction(game, action, { atMs: T + seconds * 1000, control: 1, id: `e${i + 1}` }),
  emptyReplay('g'),
).events;

const last = () => FakeEventSource.last;
const sendClock = (serverNow: number) => last().send('clock', String(serverNow));
const send = (...orders: number[]) => {
  for (const order of orders) last().send('message', JSON.stringify(events[order - 1]));
};

let followed: LiveGame;
function Follower({ gameId = 'g' }: { gameId?: string }) {
  followed = useLiveGame(gameId, gameEventsPath('t', gameId));
  return null;
}

const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const from = () => FakeEventSource.all.map((source) => source.url.split('?')[1]);

beforeEach(() => {
  FakeEventSource.all = [];
  vi.stubGlobal('EventSource', FakeEventSource);
  vi.useFakeTimers();
  vi.setSystemTime(T + 45_000);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useLiveGame', () => {
  it('rebuilds the game from the stream, whatever is repeated', () => {
    const { unmount } = render(<Follower />);
    expect(last().url).toBe('/api/tournaments/t/games/g/events?from=1');
    act(() => {
      sendClock(Date.now());
      send(1, 2, 3, 2, 4);
    });
    pass(100);
    expect(followed).toMatchObject({ missingFrom: null, newerVersion: false });
    expect(followed.state.scores.A).toBe(1);
    expect(followed.state.gameSeconds).toBe(45);
    unmount();
    expect(last().readyState).toBe(FakeEventSource.CLOSED);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('corrects a device clock that is wrong by the server’s', () => {
    vi.setSystemTime(T + 140_000);
    render(<Follower />);
    act(() => {
      // This device is two minutes ahead.
      sendClock(Date.now() - 120_000);
      send(1, 2, 3);
      // A message that was held up does not count.
      sendClock(Date.now() - 150_000);
    });
    pass(1000);
    expect(followed.state.gameSeconds).toBe(21);
  });

  it('keeps the clock running when the scorekeeper’s is ahead of the server’s', () => {
    vi.setSystemTime(T + 30_000);
    render(<Follower />);
    act(() => {
      sendClock(Date.now());
      // The goal of second 40 by their clock, at second 30 by the server's.
      send(1, 2, 3, 4);
    });
    pass(5000);
    expect(followed.state.gameSeconds).toBe(45);
  });

  it('asks for what it lacks when the browser has given up, waiting longer each time', () => {
    render(<Follower />);
    act(() => send(1, 2, 3));
    last().readyState = FakeEventSource.CLOSED;
    pass(2000);
    expect(from()).toEqual(['from=1', 'from=4']);
    last().readyState = FakeEventSource.CLOSED;
    pass(3000);
    expect(from()).toHaveLength(2);
    pass(1000);
    expect(from()).toEqual(['from=1', 'from=4', 'from=4']);
    act(() => send(4));
    pass(100);
    expect(followed.state.scores.A).toBe(1);
  });

  it('drops a connection that has gone silent, but not one with a heartbeat', () => {
    render(<Follower />);
    for (let i = 0; i < 4; i++) {
      pass(15_000);
      act(() => sendClock(Date.now()));
    }
    expect(from()).toHaveLength(1);
    const first = last();
    pass(40_000);
    expect(first.readyState).toBe(FakeEventSource.CLOSED);
    expect(from()).toEqual(['from=1', 'from=1']);
  });

  it('starts again for another game', () => {
    const { rerender } = render(<Follower />);
    act(() => send(1, 2, 3, 4));
    pass(100);
    rerender(<Follower gameId="h" />);
    expect(followed.state.phase).toBe('config');
    expect(last().url).toBe('/api/tournaments/t/games/h/events?from=1');
    expect(FakeEventSource.all[0].readyState).toBe(FakeEventSource.CLOSED);
  });

  it('stops when the game is deleted, without asking again', () => {
    render(<Follower />);
    act(() => send(1, 2, 3, 4));
    act(() => last().send('gone', 'g'));
    pass(120_000);
    expect(followed.end).toBe('deleted');
    expect(FakeEventSource.all).toHaveLength(1);
    expect(last().readyState).toBe(FakeEventSource.CLOSED);
  });

  it.each([
    [404, 'notFound'],
    [401, 'signedOut'],
  ])('stops when the server answers %i, and says why', async (status, end) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status })),
    );
    render(<Follower />);
    await act(async () => last().fail({ forGood: true }));
    pass(120_000);
    expect(followed.end).toBe(end);
    expect(FakeEventSource.all).toHaveLength(1);
  });

  it('goes on trying when the server is failing, and says that the connection is lost', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 502 })),
    );
    render(<Follower />);
    act(() => send(1, 2));
    await act(async () => last().fail({ forGood: true }));
    pass(100);
    expect(followed).toMatchObject({ end: null, lost: true });
    pass(3000);
    expect(from()).toEqual(['from=1', 'from=3']);
    act(() => send(3));
    pass(100);
    expect(followed).toMatchObject({ end: null, lost: false });
  });
});
