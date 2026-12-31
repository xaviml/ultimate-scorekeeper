import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import {
  divisionLinkSchema,
  eventBatchAnswerSchema,
  gameLinkSchema,
  organizerGameSchema,
  scorekeeperEntrySchema,
  statsConfig,
  type DivisionRules,
  type PreparedGame,
} from '@scorekeeper/contracts';
import {
  defaultConfig,
  emptyReplay,
  recordAction,
  type GameConfig,
  type GameReplay,
  type RecordableAction,
} from '@scorekeeper/core';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import * as schema from '../db/schema';
import { readEvents } from '../gameEvents';
import { gameList, forOrganizers, forPublic } from '../gameList';
import type { LiveEvents } from '../liveEvents';

const client = new PGlite();
const db = drizzle(client, { schema });
const ADA = 'aaaaaaaa-0000-4000-8000-000000000001';

const server = createApp(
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

const RULES: DivisionRules = {
  ...structuredClone({
    winConditionsEnabled: true,
    targetScore: 15,
    timeLimitMinutes: 100,
    endCap: { kind: 'cap', plus: 1 },
    halfTimeEnabled: true,
    halfScore: 8,
    halfTimeLimitMinutes: 55,
    halfTimeBreakSeconds: 420,
    halfCap: { kind: 'cap', plus: 1 },
    timeouts: defaultConfig.timeouts,
    waterBreaks: { enabled: true, atScores: [4, 12], durationSeconds: 180 },
  } as const),
  waterBreaks: { enabled: true, atScores: [4, 12], durationSeconds: 180 },
  division: 'mixed',
  mixedRule: 'A',
  lineSize: 7,
};

const SCORE_ONLY = { goals: false, turnovers: false, turnoverPlayers: false, passes: false };

let cup: string;
let mixed: string;
let token: string;
let ravens: string;
let foxes: string;

const addDivision = async (name: string) => {
  const [division] = await db
    .insert(schema.divisions)
    .values({ tournamentId: cup, name, rules: RULES })
    .returning();
  return division!.id;
};
const addTeam = async (divisionId: string, name: string) => {
  const [team] = await db
    .insert(schema.teams)
    .values({ tournamentId: cup, divisionId, name, color: '#112233' })
    .returning();
  return team!.id;
};

const manage = (method: string, path: string) =>
  server.request(`/api/tournaments/${cup}${path}`, { method });
const newLink = async (divisionId: string) => {
  await manage('POST', `/links/${divisionId}`);
  const all = divisionLinkSchema.array().parse(await (await manage('GET', '/links')).json());
  return all.find(({ division }) => division.id === divisionId)!.link!.token!;
};

const config = (patch: Partial<GameConfig> = {}): GameConfig => ({
  ...defaultConfig,
  ...RULES,
  ...statsConfig(SCORE_ONLY),
  teams: { A: { name: 'RAVENS', color: '#000000' }, B: { name: 'FOXES', color: '#ffffff' } },
  ...patch,
});
/** A game as a phone has it just after setting it up, with what was tapped since. */
const played = (patch: Partial<GameConfig> = {}, ...taps: RecordableAction[]) =>
  [{ type: 'START_GAME', config: config(patch) } as const, ...taps].reduce(
    (game: GameReplay, action, i) =>
      recordAction(game, action, { atMs: 1_800_000_000_000 + i * 1000, control: 1, id: `e${i}` }),
    emptyReplay(crypto.randomUUID()),
  );

const send = (method: string, path: string, body: unknown, address = '203.0.113.1') =>
  server.request(`/api/public/links/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': address },
    body: JSON.stringify(body),
  });
const register = (
  game: GameReplay,
  { using = token, teams = { A: ravens, B: foxes }, scorekeeper = 'Robin' } = {},
) => send('PUT', `${using}/games/${game.state.id}`, { scorekeeper, teams, start: game.events[0] });
const sendEvents = async (game: GameReplay, from = 0, using = token) =>
  send('POST', `${using}/games/${game.state.id}/events`, { events: game.events.slice(from) });
const answer = async (response: Response) => {
  expect(response.status).toBe(200);
  return eventBatchAnswerSchema.parse(await response.json());
};

const stored = () => db.select().from(schema.games);
const listed = async () => (await gameList(db, cup).read())[0]!;

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)),
  });
  await db.insert(schema.users).values({ id: ADA, name: 'Ada', email: 'ada@example.com' });
});

beforeEach(async () => {
  await db.delete(schema.tournaments);
  await db.delete(schema.requestCounts);
  const [tournament] = await db
    .insert(schema.tournaments)
    .values({ slug: 'cup', name: 'Cup', startsOn: '2027-04-10', endsOn: '2027-04-11' })
    .returning();
  cup = tournament!.id;
  await db.insert(schema.tournamentOrganizers).values({ tournamentId: cup, userId: ADA });
  mixed = await addDivision('Mixed');
  ravens = await addTeam(mixed, 'RAVENS');
  foxes = await addTeam(mixed, 'FOXES');
  token = await newLink(mixed);
});

afterAll(() => client.close());

const STATS = { ...SCORE_ONLY, goals: true };
const CHOSEN_RULES: DivisionRules = { ...RULES, targetScore: 17, halfScore: 9 };

const call = (method: string, path: string, body?: unknown) =>
  server.request(`/api/tournaments/${cup}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const prepare = (patch: Partial<PreparedGame> = {}) =>
  call('POST', '/games', {
    divisionId: mixed,
    teams: { A: ravens, B: foxes },
    field: '1',
    rules: CHOSEN_RULES,
    stats: STATS,
    ...patch,
  });
const linkOf = async (gameId: string) =>
  gameLinkSchema.parse(await (await call('GET', `/games/${gameId}/link`)).json()).link;
const prepared = async () => {
  const { id } = (await (await prepare()).json()) as { id: string };
  return { id, using: (await linkOf(id))!.token! };
};
const entry = async (using: string) =>
  scorekeeperEntrySchema.parse(await (await server.request(`/api/public/links/${using}`)).json());

/** The prepared game as a phone that opens its link sets it up. */
const startOf = (gameId: string, patch: Partial<GameConfig> = {}): GameReplay =>
  recordAction(
    emptyReplay(gameId),
    {
      type: 'START_GAME',
      config: config({ ...CHOSEN_RULES, ...statsConfig(STATS), fieldNumber: '1', ...patch }),
    },
    { atMs: 1_800_000_000_000, control: 1, id: crypto.randomUUID() },
  );
const body = async (response: Response) => (await response.json()) as unknown;

it('the links of a tournament that is deleted open nothing', async () => {
  const { id, using } = await prepared();
  expect((await manage('DELETE', '')).status).toBe(204);

  for (const link of [token, using]) {
    expect((await server.request(`/api/public/links/${link}`)).status).toBe(404);
    expect((await register(startOf(id), { using: link })).status).toBe(404);
    expect((await sendEvents(startOf(id), 0, link)).status).toBe(404);
  }
});

describe('preparing a game', () => {
  it('lists it for its organizers, with what was chosen, and not for the public', async () => {
    const { id } = await prepared();
    const game = await listed();
    expect(organizerGameSchema.parse(forOrganizers(game))).toMatchObject({
      id,
      summary: null,
      prepared: { field: '1', teams: { A: 'RAVENS', B: 'FOXES' } },
    });
    expect(forPublic(game)).toBeNull();
    expect((await server.request(`/api/public/tournaments/cup/games/${id}/events`)).status).toBe(
      404,
    );
  });

  it('gives the game a link that says what it is, and nothing about other teams', async () => {
    await addTeam(mixed, 'OTTERS');
    const { id, using } = await prepared();
    expect(await entry(using)).toMatchObject({
      revoked: false,
      game: { id, field: '1', started: false },
      setup: { rules: CHOSEN_RULES, stats: STATS, teams: [{ id: ravens }, { id: foxes }] },
    });
  });

  it('leaves the division’s link as it was', async () => {
    await prepared();
    expect((await entry(token)).game).toBeNull();
    expect(await newLink(mixed)).not.toBe(token);
  });

  it('refuses teams that are not two of the division', async () => {
    const other = await addTeam(await addDivision('Open'), 'OTTERS');
    expect((await prepare({ teams: { A: ravens, B: other } })).status).toBe(409);
    expect((await prepare({ teams: { A: ravens, B: ravens } })).status).toBe(409);
    expect((await prepare({ divisionId: crypto.randomUUID() })).status).toBe(404);
    expect((await prepare({ rules: { ...RULES, halfScore: 20 } })).status).toBe(400);
    expect(await stored()).toEqual([]);
  });

  it('revokes and renews its link apart from the division’s', async () => {
    const { id, using } = await prepared();
    expect((await call('DELETE', `/games/${id}/link`)).status).toBe(204);
    expect(await linkOf(id)).toBeNull();
    expect(await entry(using)).toMatchObject({ revoked: true, game: null, setup: null });
    expect((await register(startOf(id), { using })).status).toBe(410);
    expect((await call('POST', `/games/${id}/link`)).status).toBe(204);
    expect((await linkOf(id))!.token).not.toBe(using);
    expect((await entry(token)).revoked).toBe(false);
  });

  it('gives a game started from a division’s a link of its own too', async () => {
    const game = played();
    await register(game);
    expect((await call('POST', `/games/${game.state.id}/link`)).status).toBe(204);
    const { link } = gameLinkSchema.parse(
      await (await call('GET', `/games/${game.state.id}/link`)).json(),
    );
    expect(await entry(link!.token!)).toMatchObject({
      game: { id: game.state.id, started: true },
      setup: null,
    });
  });
});

describe('starting a prepared game', () => {
  it('takes the start time, the coin toss and the colours as they come', async () => {
    const { id, using } = await prepared();
    const teams = { A: { name: 'RAVENS', color: '#ff0000' }, B: { name: 'FOXES', color: '#00f' } };
    const game = startOf(id, { teams, startingOffense: 'B', startingRatio: 'male' });
    expect(await body(await register(game, { using }))).toEqual({ ok: true });
    expect(await body(await register(game, { using }))).toEqual({ ok: true });
    expect(await stored()).toHaveLength(1);
    expect(forOrganizers(await listed()).scorekeeper).toBe('Robin');
    expect(forPublic(await listed())).not.toBeNull();
    expect((await entry(using)).game).toMatchObject({ started: true });
    expect(await answer(await sendEvents(game, 0, using))).toEqual({ ok: true, last: 1 });
  });

  it('refuses anything that is not as it was prepared', async () => {
    const { id, using } = await prepared();
    const otters = await addTeam(mixed, 'OTTERS');
    const games = [
      startOf(id, { targetScore: 15, halfScore: 8 }),
      startOf(id, { fieldNumber: '2' }),
      startOf(id, { ...statsConfig(SCORE_ONLY) }),
      startOf(id, { waterBreaks: { ...CHOSEN_RULES.waterBreaks, enabled: false } }),
    ];
    const attempts = games.map((game) => () => register(game, { using }));
    attempts.push(
      () => register(startOf(id), { using, teams: { A: foxes, B: ravens } }),
      () => register(startOf(id), { using, teams: { A: ravens, B: otters } }),
    );
    for (const attempt of attempts)
      expect(await body(await attempt())).toEqual({ ok: false, reason: 'changed' });
    expect(await readEvents(db, { tournamentId: cup, gameId: id })).toEqual([]);
  });

  it('starts only once', async () => {
    const { id, using } = await prepared();
    await register(startOf(id), { using });
    expect(await body(await register(startOf(id), { using, scorekeeper: 'Sam' }))).toEqual({
      ok: false,
      reason: 'started',
    });
    expect(forOrganizers(await listed()).scorekeeper).toBe('Robin');
  });

  it('is started by its own link alone', async () => {
    const { id, using } = await prepared();
    // Even set up as the division has it.
    const likeAnyOther = startOf(id, { ...RULES, ...statsConfig(SCORE_ONLY), fieldNumber: '' });
    expect((await register(likeAnyOther)).status).toBe(400);
    expect((await register(played(), { using })).status).toBe(400);
    // Nor by sending its first event as any other.
    for (const link of [using, token])
      expect(await answer(await sendEvents(startOf(id), 0, link))).toEqual({
        ok: false,
        reason: 'noSuchGame',
      });
    expect(await readEvents(db, { tournamentId: cup, gameId: id })).toEqual([]);
  });

  it('cannot go on without one of its teams', async () => {
    const { id, using } = await prepared();
    await db.delete(schema.teams).where(eq(schema.teams.id, foxes));
    expect((await entry(using)).setup!.teams).toHaveLength(1);
    expect(await body(await register(startOf(id), { using }))).toEqual({
      ok: false,
      reason: 'changed',
    });
  });
});
