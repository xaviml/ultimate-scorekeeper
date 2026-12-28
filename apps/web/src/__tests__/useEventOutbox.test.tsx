import { act, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameEvent } from '@scorekeeper/core';
import { useEventOutbox } from '../hooks/useEventOutbox';
import { FakeEventServer } from './fakeEventServer';
import { realGame } from './realGameEvents';

let game: GameEvent[];
beforeAll(async () => {
  game = (await realGame(1)).events;
});

let server: FakeEventServer;
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const follow = () =>
  renderHook(({ id, events }) => useEventOutbox(id, events, server.deliver), {
    initialProps: { id: 'g', events: game.slice(0, 3) },
    wrapper: StrictMode,
  });

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  server = new FakeEventServer();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('useEventOutbox', () => {
  it('sends the events it is given', async () => {
    const { result, rerender } = follow();
    expect(result.current.pending).toHaveLength(3);
    await pass(500);
    rerender({ id: 'g', events: game.slice(0, 5) });
    expect(result.current.pending).toHaveLength(2);
    await pass(500);
    expect(server.events).toEqual(game.slice(0, 5));
    expect(result.current).toEqual({ pending: [], offline: false, stopped: null, stored: true });
  });

  it.each([
    ['the connection returns', () => window.dispatchEvent(new Event('online'))],
    ['the page is visible again', () => document.dispatchEvent(new Event('visibilitychange'))],
  ])('tries at once when %s', async (_, happens) => {
    server.trouble = 'down';
    const { result } = follow();
    await pass(40_000);
    expect(result.current.offline).toBe(true);
    server.trouble = null;
    act(() => void happens());
    await pass(100);
    expect(server.events).toEqual(game.slice(0, 3));
    expect(result.current.offline).toBe(false);
  });

  it('is offline as soon as the phone says so', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(follow().result.current.offline).toBe(true);
  });

  it('stops with the screen', async () => {
    server.trouble = 'down';
    const { unmount } = follow();
    await pass(1_000);
    const requests = server.requests.length;
    unmount();
    window.dispatchEvent(new Event('online'));
    await pass(60_000);
    expect(server.requests).toHaveLength(requests);
  });
});
