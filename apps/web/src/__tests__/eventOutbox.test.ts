import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_EVENTS_PER_REQUEST } from '@scorekeeper/contracts';
import { replayGame, type GameEvent } from '@scorekeeper/core';
import { openOutbox, type Outbox, type OutboxStatus } from '../state/eventOutbox';
import { loadTournamentGame } from '../state/tournamentGameStorage';
import { FakeEventServer } from './fakeEventServer';
import { REAL_GAMES, realGame } from './realGameEvents';

let game: GameEvent[];
beforeAll(async () => {
  const games = await Promise.all(REAL_GAMES.map(realGame));
  // The longest, which takes more than one request.
  game = games.map(({ events }) => events).sort((a, b) => b.length - a.length)[0];
  expect(game.length).toBeGreaterThan(MAX_EVENTS_PER_REQUEST);
});

let server: FakeEventServer;
let outbox: Outbox;
let status: OutboxStatus;

const open = () => {
  outbox = openOutbox({
    gameId: 'g',
    deliver: server.deliver,
    onChange: (next) => (status = next),
  });
};
/** The scorekeeper has got as far as the event of this order. */
const scoredUpTo = (order: number) => outbox.update(game.slice(0, order));
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const pendingOrders = () => status.pending.map((event) => event.order);
/** Longer than any wait between tries. */
const LONG = 60_000;

const expectAllSent = (upTo = game.length) => {
  expect(server.events).toEqual(game.slice(0, upTo));
  expect(status).toEqual({ pending: [], offline: false, stopped: null, stored: true });
  expect(server.mostInFlight).toBe(1);
};

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  server = new FakeEventServer();
  open();
});
afterEach(() => {
  outbox.close();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('with a connection', () => {
  it('sends each event as it happens, and the server rebuilds the same game', async () => {
    for (let order = 1; order <= game.length; order++) {
      scoredUpTo(order);
      await pass(150);
    }
    expectAllSent();
    expect(server.requests).toHaveLength(game.length);
    expect(replayGame('g', server.events)).toEqual(replayGame('g', game));
  });

  it('sends a long list in batches, one after another', async () => {
    scoredUpTo(game.length);
    await pass(LONG);
    expectAllSent();
    expect(server.requests.slice(0, 2)).toEqual([
      `1-${MAX_EVENTS_PER_REQUEST}`,
      `${MAX_EVENTS_PER_REQUEST + 1}-${Math.min(game.length, 2 * MAX_EVENTS_PER_REQUEST)}`,
    ]);
  });

  it('sends together what was added during a request', async () => {
    scoredUpTo(1);
    await pass(50);
    scoredUpTo(2);
    scoredUpTo(5);
    expect(pendingOrders()).toEqual([1, 2, 3, 4, 5]);
    await pass(200);
    expect(server.requests).toEqual(['1-1', '2-5']);
    expectAllSent(5);
  });

  it('is not taken back by a shorter list', async () => {
    scoredUpTo(5);
    outbox.update([]);
    await pass(500);
    expectAllSent(5);
    expect(loadTournamentGame('g')?.events).toHaveLength(5);
  });
});

describe('when the connection drops', () => {
  it('goes on in the middle of a game, and catches up when it is back', async () => {
    for (let order = 1; order <= game.length; order++) {
      if (order === 40) server.trouble = 'down';
      if (order === 90) server.trouble = null;
      scoredUpTo(order);
      await pass(1_000);
      if (order === 80) {
        expect(status).toMatchObject({ offline: true, stopped: null });
        expect(pendingOrders()[0]).toBe(40);
        expect(status.pending).toHaveLength(41);
      }
    }
    await pass(LONG);
    expectAllSent();
  });

  it.each(['down', 429, 500, 503] as const)('waits longer after each try (%s)', async (trouble) => {
    server.trouble = trouble;
    scoredUpTo(3);
    const triedAt: number[] = [];
    const start = Date.now();
    for (let s = 0; s < 130; s++) {
      while (triedAt.length < server.requests.length)
        triedAt.push(Math.floor((Date.now() - start) / 1000));
      await pass(1_000);
    }
    const waits = triedAt.slice(1).map((at, i) => at - triedAt[i]);
    expect(waits.slice(0, 4).every((wait, i) => i === 0 || wait > waits[i - 1])).toBe(true);
    expect(Math.max(...waits)).toBeLessThanOrEqual(31);
    server.trouble = null;
    await pass(LONG);
    expectAllSent(3);
  });

  it('tries at once when it is woken', async () => {
    server.trouble = 'down';
    scoredUpTo(3);
    await pass(40_000);
    server.trouble = null;
    outbox.wake();
    await pass(100);
    expectAllSent(3);
  });

  it('tries at once if it was woken during a request that then failed', async () => {
    server.trouble = 'down';
    scoredUpTo(3);
    await pass(50);
    server.trouble = null;
    outbox.wake();
    await pass(200);
    expectAllSent(3);
  });

  it('gives up a request that hangs', async () => {
    server.trouble = 'hangs';
    scoredUpTo(3);
    await pass(19_000);
    expect(status.offline).toBe(false);
    server.trouble = null;
    await pass(5_000);
    expect(server.events).toEqual(game.slice(0, 3));
    expect(status).toMatchObject({ pending: [], offline: false });
  });

  it('sends again a batch whose answer was lost', async () => {
    server.trouble = 'answerLost';
    scoredUpTo(3);
    await pass(200);
    expect(server.events).toHaveLength(3);
    expect(status.pending).toHaveLength(3);
    server.trouble = null;
    scoredUpTo(6);
    await pass(LONG);
    expectAllSent(6);
  });
});

it('goes back to what the server is missing', async () => {
  scoredUpTo(20);
  await pass(200);
  server.events = server.events.slice(0, 7); // restored from a backup
  scoredUpTo(21);
  await pass(1_000);
  expect(server.requests).toEqual(['1-20', '21-21', '8-21']);
  expectAllSent(21);
});

describe('when someone else took control', () => {
  it('sends nothing recorded while offline, and keeps it', async () => {
    scoredUpTo(10);
    await pass(200);
    server.trouble = 'down';
    scoredUpTo(15);
    await pass(1_000);

    server.control = 2;
    const theirs = { ...game[10], id: 'theirs', control: 2 };
    server.append([theirs]);
    server.trouble = null;
    await pass(LONG);
    expect(status.stopped).toMatchObject({ reason: 'wrongControl', control: 2 });
    expect(status.offline).toBe(false);
    expect(pendingOrders()).toEqual([11, 12, 13, 14, 15]);
    expect(server.events).toEqual([...game.slice(0, 10), theirs]);

    // For good: neither a new event, the connection nor a reload sends anything.
    const requests = server.requests.length;
    scoredUpTo(16);
    outbox.wake();
    outbox.close();
    open();
    await pass(LONG);
    expect(server.requests).toHaveLength(requests);
    expect(status.stopped).toMatchObject({ reason: 'wrongControl', control: 2 });
    expect(pendingOrders()).toEqual([11, 12, 13, 14, 15, 16]);
  });

  it('does not list as unsent what had arrived without an answer', async () => {
    server.trouble = 'answerLost';
    scoredUpTo(13);
    await pass(200);
    server.trouble = 'down';
    scoredUpTo(20);
    await pass(5_000);
    server.control = 2;
    server.trouble = null;
    await pass(LONG);
    expect(server.events).toEqual(game.slice(0, 13));
    expect(status.stopped).toMatchObject({ reason: 'wrongControl', control: 2 });
    expect(pendingOrders()).toEqual([14, 15, 16, 17, 18, 19, 20]);
  });
});

describe('when it is refused for another reason', () => {
  it('says why, with everything before the wrong event sent', async () => {
    server.unreadable = 12;
    scoredUpTo(30);
    await pass(LONG);
    expect(status.stopped).toMatchObject({ reason: 'malformed' });
    expect(server.events).toEqual(game.slice(0, 11));
    expect(pendingOrders()[0]).toBe(12);
  });

  it('sends in smaller batches what is too large for one request', async () => {
    server.maxEvents = 60;
    scoredUpTo(MAX_EVENTS_PER_REQUEST);
    await pass(LONG);
    expect(server.requests.slice(0, 4)).toEqual(['1-200', '1-100', '1-50', '51-100']);
    expectAllSent(MAX_EVENTS_PER_REQUEST);
  });

  it('says that another event is in its place', async () => {
    server.events = [{ ...game[0], id: 'other' }];
    scoredUpTo(3);
    await pass(LONG);
    expect(status.stopped).toMatchObject({ reason: 'orderTaken', order: 1 });
    expect(status.pending).toHaveLength(3);
  });

  it('asks no more about a removed game, even after a reload', async () => {
    server.removed = true;
    scoredUpTo(3);
    await pass(LONG);
    expect(status.stopped).toMatchObject({ reason: 'noSuchGame' });
    const requests = server.requests.length;
    outbox.close();
    open();
    expect(status.stopped).toMatchObject({ reason: 'noSuchGame' });
    await pass(LONG);
    expect(server.requests).toHaveLength(requests);
  });

  it('keeps the reason stored through a reload, until some events get through', async () => {
    server.trouble = 410;
    scoredUpTo(3);
    await pass(LONG);
    outbox.close();
    server.trouble = 'down';
    open();
    // Stored even as more is scored while the server cannot be asked again.
    scoredUpTo(4);
    await pass(1_000);
    expect(loadTournamentGame('g')?.stop).toEqual({ reason: 'rejected', status: 410 });
    server.trouble = null;
    await pass(LONG);
    expect(loadTournamentGame('g')?.stop).toBeNull();
    expectAllSent(4);
  });

  it('says that the request was turned away, and asks again after a reload', async () => {
    server.trouble = 403;
    scoredUpTo(3);
    await pass(LONG);
    expect(status.stopped).toMatchObject({ reason: 'rejected', status: 403 });
    outbox.close();
    server.trouble = null;
    open();
    await pass(1_000);
    expectAllSent(3);
  });
});

describe('on this phone', () => {
  it('goes on after closing the browser with events pending', async () => {
    scoredUpTo(10);
    await pass(200);
    server.trouble = 'down';
    scoredUpTo(25);
    await pass(50);
    outbox.close();
    sessionStorage.clear();
    await pass(100);

    server.trouble = null;
    expect(loadTournamentGame('g')).toMatchObject({ confirmed: 10, events: game.slice(0, 25) });
    open();
    expect(status.pending).toHaveLength(15);
    await pass(200);
    expect(server.requests).toEqual(['1-10', '11-25', '11-25']);
    expectAllSent(25);
  });

  it('sends the game from memory when it cannot be stored', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    scoredUpTo(10);
    await pass(200);
    expect(server.events).toEqual(game.slice(0, 10));
    expect(status).toMatchObject({ pending: [], stored: false });
  });
});
