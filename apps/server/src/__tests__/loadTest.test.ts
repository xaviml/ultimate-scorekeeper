import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { MAX_EVENTS_PER_REQUEST, type DivisionLink } from '@scorekeeper/contracts';
import { replayGame } from '@scorekeeper/core';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createApp } from '../app';
import * as schema from '../db/schema';
import type { LiveEvents } from '../liveEvents';
import { MAX_SCOREKEEPERS, playedGame, RULES, schedule, STATS, team } from '../loadTest/games';
import { EVENT_REQUESTS_PER_MINUTE, REGISTRATIONS_PER_MINUTE } from '../scorekeeperLinks';

/*
 * The load test is only run by hand, against a server. This is what tells that a change
 * of the rules, the events or the limits has left its games behind.
 */

const ADA = 'aaaaaaaa-0000-4000-8000-000000000001';
const GAME = 'bbbbbbbb-0000-4000-8000-000000000001';
const client = new PGlite();
const db = drizzle(client, { schema });
const app = createApp(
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
const send = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
  const response = await app.request(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true);
  return (response.status === 204 ? null : await response.json()) as T;
};

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)),
  });
  await db.insert(schema.users).values({ id: ADA, name: 'Ada', email: 'ada@example.com' });
});
afterAll(() => client.close());

it('plays games the server takes whole', async () => {
  const day = '2027-04-10';
  const cup = await send<{ id: string }>('POST', '/tournaments', {
    name: 'Load test',
    startsOn: day,
    endsOn: day,
    venue: null,
  });
  const path = `/tournaments/${cup.id}`;
  const division = await send<{ id: string }>('POST', `${path}/divisions`, {
    name: 'Load 1',
    rules: RULES,
    stats: STATS,
  });
  const add = async (side: 'A' | 'B') => {
    const { name, color, players } = team(0, side);
    const roster = players.map(({ number, name }) => ({ number, name }));
    const teams = `${path}/divisions/${division.id}/teams`;
    return (await send<{ id: string }>('POST', teams, { name, color, players: roster })).id;
  };
  const teams = { A: await add('A'), B: await add('B') };
  await send('POST', `${path}/links/${division.id}`);
  const [link] = await send<DivisionLink[]>('GET', `${path}/links`);
  const game = `/public/links/${link!.link!.token}/games/${GAME}`;

  const { events } = playedGame(0, 0, 'a seed');
  const start = events[0];
  expect(await send('PUT', game, { scorekeeper: 'Load 1', teams, start })).toEqual({ ok: true });
  for (let from = 1; from < events.length; from += MAX_EVENTS_PER_REQUEST) {
    const batch = events.slice(from, from + MAX_EVENTS_PER_REQUEST);
    expect(await send('POST', `${game}/events`, { events: batch })).toEqual({
      ok: true,
      last: batch.at(-1)!.order,
    });
  }
  expect(replayGame(GAME, events).state.status).toBe('finished');
});

it('stays within what one address may ask, with as many scorekeepers as it allows', () => {
  const perMinute = (seconds: number[]) => {
    const counts = new Map<number, number>();
    for (const at of seconds)
      counts.set(Math.floor(at / 60), (counts.get(Math.floor(at / 60)) ?? 0) + 1);
    return Math.max(...counts.values());
  };
  const games = schedule(MAX_SCOREKEEPERS, 60 * 60);
  const taps = games.flatMap((game) =>
    game.events.slice(1).map((event) => game.startsAt + event.atMs / 1000),
  );
  expect(perMinute(taps)).toBeLessThan(EVENT_REQUESTS_PER_MINUTE);
  // The games already over are registered in the minute before.
  expect(perMinute(games.map((game) => game.startsAt))).toBeLessThan(REGISTRATIONS_PER_MINUTE);
});
