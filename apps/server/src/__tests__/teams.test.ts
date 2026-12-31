import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import {
  tournamentTeamSchema,
  type Tournament,
  type TournamentDivision,
  type TournamentTeam,
} from '@scorekeeper/contracts';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import * as schema from '../db/schema';
import type { LiveEvents } from '../liveEvents';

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
      return id ? { id, email: `${id}@example.org` } : null;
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

const RULES = {
  division: 'mixed',
  mixedRule: 'A',
  lineSize: 7,
  winConditionsEnabled: true,
  targetScore: 15,
  timeLimitMinutes: 100,
  endCap: { kind: 'cap', plus: 1 },
  halfTimeEnabled: true,
  halfScore: 8,
  halfTimeLimitMinutes: 55,
  halfTimeBreakSeconds: 420,
  halfCap: { kind: 'cap', plus: 1 },
  timeouts: {
    enabled: true,
    perHalf: null,
    perGame: 2,
    durationSeconds: 75,
    disallowLastFiveMinutes: false,
  },
  waterBreaks: { enabled: false, atScores: [4, 12], durationSeconds: 180 },
};

const RAVENS = {
  name: 'Ravens',
  color: '#1f6feb',
  players: [
    { number: '12', name: 'Marc', gender: 'male' },
    { number: '7', name: 'Ada', gender: 'female' },
    { number: '', name: 'Kim' },
    { number: '3', name: '' },
  ],
};

const tournamentOf = async (who: string) => {
  const response = await ask(who, 'POST', '', {
    name: 'Spring Cup',
    startsOn: '2027-04-10',
    endsOn: '2027-04-11',
    venue: null,
  });
  return `/${((await response.json()) as Tournament).id}`;
};

/** A new division of a tournament, as the address of its teams. */
const divisionOf = async (who: string, tournament: string, name = 'Mixed') => {
  const response = await ask(who, 'POST', `${tournament}/divisions`, {
    name,
    rules: RULES,
    stats: { goals: false, turnovers: false, turnoverPlayers: false, passes: false },
  });
  return `${tournament}/divisions/${((await response.json()) as TournamentDivision).id}/teams`;
};

const add = async (who: string, teams: string, details: object = RAVENS) => {
  const response = await ask(who, 'POST', teams, details);
  expect(response.status).toBe(201);
  return tournamentTeamSchema.parse(await response.json());
};

const list = async (who: string, teams: string) =>
  (await (await ask(who, 'GET', teams)).json()) as TournamentTeam[];

/** All that tells one answer from another. */
const answer = async (response: Response) => ({
  status: response.status,
  headers: [...response.headers],
  body: await response.text(),
});

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)),
  });
  await db.insert(schema.users).values([
    { id: ADA, name: 'Ada', email: 'ada@example.com' },
    { id: BOB, name: '', email: 'bob@example.com' },
  ]);
});

/** A division of Ada's tournament and one of Bob's, each as the address of its teams. */
let adas: string;
let bobs: string;
let adasTournament: string;
let bobsTournament: string;

beforeEach(async () => {
  await db.delete(schema.tournaments);
  adasTournament = await tournamentOf(ADA);
  bobsTournament = await tournamentOf(BOB);
  adas = await divisionOf(ADA, adasTournament);
  bobs = await divisionOf(BOB, bobsTournament);
});

afterAll(() => client.close());

describe('an organizer', () => {
  it('adds teams, in capitals, with their rosters as written', async () => {
    const ravens = await add(ADA, adas);
    const foxes = await add(ADA, adas, { name: ' Foxes ', color: '#fff', players: [] });

    expect(ravens).toMatchObject({ name: 'RAVENS', color: '#1f6feb' });
    expect(ravens.players).toEqual(
      RAVENS.players.map((player) => ({ id: expect.any(String), ...player })),
    );
    expect(foxes).toMatchObject({ name: 'FOXES', players: [] });
    expect(await list(ADA, adas)).toEqual([foxes, ravens]);
    expect(await list(BOB, bobs)).toEqual([]);
  });

  it('edits one, whose players keep their ids', async () => {
    const ravens = await add(ADA, adas);
    const foxes = await add(ADA, adas, { ...RAVENS, name: 'Foxes' });
    const [marc, ada] = ravens.players;

    const response = await ask(ADA, 'PUT', `${adas}/${ravens.id}`, {
      name: 'Crows',
      color: '#000000',
      players: [
        ada,
        { ...marc, number: '21' },
        // An id that is another team's, one sent twice and a made-up one.
        { id: foxes.players[0]!.id, number: '1', name: 'New' },
        { id: ada!.id, number: '2', name: 'Twin' },
        { id: NOBODY, number: '4', name: 'Sam' },
      ],
    });
    const crows = tournamentTeamSchema.parse(await response.json());

    expect(crows).toMatchObject({ id: ravens.id, name: 'CROWS', color: '#000000' });
    expect(crows.players.map((p) => p.number)).toEqual(['7', '21', '1', '2', '4']);
    expect(crows.players.slice(0, 2).map((p) => p.id)).toEqual([ada!.id, marc!.id]);
    expect(new Set(crows.players.map((p) => p.id)).size).toBe(5);
    expect(crows.players[2]!.id).not.toBe(foxes.players[0]!.id);
    expect(crows.players[4]!.id).not.toBe(NOBODY);
    expect(await list(ADA, adas)).toEqual([crows, foxes]);
  });

  it('removes one with its roster', async () => {
    const ravens = await add(ADA, adas);
    const foxes = await add(ADA, adas, { ...RAVENS, name: 'Foxes' });

    expect((await ask(ADA, 'DELETE', `${adas}/${ravens.id}`)).status).toBe(204);
    expect(await list(ADA, adas)).toEqual([foxes]);
    expect(await db.select().from(schema.players)).toHaveLength(RAVENS.players.length);
  });

  it('cannot have two teams of one name in a division, but can in two', async () => {
    const ravens = await add(ADA, adas);
    const foxes = await add(ADA, adas, { ...RAVENS, name: 'Foxes' });

    expect((await ask(ADA, 'POST', adas, { ...RAVENS, name: 'ravens' })).status).toBe(409);
    expect((await ask(ADA, 'PUT', `${adas}/${foxes.id}`, RAVENS)).status).toBe(409);
    expect(await list(ADA, adas)).toEqual([foxes, ravens]);

    await add(ADA, await divisionOf(ADA, adasTournament, 'Open'));
    await add(BOB, bobs);
  });

  it('takes a roster as long and texts as wide as a game can hold', async () => {
    // Three bytes each, for the limit of a request's body (protection.ts).
    const long = '漢'.repeat(200);
    const team = await add(ADA, adas, {
      name: long,
      color: 'x'.repeat(64),
      players: Array.from({ length: 500 }, () => ({ number: long, name: long })),
    });
    expect(team.players).toHaveLength(500);
  });
});

describe('a team belongs to its division', () => {
  it('and is not reached through another one', async () => {
    const ravens = await add(ADA, adas);
    const open = await divisionOf(ADA, adasTournament, 'Open');

    expect(await list(ADA, open)).toEqual([]);
    expect((await ask(ADA, 'PUT', `${open}/${ravens.id}`, RAVENS)).status).toBe(404);
    expect((await ask(ADA, 'DELETE', `${open}/${ravens.id}`)).status).toBe(404);
    expect(await list(ADA, adas)).toEqual([ravens]);
  });

  it('which takes it along, as the tournament does', async () => {
    await add(ADA, adas);
    await ask(ADA, 'DELETE', adas.replace(/\/teams$/, ''));
    expect(await db.select().from(schema.teams)).toEqual([]);
    expect(await db.select().from(schema.players)).toEqual([]);

    await add(BOB, bobs);
    await db.delete(schema.tournaments);
    expect(await db.select().from(schema.players)).toEqual([]);
  });
});

describe('someone else’s teams', () => {
  const requests = [
    ['GET', '', undefined],
    ['POST', '', RAVENS],
    ['PUT', '/team', { ...RAVENS, name: 'Stolen' }],
    ['PUT', '/team', { name: '' }],
    ['DELETE', '/team', undefined],
  ] as const;

  it.each(requests)('answer %s %s like missing ones', async (method, rest, body) => {
    const theirs = await add(ADA, adas);
    const path = rest && `/${theirs.id}`;
    const division = adas.split('/')[3]!;
    const refused = async (teams: string) =>
      answer(await ask(BOB, method, `${teams}${path}`, body));
    const missing = await refused(`${bobsTournament}/divisions/${NOBODY}/teams`);
    expect(missing.status).toBe(404);

    // Through its own tournament, and through Bob's.
    expect(await refused(adas)).toEqual(missing);
    expect(await refused(`${bobsTournament}/divisions/${division}/teams`)).toEqual(missing);
    expect(await refused(`${bobsTournament}/divisions/not-an-id/teams`)).toEqual(missing);
    if (rest)
      expect((await refused(bobs)).status).toBe(method === 'PUT' && body!.name === '' ? 400 : 404);
    expect(await list(ADA, adas)).toEqual([theirs]);
  });

  it('are refused without signing in', async () => {
    const { id } = await add(ADA, adas);
    const statuses = [
      await ask(null, 'GET', adas),
      await ask(null, 'POST', adas, RAVENS),
      await ask(null, 'PUT', `${adas}/${id}`, RAVENS),
      await ask(null, 'DELETE', `${adas}/${id}`),
    ].map((response) => response.status);

    expect(statuses).toEqual([401, 401, 401, 401]);
    expect(await list(ADA, adas)).toHaveLength(1);
  });
});

it.each([
  ['a blank name', { name: '  ' }],
  ['an endless name', { name: 'x'.repeat(201) }],
  ['no colour', { color: ' ' }],
  ['no roster', { players: undefined }],
  ['a player with neither number nor name', { players: [{ number: ' ', name: '' }] }],
  ['a marking there is not', { players: [{ number: '1', name: '', gender: 'x' }] }],
  ['too many players', { players: Array(501).fill({ number: '1', name: '' }) }],
])('a team is refused with %s', async (_, wrong) => {
  const ravens = await add(ADA, adas);
  const other = { ...RAVENS, name: 'Other', ...wrong };

  expect((await ask(ADA, 'POST', adas, other)).status).toBe(400);
  expect((await ask(ADA, 'PUT', `${adas}/${ravens.id}`, other)).status).toBe(400);
  expect(await list(ADA, adas)).toEqual([ravens]);
});
