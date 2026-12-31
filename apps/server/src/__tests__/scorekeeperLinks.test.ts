import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import {
  divisionLinkSchema,
  scorekeeperEntrySchema,
  type DivisionLink,
} from '@scorekeeper/contracts';
import { defaultConfig } from '@scorekeeper/core';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import * as schema from '../db/schema';
import type { LiveEvents } from '../liveEvents';
import { LINK_REQUESTS_PER_MINUTE } from '../scorekeeperLinks';

const client = new PGlite();
const db = drizzle(client, { schema });

const ADA = 'aaaaaaaa-0000-4000-8000-000000000001';
const BOB = 'bbbbbbbb-0000-4000-8000-000000000002';

/** A header says who asks. signIn.test.ts covers how a real session does. */
const serverWith = (secret: string) =>
  createApp(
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
    secret,
  );
const server = serverWith('a secret for tests');

let cup: string;
let mixed: string;
let open: string;

const ask = (who: string | null, method: string, path: string, app = server) =>
  app.request(`/api/tournaments${path}`, {
    method,
    headers: who ? { 'X-Test-Organizer': who } : {},
  });

const links = async (app = server) => {
  const response = await ask(ADA, 'GET', `/${cup}/links`, app);
  expect(response.status).toBe(200);
  return divisionLinkSchema.array().parse(await response.json());
};
const tokenOf = (all: DivisionLink[], id: string) =>
  all.find(({ division }) => division.id === id)!.link!.token!;

const newLink = async (divisionId: string) => {
  expect((await ask(ADA, 'POST', `/${cup}/links/${divisionId}`)).status).toBe(204);
  return tokenOf(await links(), divisionId);
};

const visit = (token: string, address = '203.0.113.1') =>
  server.request(`/api/public/links/${token}`, { headers: { 'X-Forwarded-For': address } });
const entry = async (token: string) => {
  const response = await visit(token);
  expect(response.status).toBe(200);
  return scorekeeperEntrySchema.strict().parse(await response.json());
};

const addTournament = async (organizer: string, slug: string) => {
  const [tournament] = await db
    .insert(schema.tournaments)
    .values({ slug, name: 'Spring Cup', startsOn: '2020-04-10', endsOn: '2020-04-11' })
    .returning();
  const tournamentId = tournament!.id;
  await db.insert(schema.tournamentOrganizers).values({ tournamentId, userId: organizer });
  return tournamentId;
};
const addDivision = async (tournamentId: string, name: string) => {
  const [division] = await db
    .insert(schema.divisions)
    .values({ tournamentId, name, rules: defaultConfig })
    .returning();
  return division!.id;
};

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
  await db.delete(schema.requestCounts);
  cup = await addTournament(ADA, 'spring-cup');
  mixed = await addDivision(cup, 'Mixed');
  open = await addDivision(cup, 'Open');
});

afterAll(() => client.close());

describe('a scorekeeper link', () => {
  it('is one for each division, once it is made', async () => {
    expect((await links()).map(({ link }) => link)).toEqual([null, null]);
    const forMixed = await newLink(mixed);
    const forOpen = await newLink(open);
    expect(forMixed).not.toBe(forOpen);
    expect(await entry(forMixed)).toMatchObject({
      tournament: 'Spring Cup',
      slug: 'spring-cup',
      division: 'Mixed',
      revoked: false,
      setup: { divisionId: mixed, teams: [] },
    });
    expect((await entry(forOpen)).division).toBe('Open');
    // It can be copied again.
    expect(tokenOf(await links(), mixed)).toBe(forMixed);
  });

  it('is never stored', async () => {
    const token = await newLink(mixed);
    const rows = await db.select().from(schema.scorekeeperLinks);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it('stops working when it is revoked', async () => {
    const token = await newLink(mixed);
    expect((await ask(ADA, 'DELETE', `/${cup}/links/${mixed}`)).status).toBe(204);
    expect(await entry(token)).toMatchObject({ revoked: true, setup: null });
    expect((await links())[0]!.link).toBeNull();
  });

  it('is revoked by the one that replaces it', async () => {
    const first = await newLink(mixed);
    const second = await newLink(mixed);
    expect(second).not.toBe(first);
    expect((await entry(first)).revoked).toBe(true);
    expect((await entry(second)).revoked).toBe(false);
  });

  it('cannot be shown again after the secret changes, and goes on working', async () => {
    const token = await newLink(mixed);
    expect((await links(serverWith('another secret')))[0]!.link).toEqual({ token: null });
    expect((await entry(token)).revoked).toBe(false);
  });

  it('opens nothing if nobody made it', async () => {
    await newLink(mixed);
    for (const token of ['nope', 'a'.repeat(43)]) expect((await visit(token)).status).toBe(404);
  });

  it('can only be opened so often from one address', async () => {
    const token = await newLink(mixed);
    for (let i = 0; i < LINK_REQUESTS_PER_MINUTE; i++) await visit('a'.repeat(43));
    expect((await visit(token)).status).toBe(429);
    // What a visitor writes before what the proxy adds changes nothing.
    expect((await visit(token, '198.51.100.7, 203.0.113.1')).status).toBe(429);
    expect((await visit(token, '203.0.113.2')).status).toBe(200);
  });

  it('is only for the organizers of its tournament', async () => {
    const other = await addTournament(BOB, 'other-cup');
    const theirs = await addDivision(other, 'Theirs');
    for (const method of ['POST', 'DELETE']) {
      expect((await ask(null, method, `/${cup}/links/${mixed}`)).status).toBe(401);
      expect((await ask(BOB, method, `/${cup}/links/${mixed}`)).status).toBe(404);
      expect((await ask(ADA, method, `/${cup}/links/${theirs}`)).status).toBe(404);
    }
    expect((await ask(BOB, 'GET', `/${cup}/links`)).status).toBe(404);
    expect(await db.select().from(schema.scorekeeperLinks)).toEqual([]);
  });

  it('goes with its division', async () => {
    const token = await newLink(mixed);
    expect((await ask(ADA, 'DELETE', `/${cup}/divisions/${mixed}`)).status).toBe(204);
    expect((await visit(token)).status).toBe(404);
  });
});
