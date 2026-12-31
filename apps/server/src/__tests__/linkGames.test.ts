import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import {
  divisionLinkSchema,
  eventBatchAnswerSchema,
  scorekeeperEntrySchema,
  statsConfig,
  type DivisionRules,
  type DivisionStats,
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

describe('what a link sets a game up with', () => {
  it('is the rules and the teams of its division', async () => {
    await addTeam(await addDivision('Open'), 'OTTERS');
    const response = await server.request(`/api/public/links/${token}`);
    const { setup } = scorekeeperEntrySchema.parse(await response.json());
    expect(setup).toEqual({
      divisionId: mixed,
      rules: RULES,
      teams: [
        { id: foxes, name: 'FOXES', color: '#112233', players: [] },
        { id: ravens, name: 'RAVENS', color: '#112233', players: [] },
      ],
      stats: SCORE_ONLY,
    });
  });
});

const record = (stats: Partial<DivisionStats>) =>
  db
    .update(schema.divisions)
    .set({ stats: { ...SCORE_ONLY, ...stats } })
    .where(eq(schema.divisions.id, mixed));

describe('the statistics of a division', () => {
  const addPlayer = () =>
    db.insert(schema.players).values({
      tournamentId: cup,
      teamId: ravens,
      position: 0,
      number: '7',
      name: 'Alex',
      gender: 'female',
    });
  const rosters = async () => {
    const response = await server.request(`/api/public/links/${token}`);
    const { setup } = scorekeeperEntrySchema.parse(await response.json());
    return setup!.teams.map((team) => team.players.map((player) => player.name));
  };
  const asked = (stats: Partial<DivisionStats>) => statsConfig({ ...SCORE_ONLY, ...stats });
  const verdict = async (patch: Partial<GameConfig>) =>
    (await register(played(patch))).json() as Promise<unknown>;

  it('come with the rosters only when they name players', async () => {
    await addPlayer();
    await record({ turnovers: true, passes: true });
    expect(await rosters()).toEqual([[], []]);
    await record({ goals: true });
    expect(await rosters()).toEqual([[], ['Alex']]);
    await record({ turnovers: true, turnoverPlayers: true });
    expect(await rosters()).toEqual([[], ['Alex']]);
  });

  it('are the only ones a game can record', async () => {
    const chosen = { goals: true, turnovers: true };
    await record(chosen);
    expect(await verdict(asked(chosen))).toEqual({ ok: true });
    const lines = { ...defaultConfig.lines, enabled: true };
    for (const patch of [
      {},
      asked({ goals: true }),
      asked({ ...chosen, passes: true }),
      asked({ ...chosen, turnoverPlayers: true }),
      { ...asked(chosen), trackedTeam: 'A' as const },
      { ...asked(chosen), lines },
    ])
      expect(await verdict(patch)).toEqual({ ok: false, reason: 'changed' });
  });
});

describe('registering a game', () => {
  it('stores it with its two teams, its first event and the scorekeeper', async () => {
    const game = played();
    expect(await (await register(game)).json()).toEqual({ ok: true });
    expect(await stored()).toMatchObject([
      { id: game.state.id, divisionId: mixed, teamAId: ravens, teamBId: foxes, control: 1 },
    ]);
    expect(await readEvents(db, { tournamentId: cup, gameId: game.state.id })).toEqual(game.events);
  });

  it('shows it to everyone, and the scorekeeper’s name to organizers only', async () => {
    await register(played());
    const game = await listed();
    expect(forOrganizers(game).scorekeeper).toBe('Robin');
    expect(JSON.stringify(forPublic(game))).not.toContain('Robin');
  });

  it('can be asked again, when the answer was lost', async () => {
    const game = played();
    await register(game);
    expect(await (await register(game)).json()).toEqual({ ok: true });
    expect(await stored()).toHaveLength(1);
  });

  it('allows the same two teams twice at once', async () => {
    await register(played());
    expect(await (await register(played())).json()).toEqual({ ok: true });
    expect(await stored()).toHaveLength(2);
  });

  it('allows dropping the water break', async () => {
    const game = played({ waterBreaks: { ...RULES.waterBreaks, enabled: false } });
    expect(await (await register(game)).json()).toEqual({ ok: true });
  });

  it('refuses a game that is not as the division has it', async () => {
    const elsewhere = await addTeam(await addDivision('Open'), 'OTTERS');
    const attempts = [
      register(played({ targetScore: 7 })),
      register(played({ division: 'open' })),
      register(played({ teams: { A: { name: 'NEW', color: '#000000' }, B: config().teams.B } })),
      register(played(), { teams: { A: elsewhere, B: foxes } }),
    ];
    for (const attempt of attempts)
      expect(await (await attempt).json()).toEqual({ ok: false, reason: 'changed' });
    expect(await stored()).toEqual([]);
  });

  it('refuses a water break the division does not have', async () => {
    await db
      .update(schema.divisions)
      .set({ rules: { ...RULES, waterBreaks: { ...RULES.waterBreaks, enabled: false } } })
      .where(eq(schema.divisions.id, mixed));
    expect(await (await register(played())).json()).toEqual({ ok: false, reason: 'changed' });
  });

  it('refuses a request no phone makes', async () => {
    const game = played({}, { type: 'BEGIN_PLAY' });
    expect((await register(game, { teams: { A: ravens, B: ravens } })).status).toBe(400);
    expect((await register(game, { scorekeeper: '  ' })).status).toBe(400);
    const notAStart = { ...game, events: [game.events[1]!] };
    expect((await register(notAStart)).status).toBe(400);
    expect(await stored()).toEqual([]);
  });

  it('leaves alone a game of another division with the same id', async () => {
    const game = played();
    await register(game);
    const open = await addDivision('Open');
    const teams = { A: await addTeam(open, 'RAVENS'), B: await addTeam(open, 'FOXES') };
    const theirs = await newLink(open);
    expect((await register(game, { using: theirs, teams })).status).toBe(400);
    expect(await answer(await sendEvents(game, 0, theirs))).toEqual({
      ok: false,
      reason: 'noSuchGame',
    });
  });
});

describe('adding events', () => {
  it('stores them, and takes them again without repeating them', async () => {
    const game = played({}, { type: 'BEGIN_PLAY' }, { type: 'PULL_THROWN' });
    await register(game);
    expect(await answer(await sendEvents(game))).toEqual({ ok: true, last: 3 });
    expect(await answer(await sendEvents(game, 1))).toEqual({ ok: true, last: 3 });
  });

  it('says why it refuses them', async () => {
    const game = played({}, { type: 'BEGIN_PLAY' }, { type: 'PULL_THROWN' });
    await register(game);
    expect(await answer(await sendEvents(game, 2))).toEqual({
      ok: false,
      reason: 'gap',
      missingFrom: 2,
    });
  });

  it('knows nothing of a game that was never registered', async () => {
    for (const gameId of [crypto.randomUUID(), 'nope']) {
      const game = { ...played(), state: { ...played().state, id: gameId } };
      expect(await answer(await sendEvents(game))).toEqual({ ok: false, reason: 'noSuchGame' });
    }
  });
});

describe('a link that does not work', () => {
  it('stops when it is revoked', async () => {
    const game = played({}, { type: 'BEGIN_PLAY' });
    await register(game);
    await manage('DELETE', `/links/${mixed}`);
    expect((await register(played())).status).toBe(410);
    expect((await sendEvents(game)).status).toBe(410);
    expect(await readEvents(db, { tournamentId: cup, gameId: game.state.id })).toHaveLength(1);
  });

  it('goes on with the one that replaces it', async () => {
    const game = played({}, { type: 'BEGIN_PLAY' });
    await register(game);
    const next = await newLink(mixed);
    expect(await answer(await sendEvents(game, 0, next))).toEqual({ ok: true, last: 2 });
  });

  it('is turned away if nobody made it', async () => {
    const game = played();
    expect((await register(game, { using: 'a'.repeat(43) })).status).toBe(404);
    expect((await sendEvents(game, 0, 'a'.repeat(43))).status).toBe(404);
  });

  it('is limited by address', async () => {
    const game = played();
    const { REGISTRATIONS_PER_MINUTE } = await import('../scorekeeperLinks');
    for (let i = 0; i < REGISTRATIONS_PER_MINUTE; i++) await register(game);
    expect((await register(game)).status).toBe(429);
    // Its events are counted apart.
    expect((await sendEvents(game)).status).toBe(200);
  });
});
