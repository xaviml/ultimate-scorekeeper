import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import {
  defaultConfig,
  emptyReplay,
  receiveEvents,
  recordAction,
  replayGame,
  type GameConfig,
  type GameEvent,
  type GameReplay,
  type RecordableAction,
} from '@scorekeeper/core';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as schema from '../db/schema';
import { appendEvents, readEvents, type GameRef } from '../gameEvents';

const client = new PGlite();
const db = drizzle(client, { schema });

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
function recordGame(gameId: string): GameReplay {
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

/** Events arrive as text, parsed by whoever receives them. */
const sent = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

let tournamentId: string;
let divisionId: string;
let game: GameRef;
let events: GameEvent[];
let scored: GameReplay;

const newGame = async (): Promise<GameRef> => {
  const [added] = await db.insert(schema.games).values({ tournamentId, divisionId }).returning();
  return { tournamentId, gameId: added!.id };
};

const handOver = (control: number) =>
  db.update(schema.games).set({ control }).where(eq(schema.games.id, game.gameId));

const append = (some: readonly unknown[], to = game) => appendEvents(db, to, sent(some));

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)),
  });
  const [tournament] = await db
    .insert(schema.tournaments)
    .values({ name: 'Cup', slug: 'cup', startsOn: '2027-04-10', endsOn: '2027-04-11' })
    .returning();
  tournamentId = tournament!.id;
  const [division] = await db
    .insert(schema.divisions)
    .values({ tournamentId, name: 'Mixed', rules: defaultConfig })
    .returning();
  divisionId = division!.id;
});
beforeEach(async () => {
  game = await newGame();
  scored = recordGame(game.gameId);
  events = [...scored.events];
});
afterAll(() => client.close());

describe('a stored game', () => {
  it('is rebuilt as it was scored', async () => {
    // One by one, as they happen.
    for (const event of events)
      expect(await append([event])).toEqual({ ok: true, last: event.order });

    const stored = await readEvents(db, game);
    expect(stored).toEqual(sent(events));
    expect(replayGame(game.gameId, stored).state).toEqual(replayGame(game.gameId, events).state);
    expect(sent(replayGame(game.gameId, stored).state)).toEqual(sent(scored.state));

    const followed = receiveEvents(emptyReplay(game.gameId), stored);
    expect(followed).toMatchObject({ missingFrom: null, newerVersion: false });
    expect(sent(followed.confirmed.state)).toEqual(sent(scored.state));
  });

  it('can be read from any order on, to catch up', async () => {
    await append(events);
    const behind = receiveEvents(emptyReplay(game.gameId), events.slice(0, 10)).confirmed;
    const rest = await readEvents(db, game, 11);

    expect(rest[0]!.order).toBe(11);
    expect(sent(receiveEvents(behind, rest).confirmed.state)).toEqual(sent(scored.state));
    expect(await readEvents(db, game, events.length + 1)).toEqual([]);
  });

  it('keeps one game apart from another with the same event ids', async () => {
    const other = await newGame();
    await append(events);
    expect(await append(events.slice(0, 3), other)).toEqual({ ok: true, last: 3 });
    expect(await readEvents(db, game)).toHaveLength(events.length);
    expect(await readEvents(db, other)).toHaveLength(3);
  });
});

describe('appending', () => {
  it('takes a batch in any order', async () => {
    expect(await append([...events].reverse())).toEqual({ ok: true, last: events.length });
    expect(await readEvents(db, game)).toEqual(sent(events));
  });

  it('ignores an event that is already stored', async () => {
    await append(events.slice(0, 5));
    const before = await readEvents(db, game);

    expect(await append([events[1]])).toEqual({ ok: true, last: 5 });
    expect(await append([...events.slice(0, 8), events[6]])).toEqual({ ok: true, last: 8 });
    // The same id is the same event, whatever else it says now.
    expect(await append([{ ...events[0]!, order: 9, atMs: 0 }])).toEqual({ ok: true, last: 8 });
    expect((await readEvents(db, game)).slice(0, 5)).toEqual(before);
    expect(await readEvents(db, game)).toHaveLength(8);
  });

  it('refuses a gap, and another event in a taken place', async () => {
    expect(await append([events[1]])).toEqual({ ok: false, reason: 'gap', missingFrom: 1 });
    await append(events.slice(0, 3));

    expect(await append([events[4]])).toEqual({ ok: false, reason: 'gap', missingFrom: 4 });
    expect(await append([events[3], events[5]])).toEqual({
      ok: false,
      reason: 'gap',
      missingFrom: 5,
    });
    expect(await append([{ ...events[2]!, id: 'another' }])).toEqual({
      ok: false,
      reason: 'orderTaken',
      order: 3,
    });
    expect(await readEvents(db, game)).toEqual(sent(events.slice(0, 3)));
  });

  it('refuses new events under a control number that is not the game’s', async () => {
    await append(events.slice(0, 3));
    await handOver(2);
    const stale = { ok: false, reason: 'wrongControl', control: 2 };

    expect(await append([events[3]])).toEqual(stale);
    // Nor along with ones that were stored in time, which on their own are fine.
    expect(await append(events.slice(0, 4))).toEqual(stale);
    expect(await append(events.slice(0, 3))).toEqual({ ok: true, last: 3 });
    expect(await append([{ ...events[3]!, control: 3 }])).toEqual(stale);
    expect(await append([{ ...events[3]!, control: 2 }])).toEqual({ ok: true, last: 4 });
  });

  it('refuses what is not an event it can read, and stores none of its batch', async () => {
    const [first, second] = events;
    for (const bad of [
      null,
      { ...second, action: { type: 'WIN' } },
      { ...second, id: 'a\0b' },
      { ...second, order: 0 },
    ])
      expect(await append([first, bad])).toEqual({ ok: false, reason: 'malformed' });
    expect(await append([first, { ...second, rules: 99 }])).toEqual({
      ok: false,
      reason: 'newerVersion',
    });
    expect(await readEvents(db, game)).toEqual([]);
  });

  it('knows a game only in its tournament', async () => {
    await append(events.slice(0, 2));
    const elsewhere = { ...game, tournamentId: crypto.randomUUID() };

    expect(await append(events, elsewhere)).toEqual({ ok: false, reason: 'noSuchGame' });
    expect(await readEvents(db, elsewhere)).toEqual([]);
  });

  it('stays in one piece when appends arrive at once', async () => {
    const results = await Promise.all([
      append(events.slice(0, 10)),
      append(events.slice(0, 10)),
      append(events.slice(0, 6)),
      // Two devices with something else to say in the same place.
      append([{ ...events[0]!, id: 'another' }]),
    ]);

    expect(results.slice(0, 3).every((result) => result.ok)).toBe(true);
    const stored = await readEvents(db, game);
    expect(stored.map((event) => event.order)).toEqual(events.slice(0, 10).map((e) => e.order));
    expect(new Set(stored.map((event) => event.id)).size).toBe(10);
  });
});
