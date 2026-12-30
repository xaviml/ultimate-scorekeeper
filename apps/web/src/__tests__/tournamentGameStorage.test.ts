import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultConfig, emptyReplay, recordAction, type GameEvent } from '@scorekeeper/core';
import {
  clearSentGames,
  forgetTournamentGame,
  loadTournamentGame,
  saveTournamentGame,
} from '../state/tournamentGameStorage';

const DAY = 24 * 60 * 60 * 1000;
const key = (id: string) => `ultimate-scorekeeper:tournament-game:${id}`;
const started = recordAction(
  emptyReplay('g'),
  { type: 'START_GAME', config: defaultConfig },
  { atMs: 1_000, control: 1, id: 'e1' },
);
const events: readonly GameEvent[] = recordAction(
  started,
  { type: 'BEGIN_PLAY' },
  { atMs: 2_000, control: 1, id: 'e2' },
).events;
const game = (confirmed: number) => ({ events, confirmed, stop: null });

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the tournament games on this phone', () => {
  it('are read back as they were stored', () => {
    expect(events).toHaveLength(2);
    expect(saveTournamentGame('a', game(1))).toBe(true);
    saveTournamentGame('b', { ...game(0), stop: { reason: 'wrongControl', control: 3 } });
    expect(loadTournamentGame('a')).toEqual(game(1));
    expect(loadTournamentGame('b')).toEqual({
      ...game(0),
      stop: { reason: 'wrongControl', control: 3 },
    });
    forgetTournamentGame('a');
    expect(loadTournamentGame('a')).toBeNull();
    expect(loadTournamentGame('b')).not.toBeNull();
  });

  it.each(['{"events":[', 'null', '7', '{}', '{"events":[null]}', '{"events":[{"order":2}]}'])(
    'survive one that cannot be read: %s',
    (corrupt) => {
      saveTournamentGame('a', game(1));
      localStorage.setItem(key('b'), corrupt);
      expect(loadTournamentGame('b')).toBeNull();
      clearSentGames('c');
      expect(loadTournamentGame('a')).toEqual(game(1));
      expect(localStorage.getItem(key('b'))).toBe(corrupt);
    },
  );

  it.each([-1, 3, 1.5, 'x', null])('are sent again from the start if %s were sent', (confirmed) => {
    localStorage.setItem(key('a'), JSON.stringify({ events, confirmed }));
    expect(loadTournamentGame('a')).toEqual(game(0));
  });

  it('go a day after their last change, once they were sent whole', () => {
    saveTournamentGame('sent', game(2));
    saveTournamentGame('pending', game(1));
    saveTournamentGame('current', game(2));
    clearSentGames('current');
    expect(loadTournamentGame('sent')).not.toBeNull();
    vi.advanceTimersByTime(DAY);
    clearSentGames('current');
    expect(loadTournamentGame('sent')).toBeNull();
    expect(loadTournamentGame('pending')).not.toBeNull();
    expect(loadTournamentGame('current')).not.toBeNull();
  });

  it('make room by dropping those sent whole when the storage is full', () => {
    localStorage.setItem('ultimate-scorekeeper:game-history', '[]');
    saveTournamentGame('sent', game(2));
    saveTournamentGame('pending', game(1));
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, value) {
      if (localStorage.getItem(key('sent'))) throw new DOMException('full', 'QuotaExceededError');
      setItem.call(this, k, value);
    });
    expect(saveTournamentGame('new', game(0))).toBe(true);
    expect(loadTournamentGame('sent')).toBeNull();
    expect(loadTournamentGame('pending')).toEqual(game(1));
    expect(localStorage.getItem('ultimate-scorekeeper:game-history')).toBe('[]');
  });

  it('do not break anything when there is no storage', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(saveTournamentGame('a', game(0))).toBe(false);
    expect(loadTournamentGame('a')).toBeNull();
    expect(() => clearSentGames('a')).not.toThrow();
    expect(() => forgetTournamentGame('a')).not.toThrow();
  });
});
