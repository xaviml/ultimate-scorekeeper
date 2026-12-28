import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import {
  tournamentDivisionSchema,
  type DivisionRules,
  type Tournament,
  type TournamentDivision,
} from '@scorekeeper/contracts';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import * as schema from '../db/schema';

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
    organizerOf: async (request) => {
      const id = request.headers.get('X-Test-Organizer');
      return id ? { id } : null;
    },
  },
  async () => false,
);

const ask = (who: string | null, method: string, path: string, body?: unknown) =>
  server.request(`/api/tournaments${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(who && { 'X-Test-Organizer': who }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const RULES: DivisionRules = {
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
  waterBreaks: { enabled: true, atScores: [4, 12], durationSeconds: 180 },
};
const MIXED = { name: 'Mixed', rules: RULES };

const tournamentOf = async (who: string) => {
  const response = await ask(who, 'POST', '', {
    name: 'Spring Cup',
    startsOn: '2027-04-10',
    endsOn: '2027-04-11',
    venue: null,
  });
  return `/${((await response.json()) as Tournament).id}/divisions`;
};

const add = async (who: string, divisions: string, details: object = MIXED) => {
  const response = await ask(who, 'POST', divisions, details);
  expect(response.status).toBe(201);
  return tournamentDivisionSchema.parse(await response.json());
};

const list = async (who: string, divisions: string) =>
  (await (await ask(who, 'GET', divisions)).json()) as TournamentDivision[];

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

/** Ada's tournament and Bob's, each as the address of its divisions. */
let adas: string;
let bobs: string;

beforeEach(async () => {
  await db.delete(schema.tournaments);
  adas = await tournamentOf(ADA);
  bobs = await tournamentOf(BOB);
});

afterAll(() => client.close());

describe('an organizer', () => {
  it('adds several divisions, each with its own rules', async () => {
    const mixed = await add(ADA, adas);
    const women = await add(ADA, adas, {
      name: ' Women ',
      rules: {
        ...RULES,
        division: 'women',
        lineSize: 5,
        targetScore: 13,
        halfScore: 7,
        waterBreaks: { ...RULES.waterBreaks, enabled: false },
        statsMode: 'players',
      },
    });

    expect(mixed).toEqual({ ...MIXED, id: mixed.id });
    expect(women.name).toBe('Women');
    expect(women.rules).not.toHaveProperty('statsMode');
    expect(await list(ADA, adas)).toEqual([mixed, women]);
    expect(await list(BOB, bobs)).toEqual([]);
  });

  it('edits and removes one, leaving the others', async () => {
    const mixed = await add(ADA, adas);
    const other = await add(ADA, adas, { ...MIXED, name: 'Open' });
    const edited = {
      name: 'Mixed B',
      rules: { ...RULES, waterBreaks: { ...RULES.waterBreaks, enabled: false } },
    };

    const response = await ask(ADA, 'PUT', `${adas}/${mixed.id}`, edited);
    expect(await response.json()).toEqual({ ...edited, id: mixed.id });
    expect(await list(ADA, adas)).toEqual([{ ...edited, id: mixed.id }, other]);

    expect((await ask(ADA, 'DELETE', `${adas}/${mixed.id}`)).status).toBe(204);
    expect(await list(ADA, adas)).toEqual([other]);
  });
});

describe('someone else’s division', () => {
  const requests = [
    ['PUT', { ...MIXED, name: 'Stolen' }],
    ['PUT', { name: '' }],
    ['DELETE', undefined],
  ] as const;

  it.each(requests)(
    'answers %s like a missing one, through its tournament',
    async (method, body) => {
      const theirs = await add(ADA, adas);

      const refused = await answer(await ask(BOB, method, `${adas}/${theirs.id}`, body));
      expect(refused.status).toBe(404);
      expect(refused).toEqual(await answer(await ask(BOB, method, `${adas}/${NOBODY}`, body)));
      expect(await list(ADA, adas)).toEqual([theirs]);
    },
  );

  it.each(requests)('answers %s like a missing one, through your own', async (method, body) => {
    const theirs = await add(ADA, adas);

    const refused = await answer(await ask(BOB, method, `${bobs}/${theirs.id}`, body));
    expect(refused).toEqual(await answer(await ask(BOB, method, `${bobs}/${NOBODY}`, body)));
    expect(refused).toEqual(await answer(await ask(BOB, method, `${bobs}/not-an-id`, body)));
    expect(await list(ADA, adas)).toEqual([theirs]);
    expect(await list(BOB, bobs)).toEqual([]);
  });

  it('cannot be listed or added to', async () => {
    await add(ADA, adas);

    expect((await ask(BOB, 'GET', adas)).status).toBe(404);
    expect((await ask(BOB, 'POST', adas, MIXED)).status).toBe(404);
    expect(await list(ADA, adas)).toHaveLength(1);
  });
});

it('everything is refused without signing in', async () => {
  const { id } = await add(ADA, adas);

  const statuses = [
    await ask(null, 'GET', adas),
    await ask(null, 'POST', adas, MIXED),
    await ask(null, 'PUT', `${adas}/${id}`, MIXED),
    await ask(null, 'DELETE', `${adas}/${id}`),
  ].map((response) => response.status);

  expect(statuses).toEqual([401, 401, 401, 401]);
  expect(await list(ADA, adas)).toHaveLength(1);
});

it.each([
  ['a blank name', { name: '  ' }],
  ['an endless name', { name: 'x'.repeat(51) }],
  ['no rules', { rules: undefined }],
  ['half a set of rules', { rules: { targetScore: 15 } }],
  ['no players on the field', { rules: { ...RULES, lineSize: 0 } }],
  ['a category there is not', { rules: { ...RULES, division: 'juniors' } }],
  ['a half that is not before the end', { rules: { ...RULES, halfScore: 15 } }],
])('a division is refused with %s', async (_, wrong) => {
  const mixed = await add(ADA, adas);

  expect((await ask(ADA, 'POST', adas, { ...MIXED, ...wrong })).status).toBe(400);
  expect((await ask(ADA, 'PUT', `${adas}/${mixed.id}`, { ...MIXED, ...wrong })).status).toBe(400);
  expect(await list(ADA, adas)).toEqual([mixed]);
});

it('a half out of reach does not matter without half-time', async () => {
  await add(ADA, adas, {
    ...MIXED,
    rules: { ...RULES, halfTimeEnabled: false, halfScore: 20 },
  });
});

describe('removing a division with something in it', () => {
  /** A division with a team, `played` games with an event and one without any. */
  async function inUse(played: number) {
    const { id } = await add(ADA, adas);
    const tournamentId = adas.slice(1).split('/')[0]!;
    await db
      .insert(schema.teams)
      .values({ tournamentId, divisionId: id, name: 'RAVENS', color: '#000000' });
    for (let i = 0; i <= played; i++) {
      const [game] = await db
        .insert(schema.games)
        .values({ tournamentId, divisionId: id })
        .returning();
      // Two events, to be counted as one game.
      for (let order = 1; i < played && order <= 2; order++)
        await db.insert(schema.gameEvents).values({
          tournamentId,
          gameId: game!.id,
          order,
          id: `${order}`,
          format: 1,
          rules: 1,
          control: 1,
          atMs: 0,
          action: { type: 'BEGIN_PLAY' },
        });
    }
    return `${adas}/${id}`;
  }

  it('says what would be lost, and keeps it', async () => {
    const division = await inUse(2);

    const refused = await ask(ADA, 'DELETE', division);
    expect(refused.status).toBe(409);
    expect(await refused.json()).toEqual({ games: 2, teams: 1 });
    expect(await list(ADA, adas)).toHaveLength(1);
  });

  it('removes it once the games it has are accepted', async () => {
    const division = await inUse(2);

    // There were fewer when whoever asks was told.
    expect((await ask(ADA, 'DELETE', `${division}?games=1`)).status).toBe(409);
    expect((await ask(ADA, 'DELETE', `${division}?games=2`)).status).toBe(204);
    expect(await list(ADA, adas)).toEqual([]);
    expect(await db.select().from(schema.gameEvents)).toEqual([]);
  });

  it('asks about its teams though no game was played', async () => {
    const division = await inUse(0);

    const refused = await ask(ADA, 'DELETE', division);
    expect(await refused.json()).toEqual({ games: 0, teams: 1 });
    expect((await ask(ADA, 'DELETE', `${division}?games=0`)).status).toBe(204);
  });
});

it('a tournament takes its divisions with it', async () => {
  await add(ADA, adas);
  await db.delete(schema.tournaments);

  expect(await db.select().from(schema.divisions)).toEqual([]);
});
