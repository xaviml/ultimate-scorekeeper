import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { gameListingSchema, publicTournamentSchema } from '@scorekeeper/contracts';
import { clockSeconds, replayGame, type GameEvent, type GameSummary } from '@scorekeeper/core';
import { count } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import * as schema from '../db/schema';
import { seedDemo } from '../demo/seedDemo';
import { gameList } from '../gameList';
import { createLiveEvents } from '../liveEvents';

const client = new PGlite();
const db = drizzle(client, { schema });
const live = createLiveEvents(db, async () => ({
  listen: async (channel, onPayload) => void (await client.listen(channel, onPayload)),
  close: async () => {},
}));
const nobody = () => {
  throw new Error('The public page asks nobody who they are.');
};
const app = createApp(
  db,
  {
    methods: { google: false, email: false },
    handler: nobody,
    codeOf: async () => null,
    organizerOf: nobody,
  },
  async () => false,
  live,
  'a secret for tests',
);
const get = (path: string) => app.request(`/api/public/tournaments/demo-cup${path}`);

const TABLES = [
  schema.tournaments,
  schema.divisions,
  schema.teams,
  schema.players,
  schema.games,
  schema.gameEvents,
];
const rows = () =>
  Promise.all(TABLES.map(async (table) => (await db.select({ n: count() }).from(table))[0]!.n));

/** The first message of the public list, which has every game. */
async function listed() {
  const reader = (await get('/games/live')).body!.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let found: RegExpMatchArray | null = null;
  while (!(found = text.match(/^event: games\ndata: (.*)\n\n/m)))
    text += decoder.decode((await reader.read()).value, { stream: true });
  await reader.cancel();
  return (JSON.parse(found[1]!) as unknown[]).map((game) => gameListingSchema.strict().parse(game));
}

/** Where a game is, as the public page tells it (the app's `gameProgress`). */
function progressOf({ status, clock }: GameSummary, atMs: number) {
  if (status !== 'inProgress') return status;
  return clockSeconds(clock, atMs) > 0 ? 'playing' : 'waiting';
}

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)),
  });
});
beforeEach(async () => {
  await db.delete(schema.tournaments);
  await db.delete(schema.users);
});
afterAll(async () => {
  live.close();
  await client.close();
});

describe('the demo data of the previews', () => {
  // Also around midnight, when "three hours ago" was another day, here or in Madrid.
  it.each(['2027-04-10T12:00:00Z', '2027-04-10T00:05:00Z', '2027-04-10T23:30:00Z'])(
    'is what the public routes answer with, seeded at %s',
    async (instant) => {
      const now = Date.parse(instant);
      expect(await seedDemo(db, now)).toBe('demo-cup');

      expect(publicTournamentSchema.strict().parse(await (await get('')).json())).toMatchObject({
        name: 'Demo Cup',
        startsOn: '2027-04-08',
        endsOn: '2027-04-11',
      });

      const games = await listed();
      expect(games.every((game) => game.readable && game.summary !== null)).toBe(true);
      expect(new Set(games.map((game) => game.division.name))).toEqual(
        new Set(['Open', 'Mixed', 'Women']),
      );
      // The day where it is played, as the public page groups them, wherever the test runs.
      const days = games.flatMap(({ summary }) =>
        summary!.startedAtMs === null
          ? []
          : [
              new Date(summary!.startedAtMs).toLocaleDateString('en-CA', {
                timeZone: summary!.timeZone,
              }),
            ],
      );
      expect(days.every((day) => day >= '2027-04-08' && day <= '2027-04-11')).toBe(true);
      expect(new Set(days).size).toBeGreaterThanOrEqual(3);
      const progress = games.map((game) => progressOf(game.summary!, now));
      expect(new Set(progress)).toEqual(new Set(['finished', 'left', 'playing', 'waiting']));
      expect(progress.filter((p) => p === 'playing')).toHaveLength(3);
      expect(games.filter((game) => game.summary!.startedAtMs === null)).toHaveLength(1);
      expect(games.filter((game) => game.streamUrl !== null)).toHaveLength(3);

      // Each one is linked to its teams, by the names in its events.
      const names = new Map(
        (await db.select().from(schema.teams)).map((team) => [team.id, team.name] as const),
      );
      for (const { id, teamAId, teamBId } of await db.select().from(schema.games)) {
        const events = await db.query.gameEvents.findMany({
          where: (event, { eq }) => eq(event.gameId, id),
          orderBy: (event, { asc }) => asc(event.order),
        });
        const start = events.map(({ action }) => action).find((a) => a.type === 'START_GAME');
        const { A, B } = start!.config.teams;
        expect([names.get(teamAId!), names.get(teamBId!)]).toEqual([A.name, B.name]);
      }

      // Every finished game can be opened and adds up to what the list says.
      for (const game of games.filter((g) => g.lastEvent !== null)) {
        const response = await get(`/games/${game.id}/events/${game.lastEvent}`);
        const events = (await response.json()) as GameEvent[];
        expect(replayGame(game.id, events).state.scores).toEqual(game.summary!.scores);
        expect(events.every((event) => event.atMs <= now)).toBe(true);
      }
    },
  );

  it('is replaced, not repeated, when written again', async () => {
    const now = Date.parse('2027-04-10T12:00:00Z');
    await seedDemo(db, now);
    const first = await rows();
    const ids = async () => (await listed()).map((game) => game.id);
    const before = await ids();
    await seedDemo(db, now);
    expect(await rows()).toEqual(first);
    expect(await ids()).toEqual(before);
    // A day later, with its days moved along.
    await seedDemo(db, now + 24 * 60 * 60 * 1000);
    expect((await rows()).slice(0, 5)).toEqual(first.slice(0, 5));
  });

  it('is not written where someone has an account', async () => {
    await db.insert(schema.users).values({ name: '', email: 'someone@example.com' });
    await expect(seedDemo(db)).rejects.toThrow('nothing was written');
    expect(await rows()).toEqual(TABLES.map(() => 0));
  });

  it('is not written where there is another tournament, which is left alone', async () => {
    await db
      .insert(schema.tournaments)
      .values({ slug: 'real', name: 'Real', startsOn: '2027-04-10', endsOn: '2027-04-10' });
    await expect(seedDemo(db)).rejects.toThrow('nothing was written');
    expect(await rows()).toEqual([1, 0, 0, 0, 0, 0]);
  });

  it('can be read by the organizers’ list too', async () => {
    await seedDemo(db);
    const [{ id }] = await db.select({ id: schema.tournaments.id }).from(schema.tournaments);
    expect((await gameList(db, id).read()).every((game) => game.listing.readable)).toBe(true);
  });
});
