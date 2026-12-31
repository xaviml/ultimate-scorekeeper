import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import {
  gameListingSchema,
  organizerGameSchema,
  type OrganizerGame,
  type Tournament,
  type TournamentDivision,
} from '@scorekeeper/contracts';
import { defaultConfig, RULES_VERSION } from '@scorekeeper/core';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import * as schema from '../db/schema';
import { appendEvents } from '../gameEvents';
import { gameList } from '../gameList';
import type { LiveEvents } from '../liveEvents';
import { recordGame } from './recordedGame';
import { waitFor } from './waitFor';

const client = new PGlite();
const db = drizzle(client, { schema });

const ADA = 'aaaaaaaa-0000-4000-8000-000000000001';
const BOB = 'bbbbbbbb-0000-4000-8000-000000000002';
const NOBODY = 'cccccccc-0000-4000-8000-000000000003';

const server = createApp(
  db,
  {
    methods: { google: false, email: true },
    handler: () => new Response(null, { status: 404 }),
    codeOf: async () => null,
    organizerOf: async (request) => {
      const id = request.headers.get('X-Test-Organizer');
      return id ? { id } : null;
    },
  },
  async () => false,
  {} as LiveEvents,
  'a secret for tests',
);

const ask = (who: string | null, method: string, path: string, body?: unknown) =>
  server.request(`/api/tournaments${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(who && { 'X-Test-Organizer': who }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const answered = async <T>(response: Response) => {
  expect(response.ok).toBe(true);
  return (await response.json()) as T;
};

const tournamentOf = async (who: string) => {
  const details = { name: 'Cup', startsOn: '2027-04-10', endsOn: '2027-04-11', venue: null };
  return (await answered<Tournament>(await ask(who, 'POST', '', details))).id;
};
const addDivision = async (who: string, tournamentId: string, name: string) => {
  const stats = { goals: false, turnovers: false, turnoverPlayers: false, passes: false };
  const details = { name, rules: defaultConfig, stats };
  const response = await ask(who, 'POST', `/${tournamentId}/divisions`, details);
  return (await answered<TournamentDivision>(response)).id;
};

/** A game with as many of the recorded game's events as asked for. */
const addGame = async (tournamentId: string, divisionId: string, count = 0) => {
  const [added] = await db.insert(schema.games).values({ tournamentId, divisionId }).returning();
  const gameId = added!.id;
  const events = recordGame(gameId).events.slice(0, count);
  expect(await appendEvents(db, { tournamentId, gameId }, events)).toMatchObject({ ok: true });
  return gameId;
};

const list = async (who: string, tournamentId: string) => {
  const games = await answered<OrganizerGame[]>(await ask(who, 'GET', `/${tournamentId}/games`));
  for (const game of games) expect(organizerGameSchema.parse(game)).toEqual(game);
  return games;
};

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)),
  });
  await db.insert(schema.users).values([
    { id: ADA, name: 'Ada', email: 'ada@example.com' },
    { id: BOB, name: 'Bob', email: 'bob@example.com' },
  ]);
});

let adas: string;
let bobs: string;
let mixed: string;

beforeEach(async () => {
  await db.delete(schema.tournaments);
  adas = await tournamentOf(ADA);
  bobs = await tournamentOf(BOB);
  mixed = await addDivision(ADA, adas, 'Mixed');
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(() => client.close());

const ALL = Infinity;

describe('the list of games', () => {
  it('says how each one stands, in progress or finished', async () => {
    const open = await addDivision(ADA, adas, 'Open');
    const played = await addGame(adas, open, ALL);
    // Kickoff, a pull, a pass, a turnover, a pass and a goal.
    const going = await addGame(adas, mixed, 7);
    await db.update(schema.games).set({ scorekeeper: 'Grace' }).where(eq(schema.games.id, going));

    const games = await list(ADA, adas);
    expect(games).toMatchObject([
      {
        id: going,
        division: { id: mixed, name: 'Mixed' },
        scorekeeper: 'Grace',
        readable: true,
        summary: {
          teams: defaultConfig.teams,
          scores: { A: 1, B: 0 },
          status: 'inProgress',
          timeZone: 'Europe/Madrid',
          clock: { running: true, stopsAtMs: null },
        },
      },
      {
        id: played,
        division: { id: open, name: 'Open' },
        scorekeeper: null,
        summary: {
          scores: { A: 5, B: 1 },
          status: 'finished',
          clock: { running: false },
        },
      },
    ]);
  });

  it('has a game in which nothing has happened, and none when there are none', async () => {
    expect(await list(ADA, adas)).toEqual([]);
    const id = await addGame(adas, mixed);
    expect(await list(ADA, adas)).toEqual([
      {
        id,
        division: { id: mixed, name: 'Mixed' },
        summary: null,
        readable: true,
        lastEvent: null,
        streamUrl: null,
        scorekeeper: null,
        prepared: null,
      },
    ]);
  });

  it('is not lost to a game that cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fine = await addGame(adas, mixed, 7);
    const newer = await addGame(adas, mixed, 7);
    const broken = await addGame(adas, mixed, 1);
    const stored = { tournamentId: adas, format: 1, rules: 1, control: 1, atMs: Date.now() };
    await db.insert(schema.gameEvents).values([
      {
        ...stored,
        gameId: newer,
        order: 8,
        id: 'next',
        rules: RULES_VERSION + 1,
        action: { type: 'BEGIN_PLAY' },
      },
      // Without teams, the rules cannot make anything of it.
      {
        ...stored,
        gameId: broken,
        order: 2,
        id: 'next',
        action: { type: 'START_GAME', config: {} } as never,
      },
    ]);

    const games = new Map((await list(ADA, adas)).map((game) => [game.id, game]));
    expect(games.get(fine)).toMatchObject({ readable: true, summary: { scores: { A: 1, B: 0 } } });
    // As far as it could be read.
    expect(games.get(newer)).toMatchObject({
      readable: false,
      summary: { scores: { A: 1, B: 0 } },
    });
    expect(games.get(broken)).toMatchObject({
      readable: false,
      summary: { teams: defaultConfig.teams },
    });
  });

  it('only tells the scorekeeper’s name to whoever asks for it', async () => {
    const id = await addGame(adas, mixed, 7);
    await db.update(schema.games).set({ scorekeeper: 'Grace' }).where(eq(schema.games.id, id));

    const [game] = await gameList(db, adas).read();
    expect(gameListingSchema.strict().parse(game!.listing)).toEqual(game!.listing);
    expect(JSON.stringify(game!.listing)).not.toContain('Grace');
  });
});

describe('deleting a game', () => {
  it('takes its events with it, and lets its division be removed', async () => {
    const id = await addGame(adas, mixed, 7);
    const division = `/${adas}/divisions/${mixed}`;
    expect((await ask(ADA, 'DELETE', division)).status).toBe(409);

    expect((await ask(ADA, 'DELETE', `/${adas}/games/${id}`)).status).toBe(204);
    expect(await list(ADA, adas)).toEqual([]);
    expect(await db.select().from(schema.gameEvents)).toEqual([]);
    expect((await ask(ADA, 'DELETE', `/${adas}/games/${id}`)).status).toBe(404);
    expect(await appendEvents(db, { tournamentId: adas, gameId: id }, [])).toEqual({
      ok: false,
      reason: 'noSuchGame',
    });

    expect((await ask(ADA, 'DELETE', division)).status).toBe(204);
  });

  it('leaves the others', async () => {
    const [twice, kept] = [await addGame(adas, mixed, 7), await addGame(adas, mixed, 7)];
    await ask(ADA, 'DELETE', `/${adas}/games/${twice}`);
    expect((await list(ADA, adas)).map(({ id }) => id)).toEqual([kept]);
  });
});

describe('another tournament’s games', () => {
  it('are not in the list', async () => {
    await addGame(adas, mixed, 7);
    expect(await list(BOB, bobs)).toEqual([]);
  });

  it('answer like missing ones, by their tournament and by one’s own', async () => {
    const id = await addGame(adas, mixed, 7);
    const all = async (response: Response) => ({
      status: response.status,
      headers: [...response.headers],
      body: await response.text(),
    });
    const missing = await all(await ask(BOB, 'DELETE', `/${bobs}/games/${NOBODY}`));
    expect(missing.status).toBe(404);

    for (const path of [`/${adas}/games/${id}`, `/${bobs}/games/${id}`, `/${bobs}/games/nothing`])
      expect(await all(await ask(BOB, 'DELETE', path))).toEqual(missing);
    for (const path of ['/games', '/games/live'])
      expect((await ask(BOB, 'GET', `/${adas}${path}`)).status).toBe(404);
    expect(await list(ADA, adas)).toHaveLength(1);
  });

  it('are nobody’s without signing in', async () => {
    const id = await addGame(adas, mixed, 7);
    for (const [method, path] of [
      ['GET', '/games'],
      ['GET', '/games/live'],
      ['DELETE', `/games/${id}`],
    ] as const)
      expect((await ask(null, method, `/${adas}${path}`)).status).toBe(401);
    expect(await list(ADA, adas)).toHaveLength(1);
  });
});

describe('a game’s streaming link', () => {
  const set = (who: string | null, gameId: string, body: unknown, tournamentId = adas) =>
    ask(who, 'PUT', `/${tournamentId}/games/${gameId}`, body);
  const link = async () => (await gameList(db, adas).read())[0]!.listing.streamUrl;
  const streamUrl = 'https://youtu.be/final';
  const withAnnounce = createApp(
    db,
    {
      methods: { google: false, email: true },
      handler: () => new Response(null, { status: 404 }),
      codeOf: async () => null,
      organizerOf: async () => ({ id: ADA }),
    },
    async () => false,
    {} as LiveEvents,
    'a secret for tests',
  );

  it('is set and taken off by an organizer, and announced', async () => {
    const id = await addGame(adas, mixed, 7);
    const heard: string[] = [];
    const stop = await client.listen('game_events', (ids) => void heard.push(ids));
    const response = await withAnnounce.request(`/api/tournaments/${adas}/games/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ streamUrl }),
    });
    expect(response.status).toBe(204);
    await waitFor(() => expect(heard).toEqual([`${adas}/${id}`]));
    await stop();
    expect(await link()).toBe(streamUrl);

    expect((await set(ADA, id, { streamUrl: null })).status).toBe(204);
    expect(await link()).toBeNull();
  });

  it('is only an http or https address', async () => {
    const id = await addGame(adas, mixed);
    for (const body of [{ streamUrl: 'javascript:alert(1)' }, { streamUrl: '' }, {}])
      expect((await set(ADA, id, body)).status, JSON.stringify(body)).toBe(400);
    expect(await link()).toBeNull();
  });

  it('is not for anyone else to set, nor on a game of another tournament', async () => {
    const id = await addGame(adas, mixed);
    expect((await set(null, id, { streamUrl })).status).toBe(401);
    expect((await set(BOB, id, { streamUrl })).status).toBe(404);
    expect((await set(BOB, id, { streamUrl }, bobs)).status).toBe(404);
    for (const gameId of [crypto.randomUUID(), 'nothing'])
      expect((await set(ADA, gameId, { streamUrl })).status).toBe(404);
    expect(await link()).toBeNull();
  });
});
