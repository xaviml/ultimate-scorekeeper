import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import {
  gameListingSchema,
  publicTournamentSchema,
  type GameListing,
} from '@scorekeeper/contracts';
import { defaultConfig, type GameEvent } from '@scorekeeper/core';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import * as schema from '../db/schema';
import { announce, appendEvents, type GameRef } from '../gameEvents';
import { createLiveEvents, type LiveEvents } from '../liveEvents';
import { recordGame } from './recordedGame';
import { SECURITY_HEADERS } from './securityHeaders';

const client = new PGlite();
const db = drizzle(client, { schema });

const ADA = 'aaaaaaaa-0000-4000-8000-000000000001';
/** What must never leave: the scorekeeper, and who organizes or is invited to. */
const PRIVATE = /Grace|Ada Lovelace|example\.com|scorekeeper|aaaaaaaa-0000/i;

let live: LiveEvents;
let app: ReturnType<typeof createApp>;
let cup: string;
let mixed: string;

const get = (path: string) => app.request(`/api/public/tournaments${path}`);

async function addTournament(slug: string) {
  const [tournament] = await db
    .insert(schema.tournaments)
    .values({
      slug,
      name: 'Spring Cup',
      startsOn: '2027-04-10',
      endsOn: '2027-04-11',
      venue: 'Beach',
    })
    .returning();
  const tournamentId = tournament!.id;
  await db.insert(schema.tournamentOrganizers).values({ tournamentId, userId: ADA });
  await db
    .insert(schema.tournamentInvitations)
    .values({ tournamentId, email: 'invited@example.com' });
  const [division] = await db
    .insert(schema.divisions)
    .values({ tournamentId, name: 'Mixed', rules: defaultConfig })
    .returning();
  return { tournamentId, divisionId: division!.id };
}

const append = async (ref: GameRef, from: number, to?: number) => {
  const events = recordGame(ref.gameId).events.slice(from, to);
  expect(await appendEvents(db, ref, events)).toMatchObject({ ok: true });
  return events;
};

/** A game with as many of the recorded game's events as asked for. */
async function addGame(count?: number, tournamentId = cup, divisionId = mixed): Promise<GameRef> {
  const [added] = await db
    .insert(schema.games)
    .values({ tournamentId, divisionId, scorekeeper: 'Grace' })
    .returning();
  const ref = { tournamentId, gameId: added!.id };
  await append(ref, 0, count);
  return ref;
}

/** What a viewer reads of a stream, checking everything in it. */
async function watch(path: string) {
  const response = await get(path);
  expect(response.status).toBe(200);
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let read = 0;
  return {
    /** The next message that is not the clock. */
    async next() {
      for (;;) {
        const messages = [...text.matchAll(/^(?:event|id): (.*)\ndata: (.*)\n\n/gm)]
          .map(([, type, data]) => ({ type: type!, data: data! }))
          .filter(({ type }) => type !== 'clock');
        if (messages.length > read) return messages[read++]!;
        const { value, done } = await reader.read();
        expect(done).toBe(false);
        text += decoder.decode(value, { stream: true });
        expect(text).not.toMatch(PRIVATE);
      }
    },
  };
}

/** A game exactly as the contract says it may be told to anyone. */
const listing = (data: unknown): GameListing => gameListingSchema.strict().parse(data);

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)),
  });
  await db.insert(schema.users).values({ id: ADA, name: 'Ada Lovelace', email: 'ada@example.com' });
});
beforeEach(async () => {
  live = createLiveEvents(db, async () => {
    const unlisten: (() => Promise<void>)[] = [];
    return {
      listen: async (channel, onPayload) => {
        unlisten.push(await client.listen(channel, onPayload));
      },
      close: async () => void (await Promise.all(unlisten.map((stop) => stop()))),
    };
  });
  const askedWho = () => {
    throw new Error('The public page asks nobody who they are.');
  };
  app = createApp(
    db,
    {
      methods: { google: false, email: false },
      handler: askedWho,
      codeOf: async () => null,
      organizerOf: askedWho,
    },
    async () => false,
    live,
    'a secret for tests',
  );
  await db.delete(schema.tournaments);
  ({ tournamentId: cup, divisionId: mixed } = await addTournament('spring-cup'));
});
afterEach(() => {
  live.close();
  vi.restoreAllMocks();
});
afterAll(() => client.close());

describe('a tournament’s public details', () => {
  it('are its name, days and venue, and nothing else', async () => {
    const body: unknown = await (await get('/spring-cup')).json();
    expect(publicTournamentSchema.strict().parse(body)).toEqual({
      slug: 'spring-cup',
      name: 'Spring Cup',
      startsOn: '2027-04-10',
      endsOn: '2027-04-11',
      venue: 'Beach',
    });
  });

  it('are a 404 for an unknown slug, and so is everything under it', async () => {
    const { gameId } = await addGame();
    for (const slug of ['autumn-cup', 'Spring-Cup', '%00', cup])
      for (const path of [
        '',
        '/games/live',
        `/games/${gameId}/events`,
        `/games/${gameId}/events/1`,
      ])
        expect((await get(`/${slug}${path}`)).status, slug + path).toBe(404);
  });

  it('cannot be written to', async () => {
    const { gameId } = await addGame();
    for (const method of ['POST', 'PUT', 'DELETE'])
      for (const path of ['', '/games', `/games/${gameId}`, `/games/${gameId}/events`]) {
        const url = `/api/public/tournaments/spring-cup${path}`;
        expect((await app.request(url, { method })).status).toBe(404);
      }
  });
});

describe('the public list of games', () => {
  it('is sent whole and then as it changes, without the scorekeeper', async () => {
    const going = await addGame(7);
    const viewer = await watch('/spring-cup/games/live');
    const first = await viewer.next();
    expect(first.type).toBe('games');
    expect((JSON.parse(first.data) as unknown[]).map(listing)).toMatchObject([
      { id: going.gameId, summary: { scores: { A: 1, B: 0 } }, lastEvent: null },
    ]);

    await append(going, 7);
    const changed = await viewer.next();
    expect(changed.type).toBe('game');
    expect(listing(JSON.parse(changed.data))).toMatchObject({
      id: going.gameId,
      summary: { status: 'finished' },
    });

    await db.transaction(async (tx) => {
      await tx.delete(schema.games).where(eq(schema.games.id, going.gameId));
      await announce(tx, going);
    });
    expect(await viewer.next()).toEqual({ type: 'gone', data: going.gameId });
  });

  it('is apart from the one of the organizers, who still see who scores', async () => {
    await addGame(7);
    const organizers = live.streamOrganizerGames(cup).getReader();
    const viewer = await watch('/spring-cup/games/live');
    expect((await viewer.next()).data).not.toContain('Grace');
    let text = '';
    while (!text.includes('event: games'))
      text += new TextDecoder().decode((await organizers.read()).value);
    expect(text).toContain('"scorekeeper":"Grace"');
    await organizers.cancel();
  });

  it('is worked out and turned into text once, the same for every viewer', async () => {
    await addGame(7);
    const wholeList = async () => {
      const reader = live.streamPublicGames(cup).getReader();
      for (;;) {
        const { value } = await reader.read();
        if (new TextDecoder().decode(value).startsWith('event: games')) return value;
      }
    };
    const first = await wholeList();
    for (let i = 0; i < 3; i++) expect(await wholeList()).toBe(first);
  });

  it('gives a finished game’s last event, which a correction changes', async () => {
    const game = await addGame();
    const viewer = await watch('/spring-cup/games/live');
    const [before] = (JSON.parse((await viewer.next()).data) as unknown[]).map(listing);
    const { events } = recordGame(game.gameId);
    expect(before!.lastEvent).toBe(events.length);

    const last = events.at(-1)!;
    const note = {
      ...last,
      id: 'later',
      order: last.order + 1,
      action: { type: 'NOTE', text: 'Corrected' },
    };
    expect(await appendEvents(db, game, [note])).toMatchObject({ ok: true });
    const after = listing(JSON.parse((await viewer.next()).data));
    expect(after).toEqual({ ...before, lastEvent: events.length + 1 });
  });
});

describe('a game’s streaming link', () => {
  it('reaches the list and an open game as it changes, with nothing of who set it', async () => {
    const game = await addGame(3);
    const list = await watch('/spring-cup/games/live');
    const open = await watch(`/spring-cup/games/${game.gameId}/events?from=4`);
    const [before] = (JSON.parse((await list.next()).data) as unknown[]).map(listing);
    expect(before!.streamUrl).toBeNull();
    // Whoever asks from later on may have been told other names.
    expect(await open.next()).toEqual({ type: 'names', data: '{"A":null,"B":null}' });
    expect(await open.next()).toEqual({ type: 'stream', data: 'null' });

    const streamUrl = 'https://youtu.be/final';
    await db.transaction(async (tx) => {
      await tx.update(schema.games).set({ streamUrl }).where(eq(schema.games.id, game.gameId));
      await announce(tx, game);
    });
    const changed = await list.next();
    expect(listing(JSON.parse(changed.data))).toEqual({ ...before, streamUrl });
    expect(await open.next()).toEqual({ type: 'stream', data: JSON.stringify(streamUrl) });
  });
});

describe('a game’s events', () => {
  it('are sent live, with nothing of who scores', async () => {
    const game = await addGame(3);
    const viewer = await watch(`/spring-cup/games/${game.gameId}/events`);
    const sent = [await viewer.next(), await viewer.next(), await viewer.next()];
    expect(await viewer.next()).toEqual({ type: 'stream', data: 'null' });
    await append(game, 3, 4);
    sent.push(await viewer.next());
    expect(sent.map(({ data }) => JSON.parse(data) as GameEvent)).toEqual(
      JSON.parse(JSON.stringify(recordGame(game.gameId).events.slice(0, 4))),
    );
  });

  it('can be asked for up to one, in an answer that may be kept for a while', async () => {
    const { gameId } = await addGame();
    const { events } = recordGame(gameId);
    for (const last of [events.length, events.length - 1]) {
      const response = await get(`/spring-cup/games/${gameId}/events/${last}`);
      expect(Object.fromEntries(response.headers)).toMatchObject({
        'cache-control': 'public, max-age=3600',
        ...SECURITY_HEADERS,
      });
      const text = await response.text();
      expect(text).not.toMatch(PRIVATE);
      expect(JSON.parse(text)).toEqual(JSON.parse(JSON.stringify(events.slice(0, last))));
    }
  });

  it('are a 404 that nobody keeps when there are not so many', async () => {
    const { gameId } = await addGame(3);
    for (const last of ['4', '0', '-1', '1.5', 'x', '99999999999999']) {
      const response = await get(`/spring-cup/games/${gameId}/events/${last}`);
      expect(response.status, last).toBe(404);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
    }
  });

  it('are a 404 for a game of another tournament, or none', async () => {
    const other = await addTournament('other-cup');
    const { gameId } = await addGame(3, other.tournamentId, other.divisionId);
    expect((await get(`/other-cup/games/${gameId}/events/3`)).status).toBe(200);
    for (const id of [gameId, crypto.randomUUID(), 'nothing'])
      for (const path of ['events', 'events/3'])
        expect((await get(`/spring-cup/games/${id}/${path}`)).status).toBe(404);
  });
});
