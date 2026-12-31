import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import {
  divisionLinkSchema,
  gameControlSchema,
  gameLinkSchema,
  eventBatchAnswerSchema,
  statsConfig,
  type DivisionRules,
  type TakeControlAnswer,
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
import { createLiveEvents, type ListenerConnection } from '../liveEvents';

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
  createLiveEvents(db, async () => {
    const unlisten: (() => Promise<void>)[] = [];
    return {
      async listen(channel, onPayload) {
        unlisten.push(await client.listen(channel, onPayload));
      },
      async close() {
        await Promise.all(unlisten.map((stop) => stop()));
      },
    } satisfies ListenerConnection;
  }),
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

const control = (gameId: string, using = token) =>
  server.request(`/api/public/links/${using}/games/${gameId}/control`);
const take = async (gameId: string, using = token) => {
  const response = await send('POST', `${using}/games/${gameId}/control`, {});
  expect(response.status).toBe(200);
  return (await response.json()) as TakeControlAnswer;
};
const share = async (gameId: string, using = token) => {
  const response = await send('POST', `${using}/games/${gameId}/link`, {});
  return response.ok ? gameLinkSchema.parse(await response.json()).link!.token! : response.status;
};
const silence = (seconds: number) =>
  db.update(schema.games).set({ seenAt: new Date(Date.now() - seconds * 1000) });
const online = async (gameId: string) =>
  gameControlSchema.parse(await (await control(gameId)).json()).online;
/** `game` after more taps, by the phone holding `held`. */
const tap = (game: GameReplay, held: number, ...taps: RecordableAction[]) =>
  taps.reduce(
    (now, action) =>
      recordAction(now, action, {
        atMs: 1_800_000_100_000 + now.events.length * 1000,
        control: held,
      }),
    game,
  );

async function started() {
  const game = played({}, { type: 'BEGIN_PLAY' });
  await register(game);
  await sendEvents(game);
  return game;
}

describe('taking a game over', () => {
  it('raises its control number and gives all of its events', async () => {
    const game = await started();
    expect(await take(game.state.id)).toEqual({
      ok: true,
      control: 2,
      divisionId: mixed,
      events: game.events,
    });
    expect(await take(game.state.id)).toMatchObject({ control: 3 });
  });

  it('refuses what the previous phone sends from then on, and keeps what it had', async () => {
    const game = await started();
    await take(game.state.id);
    const old = tap(game, 1, { type: 'PULL_THROWN' });
    expect(await answer(await sendEvents(old, 2))).toEqual({
      ok: false,
      reason: 'wrongControl',
      control: 2,
    });
    // What it had sent before is not an error, whatever has happened since.
    expect(await answer(await sendEvents(game))).toEqual({ ok: true, last: 2 });
    const next = tap(game, 2, { type: 'PULL_THROWN' });
    expect(await answer(await sendEvents(next, 2))).toEqual({ ok: true, last: 3 });
  });

  it('can be done back and forth', async () => {
    const game = await started();
    await take(game.state.id);
    await take(game.state.id);
    const next = tap(game, 3, { type: 'PULL_THROWN' });
    expect(await answer(await sendEvents(next, 2))).toEqual({ ok: true, last: 3 });
  });

  it('leaves a finished game with whoever had it, who can still correct it', async () => {
    const game = tap(
      played({ targetScore: 1 }, { type: 'BEGIN_PLAY' }),
      1,
      { type: 'PULL_THROWN' },
      { type: 'GOAL', team: 'A' },
    );
    await db
      .update(schema.divisions)
      .set({ rules: { ...RULES, targetScore: 1 } })
      .where(eq(schema.divisions.id, mixed));
    expect(await (await register(game)).json()).toEqual({ ok: true });
    await sendEvents(game);
    expect(game.state.status).toBe('finished');
    expect(await take(game.state.id)).toEqual({ ok: false, reason: 'finished' });
    expect(await stored()).toMatchObject([{ control: 1 }]);

    // There is no time limit: undoing the last goal puts the game back in progress.
    const corrected = tap(game, 1, { type: 'UNDO_GOAL', team: 'A' });
    expect(corrected.state.status).not.toBe('finished');
    expect(await answer(await sendEvents(corrected, game.events.length))).toEqual({
      ok: true,
      last: corrected.events.length,
    });
    expect(await take(game.state.id)).toMatchObject({ ok: true, control: 2 });
  });

  it('is not for a game the link does not reach, or through a revoked one', async () => {
    const game = await started();
    const other = await newLink(await addDivision('Open'));
    const post = (using: string) => send('POST', `${using}/games/${game.state.id}/control`, {});
    expect((await post(other)).status).toBe(404);
    expect((await control(game.state.id, other)).status).toBe(404);
    expect(await share(game.state.id, other)).toBe(404);
    await manage('DELETE', `/links/${mixed}`);
    expect((await post(token)).status).toBe(410);
    expect(await stored()).toMatchObject([{ control: 1 }]);
  });
});

describe('knowing whether the scoring phone is there', () => {
  const alive = (gameId: string, held: number) =>
    send('POST', `${token}/games/${gameId}/alive`, { control: held });

  it('goes by when it was last heard from', async () => {
    const game = await started();
    expect(await online(game.state.id)).toBe(true);
    await silence(60);
    expect(await online(game.state.id)).toBe(false);
    expect((await alive(game.state.id, 1)).status).toBe(204);
    expect(await online(game.state.id)).toBe(true);
  });

  it('does not count a phone that has lost control', async () => {
    const game = await started();
    await take(game.state.id);
    await silence(60);
    await alive(game.state.id, 1);
    expect(await online(game.state.id)).toBe(false);
  });
});

describe('a game’s own link', () => {
  it('is made once, and lets whoever opens it take over that game alone', async () => {
    const game = await started();
    const own = (await share(game.state.id)) as string;
    expect(await share(game.state.id)).toBe(own);
    expect(await share(game.state.id, own)).toBe(own);
    const other = await started();
    expect(await share(other.state.id, own)).toBe(404);
    expect(await take(game.state.id, own)).toMatchObject({ ok: true, control: 2 });
  });
});

describe('following a game from a link', () => {
  /** What the stream sends until it has said `until`. */
  async function read(reader: ReadableStreamDefaultReader<Uint8Array>, until: string) {
    let text = '';
    while (!text.includes(until)) text += new TextDecoder().decode((await reader.read()).value);
    return text;
  }

  it('sends its events, and each handover', async () => {
    const game = await started();
    const response = await server.request(
      `/api/public/links/${token}/games/${game.state.id}/events`,
    );
    const reader = response.body!.getReader();
    expect(await read(reader, 'BEGIN_PLAY')).not.toContain('event: control');
    await take(game.state.id);
    expect(await read(reader, 'event: control')).toContain('data: 2');
    await reader.cancel();
  });

  it('is not there through a revoked link', async () => {
    const game = await started();
    await manage('DELETE', `/links/${mixed}`);
    const response = await server.request(
      `/api/public/links/${token}/games/${game.state.id}/events`,
    );
    expect(response.status).toBe(404);
  });
});
