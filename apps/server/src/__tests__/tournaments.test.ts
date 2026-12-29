import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { tournamentSchema, type Tournament } from '@scorekeeper/contracts';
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

/** A header says who asks. signIn.test.ts covers how a real session does. */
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
  {} as LiveEvents,
  'a secret for tests',
);

const ask = (who: string | null, method: string, path = '', body?: unknown) =>
  server.request(`/api/tournaments${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(who && { 'X-Test-Organizer': who }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const SPRING = {
  name: 'Spring Cup',
  startsOn: '2027-04-10',
  endsOn: '2027-04-11',
  venue: 'Riverside fields',
};

const create = async (who: string, details: object = {}): Promise<Tournament> => {
  const response = await ask(who, 'POST', '', { ...SPRING, ...details });
  expect(response.status).toBe(201);
  return tournamentSchema.parse(await response.json());
};

const list = async (who: string) => (await (await ask(who, 'GET')).json()) as Tournament[];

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

beforeEach(async () => {
  await db.delete(schema.tournaments);
});

afterAll(() => client.close());

describe('an organizer', () => {
  it('starts with no tournaments', async () => {
    expect(await list(ADA)).toEqual([]);
  });

  it('creates one, and finds it in the list and at its address', async () => {
    const created = await create(ADA);
    expect(created).toEqual({ ...SPRING, id: created.id, slug: 'spring-cup' });

    expect(await list(ADA)).toEqual([created]);
    const response = await ask(ADA, 'GET', `/${created.id}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(created);
  });

  it('sees the latest first', async () => {
    await create(ADA, { name: 'Old', startsOn: '2026-04-10' });
    await create(ADA, { name: 'New' });

    expect((await list(ADA)).map((t) => t.name)).toEqual(['New', 'Old']);
  });

  it('edits everything but the slug, which is in the public link', async () => {
    const { id, slug } = await create(ADA);
    const edited = {
      name: 'Autumn Cup',
      startsOn: '2027-10-02',
      endsOn: '2027-10-02',
      venue: null,
    };

    const response = await ask(ADA, 'PUT', `/${id}`, { ...edited, slug: 'mine', id: NOBODY });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ...edited, id, slug });
    expect(await list(ADA)).toEqual([{ ...edited, id, slug }]);
  });

  it('shares a tournament with its other organizers, who can do the same', async () => {
    const { id } = await create(ADA);
    await db.insert(schema.tournamentOrganizers).values({ tournamentId: id, userId: BOB });

    expect(await list(BOB)).toHaveLength(1);
    expect((await ask(BOB, 'PUT', `/${id}`, { ...SPRING, name: 'Ours' })).status).toBe(200);
    expect(await list(ADA)).toMatchObject([{ name: 'Ours' }]);
  });
});

describe('someone else’s tournament', () => {
  it('is not in the list', async () => {
    await create(ADA);
    expect(await list(BOB)).toEqual([]);
  });

  it.each([
    ['GET', undefined],
    ['PUT', { ...SPRING, name: 'Stolen' }],
    ['PUT', { name: '' }],
  ])('answers %s like one that does not exist', async (method, body) => {
    const created = await create(ADA);

    const theirs = await answer(await ask(BOB, method, `/${created.id}`, body));
    expect(theirs.status).toBe(404);
    expect(theirs).toEqual(await answer(await ask(BOB, method, `/${NOBODY}`, body)));
    expect(theirs).toEqual(await answer(await ask(BOB, method, '/not-an-id', body)));

    expect(await list(ADA)).toEqual([created]);
  });
});

describe('without signing in', () => {
  it('everything is refused, whether the tournament exists or not', async () => {
    const { id } = await create(ADA);

    const statuses = [
      await ask(null, 'GET'),
      await ask(null, 'POST', '', SPRING),
      await ask(null, 'GET', `/${id}`),
      await ask(null, 'PUT', `/${id}`, { ...SPRING, name: 'Stolen' }),
      await ask(null, 'GET', `/${NOBODY}`),
    ].map((response) => response.status);

    expect(statuses).toEqual([401, 401, 401, 401, 401]);
    expect(await list(ADA)).toMatchObject([{ name: SPRING.name }]);
  });
});

describe('the details', () => {
  it.each([
    ['an end before the start', { endsOn: '2027-04-09' }],
    ['a day that does not exist', { endsOn: '2027-04-31' }],
    ['a date that is not one', { startsOn: 'soon' }],
    ['a year half typed', { startsOn: '0002-04-10' }],
    ['a blank name', { name: '   ' }],
    ['an endless name', { name: 'x'.repeat(101) }],
    ['no venue said at all', { venue: undefined }],
  ])('are refused with %s', async (_, wrong) => {
    const { id } = await create(ADA);

    expect((await ask(ADA, 'POST', '', { ...SPRING, ...wrong })).status).toBe(400);
    expect((await ask(ADA, 'PUT', `/${id}`, { ...SPRING, ...wrong })).status).toBe(400);
    expect(await list(ADA)).toMatchObject([SPRING]);
  });

  it('can be those of a single day, and are stored without spare spaces', async () => {
    expect(
      await create(ADA, { name: ' One day ', venue: ' ', endsOn: SPRING.startsOn }),
    ).toMatchObject({ name: 'One day', venue: null, endsOn: SPRING.startsOn });
  });
});

describe('the slug', () => {
  it.each([
    ["Torneig d'Estiu Ñandú 2027", 'torneig-d-estiu-nandu-2027'],
    ['¡Copa!', 'copa'],
    ['東京', 'tournament'],
    ['x'.repeat(100), 'x'.repeat(60)],
  ])('of %s is %s', async (name, slug) => {
    expect((await create(ADA, { name })).slug).toBe(slug);
  });

  it('is different for two tournaments with the same name', async () => {
    const slugs = [await create(ADA), await create(BOB), await create(BOB)].map((t) => t.slug);

    expect(slugs[0]).toBe('spring-cup');
    expect(slugs[1]).toMatch(/^spring-cup-[0-9a-f]{6}$/);
    expect(new Set(slugs).size).toBe(3);
  });
});

it('a tournament whose organizer cannot be stored is not stored either', async () => {
  expect((await ask(NOBODY, 'POST', '', SPRING)).status).toBe(500);
  expect(await db.select().from(schema.tournaments)).toEqual([]);
});
