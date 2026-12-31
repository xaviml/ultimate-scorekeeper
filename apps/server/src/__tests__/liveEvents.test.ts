import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import type { OrganizerGame } from '@scorekeeper/contracts';
import {
  defaultConfig,
  emptyReplay,
  receiveEvents,
  type GameEvent,
  type GameReplay,
} from '@scorekeeper/core';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import * as schema from '../db/schema';
import { announce, appendEvents, type GameRef } from '../gameEvents';
import { createLiveEvents, type LiveEvents, type OpenListener } from '../liveEvents';
import { recordGame } from './recordedGame';
import { SECURITY_HEADERS } from './securityHeaders';
import { waitFor } from './waitFor';

const client = new PGlite();
const db = drizzle(client, { schema });

const ADA = 'aaaaaaaa-0000-4000-8000-000000000001';
const BOB = 'bbbbbbbb-0000-4000-8000-000000000002';

/** The listeners of PGlite, which can be cut off or made deaf like a real connection. */
function listeners() {
  const open = new Set<{ cut: () => void }>();
  let opened = 0;
  const state = { down: false, deaf: false };
  const openListener: OpenListener = async (onLost) => {
    if (state.down) throw new Error('unreachable');
    opened++;
    const deaf = state.deaf;
    const unlisten: (() => Promise<void>)[] = [];
    const close = async () => {
      open.delete(connection);
      await Promise.all(unlisten.splice(0).map((stop) => stop()));
    };
    const connection = {
      cut: () => {
        void close();
        onLost(new Error('cut'));
      },
    };
    open.add(connection);
    return {
      listen: async (channel, onPayload) => {
        if (!deaf) unlisten.push(await client.listen(channel, onPayload));
      },
      close,
    };
  };
  return {
    openListener,
    state,
    cutAll: () => [...open].forEach((c) => c.cut()),
    get open() {
      return open.size;
    },
    get opened() {
      return opened;
    },
  };
}

let instances: LiveEvents[] = [];

/** One server instance, with its own listener and its own memory. */
function instance(timings = {}) {
  const connections = listeners();
  const live = createLiveEvents(db, connections.openListener, {
    retryMs: 10,
    checkTimeoutMs: 100,
    ...timings,
  });
  instances.push(live);
  const app = createApp(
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
    live,
    'a secret for tests',
  );
  return { live, app, connections };
}
type Instance = ReturnType<typeof instance>;

let tournamentId: string;
let divisionId: string;
let game: GameRef;
let scored: GameReplay;
let events: GameEvent[];

const newGame = async (inDivision = divisionId): Promise<GameRef> => {
  const [added] = await db
    .insert(schema.games)
    .values({ tournamentId, divisionId: inDivision })
    .returning();
  return { tournamentId, gameId: added!.id };
};

const append = async (from: number, to: number) => {
  const sent = JSON.parse(JSON.stringify(events.slice(from, to))) as unknown[];
  expect(await appendEvents(db, game, sent)).toMatchObject({ ok: true });
};

const pathOf = (ref: GameRef, query = '') =>
  `/api/tournaments/${ref.tournamentId}/games/${ref.gameId}/events${query}`;

/** What a viewer reads of a stream. */
function reading(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  const next = async () => {
    const { value, done } = await reader.read();
    if (done) return false;
    text += decoder.decode(value, { stream: true });
    return true;
  };
  const received = () =>
    [...text.matchAll(/^id: (\d+)\ndata: (.*)\n\n/gm)].map(([, id, data]) => {
      const event = JSON.parse(data!) as GameEvent;
      expect(Number(id)).toBe(event.order);
      return event;
    });
  return {
    received,
    text: () => text,
    /** Reads until the event of this order has arrived. */
    async until(order: number) {
      while ((received().at(-1)?.order ?? 0) < order) expect(await next()).toBe(true);
      return received().map((event) => event.order);
    },
    async untilText(part: string | RegExp) {
      while (text.search(part) === -1) expect(await next()).toBe(true);
    },
    async untilEnd() {
      while (await next());
    },
    leave: () => reader.cancel(),
  };
}

async function open(at: Instance, path: string, headers: Record<string, string> = {}) {
  const response = await at.app.request(path, {
    headers: { 'X-Test-Organizer': ADA, ...headers },
  });
  expect(response.status).toBe(200);
  return reading(response.body!);
}
const watch = (at: Instance, query = '', headers: Record<string, string> = {}) =>
  open(at, pathOf(game, query), headers);

const remove = async (at: Instance, path: string) => {
  const headers = { 'X-Test-Organizer': ADA };
  const response = await at.app.request(`/api/tournaments/${tournamentId}${path}`, {
    method: 'DELETE',
    headers,
  });
  expect(response.status).toBe(204);
};

const orders = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)),
  });
  await db.insert(schema.users).values([
    { id: ADA, name: 'Ada', email: 'ada@example.com' },
    { id: BOB, name: 'Bob', email: 'bob@example.com' },
  ]);
  const [tournament] = await db
    .insert(schema.tournaments)
    .values({ name: 'Cup', slug: 'cup', startsOn: '2027-04-10', endsOn: '2027-04-11' })
    .returning();
  tournamentId = tournament!.id;
  await db.insert(schema.tournamentOrganizers).values({ tournamentId, userId: ADA });
  const [division] = await db
    .insert(schema.divisions)
    .values({ tournamentId, name: 'Mixed', rules: defaultConfig })
    .returning();
  divisionId = division!.id;
});
beforeEach(async () => {
  game = await newGame();
  scored = recordGame(game.gameId);
  events = [...scored.events];
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  for (const live of instances) live.close();
  instances = [];
  vi.restoreAllMocks();
});
afterAll(() => client.close());

describe('who may follow a game', () => {
  it('is only the organizers of its tournament', async () => {
    const { app, connections } = instance();
    const ask = (who: string | null, ref = game) =>
      app.request(pathOf(ref), { headers: who ? { 'X-Test-Organizer': who } : {} });

    expect((await ask(null)).status).toBe(401);
    expect((await ask(BOB)).status).toBe(404);
    for (const gameId of [crypto.randomUUID(), 'nothing'])
      expect((await ask(ADA, { tournamentId, gameId })).status).toBe(404);
    expect(connections.opened).toBe(0);
  });

  it('gets a stream that nothing on the way may hold back', async () => {
    const response = await instance().app.request(pathOf(game), {
      headers: { 'X-Test-Organizer': ADA },
    });
    expect(Object.fromEntries(response.headers)).toMatchObject({
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache, no-transform',
      'x-accel-buffering': 'no',
      ...SECURITY_HEADERS,
    });
    await response.body!.cancel();
  });
});

describe('following a game', () => {
  it('sends what is stored and then each new event, and rebuilds the game as scored', async () => {
    const viewer = await watch(instance());
    await append(0, 5);
    expect(await viewer.until(5)).toEqual(orders(1, 5));
    for (let i = 5; i < events.length; i++) await append(i, i + 1);
    expect(await viewer.until(events.length)).toEqual(orders(1, events.length));

    const { confirmed } = receiveEvents(emptyReplay(game.gameId), viewer.received());
    expect(JSON.parse(JSON.stringify(confirmed.state))).toEqual(
      JSON.parse(JSON.stringify(scored.state)),
    );
  });

  it('carries on after the last event a viewer got', async () => {
    const at = instance();
    await append(0, 10);
    const resumed = await watch(at, '?from=3', { 'Last-Event-ID': '7' });
    expect(await resumed.until(10)).toEqual(orders(8, 10));
    const asked = await watch(at, '?from=9');
    expect(await asked.until(10)).toEqual([9, 10]);
    const nonsense = await watch(at, '?from=-4', { 'Last-Event-ID': 'x' });
    expect(await nonsense.until(10)).toEqual(orders(1, 10));
  });

  it('gives the server’s time first, and again while nothing happens', async () => {
    const before = Date.now();
    const viewer = await watch(instance({ heartbeatMs: 20 }));
    await viewer.untilText(/(event: clock\ndata: \d+\n\n[^]*){3}/);
    expect(viewer.text().startsWith('retry: 2000\nevent: clock\n')).toBe(true);
    const [, at] = /data: (\d+)/.exec(viewer.text())!;
    expect(Number(at)).toBeGreaterThanOrEqual(before);
    expect(Number(at)).toBeLessThanOrEqual(Date.now());
  });

  it('works with the events arriving through another instance', async () => {
    const first = await watch(instance());
    const second = await watch(instance());
    await append(0, 4);
    expect(await first.until(4)).toEqual(orders(1, 4));
    expect(await second.until(4)).toEqual(orders(1, 4));
  });

  it('turns each event into text once, the same for every viewer', async () => {
    const { live, connections } = instance();
    await append(0, 3);
    const eventsOf = async (reader: ReadableStreamDefaultReader<Uint8Array>) => {
      const chunks: Uint8Array[] = [];
      while (chunks.length < 3) {
        const { value } = await reader.read();
        if (new TextDecoder().decode(value).startsWith('id: ')) chunks.push(value!);
      }
      return chunks;
    };
    const one = live.streamGame(game, 1).getReader();
    const first = await eventsOf(one);
    const other = live.streamGame(game, 1).getReader();
    const second = await eventsOf(other);
    second.forEach((chunk, i) => expect(chunk).toBe(first[i]));
    expect(connections.opened).toBe(1);
  });

  it('listens only while somebody is watching', async () => {
    const at = instance();
    expect(at.connections.opened).toBe(0);
    const one = await watch(at);
    const two = await watch(at);
    await waitFor(() => expect(at.connections.open).toBe(1));
    await one.leave();
    expect(at.connections.open).toBe(1);
    await two.leave();
    await waitFor(() => expect(at.connections.open).toBe(0));

    await append(0, 2);
    const later = await watch(at);
    expect(await later.until(2)).toEqual([1, 2]);
  });

  it('ends the streams when the server stops', async () => {
    const at = instance();
    const viewer = await watch(at);
    await append(0, 2);
    await viewer.until(2);
    at.live.close();
    await viewer.untilEnd();
    await (await watch(at)).untilEnd();
    await waitFor(() => expect(at.connections.open).toBe(0));
  });
});

describe('a followed game’s streaming link', () => {
  const links = (text: string) =>
    [...text.matchAll(/^event: stream\ndata: (.*)\n\n/gm)].map(
      ([, data]) => JSON.parse(data!) as string | null,
    );
  const setLink = (streamUrl: string | null) =>
    db.transaction(async (tx) => {
      await tx.update(schema.games).set({ streamUrl }).where(eq(schema.games.id, game.gameId));
      await announce(tx, game);
    });

  it('is sent to each viewer, and again only when it changes', async () => {
    await setLink('https://youtu.be/first');
    const at = instance();
    const viewer = await watch(at);
    await viewer.untilText('event: stream');
    await append(0, 3);
    await viewer.until(3);
    await setLink('https://youtu.be/second');
    await viewer.untilText('second');
    await setLink(null);
    await viewer.untilText('data: null');
    expect(links(viewer.text())).toEqual([
      'https://youtu.be/first',
      'https://youtu.be/second',
      null,
    ]);

    // Whoever comes back with every event already is told it too.
    const back = await watch(at, '?from=4');
    await back.untilText('event: stream');
    expect(links(back.text())).toEqual([null]);
    expect(back.received()).toEqual([]);
  });
});

describe('a team that is renamed', () => {
  let teamId: string;
  let path: string;

  beforeEach(async () => {
    const [team] = await db
      .insert(schema.teams)
      .values({ tournamentId, divisionId, name: 'CROWS', color: '#123456' })
      .returning();
    teamId = team!.id;
    path = `/divisions/${divisionId}/teams/${teamId}`;
    await db.update(schema.games).set({ teamAId: teamId }).where(eq(schema.games.id, game.gameId));
  });

  const rename = async (at: Instance, name: string) => {
    const response = await at.app.request(`/api/tournaments/${tournamentId}${path}`, {
      method: 'PUT',
      headers: { 'X-Test-Organizer': ADA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, color: '#abcdef', players: [] }),
    });
    expect(response.status).toBe(200);
  };
  const names = (text: string) =>
    [...text.matchAll(/^event: names\ndata: (.*)\n\n/gm)].map(
      ([, data]) => JSON.parse(data!) as unknown,
    );
  /** The teams of the game each time the list tells it, among those of other tests. */
  const listed = (text: string) =>
    [...text.matchAll(/^event: games?\ndata: (.*)\n\n/gm)]
      .flatMap(([, data]) => JSON.parse(data!) as OrganizerGame | OrganizerGame[])
      .filter(({ id }) => id === game.gameId)
      .map(({ summary }) => summary!.teams);

  it('is told to whoever has a game of it open, until it is removed', async () => {
    const at = instance();
    await append(0, 3);
    const viewer = await watch(at);
    await viewer.untilText('event: names');
    await rename(at, 'WOLVES');
    await viewer.untilText('WOLVES');
    await remove(at, path);
    await viewer.untilText('{"A":null,"B":null}');
    expect(names(viewer.text())).toEqual([
      { A: 'CROWS', B: null },
      { A: 'WOLVES', B: null },
      { A: null, B: null },
    ]);

    // Someone who was away meanwhile still has the last name they were told.
    const back = await watch(at, '?from=4');
    await back.untilText('event: names');
    expect(names(back.text())).toEqual([{ A: null, B: null }]);
    await Promise.all([viewer.leave(), back.leave()]);
  });

  it('changes in the list too, a finished game included, but not its colour in it', async () => {
    const at = instance();
    await append(0, events.length);
    const list = await open(at, `/api/tournaments/${tournamentId}/games/live`);
    await list.untilText('event: games');
    await rename(at, 'WOLVES');
    await list.untilText('WOLVES');
    await remove(at, path);
    const { A, B } = defaultConfig.teams;
    await list.untilText(new RegExp(`WOLVES[^]*"name":"${A.name}"`));
    expect(listed(list.text())).toEqual([
      { A: { ...A, name: 'CROWS' }, B },
      { A: { ...A, name: 'WOLVES' }, B },
      { A, B },
    ]);
    await list.leave();
  });
});

describe('a game that is deleted', () => {
  it('ends the streams of whoever follows it, on any instance, and says why', async () => {
    const at = instance();
    const other = instance();
    await append(0, 3);
    const viewers = [await watch(at), await watch(other)];
    for (const viewer of viewers) await viewer.until(3);

    await remove(at, `/games/${game.gameId}`);
    for (const viewer of viewers) {
      await viewer.untilEnd();
      expect(viewer.text().endsWith(`event: gone\ndata: ${game.gameId}\n\n`)).toBe(true);
    }
    await waitFor(() => expect(at.connections.open + other.connections.open).toBe(0));
  });

  it('is said too when nothing had happened in it, and it goes with its division', async () => {
    const [division] = await db
      .insert(schema.divisions)
      .values({ tournamentId, name: 'Empty', rules: defaultConfig })
      .returning();
    game = await newGame(division!.id);
    const at = instance();
    const viewer = await watch(at);

    await remove(at, `/divisions/${division!.id}`);
    await viewer.untilText('event: gone');
    await viewer.untilEnd();
  });
});

describe('following the games of a tournament', () => {
  const watchList = async (at: Instance) => {
    const viewer = await open(at, `/api/tournaments/${tournamentId}/games/live`);
    let read = 0;
    return {
      ...viewer,
      /** The next message that is not the clock. */
      async next() {
        for (;;) {
          const messages = [...viewer.text().matchAll(/^event: (.*)\ndata: (.*)\n\n/gm)]
            .map(([, type, data]) => ({ type, data: data! }))
            .filter(({ type }) => type !== 'clock');
          if (messages.length > read) return messages[read++]!;
          await viewer.untilText(new RegExp(`(event: g[^]*){${read + 1}}`));
        }
      },
    };
  };
  const parsed = async (message: Promise<{ type?: string; data: string }>) => {
    const { type, data } = await message;
    return { type, game: JSON.parse(data) as OrganizerGame };
  };

  beforeEach(async () => {
    await db.delete(schema.games);
    game = await newGame();
  });

  it('sends them all, and then each one that changes, on one connection', async () => {
    const at = instance();
    const other = await newGame();
    const viewer = await watchList(instance());
    const { type, data } = await viewer.next();
    expect(type).toBe('games');
    expect((JSON.parse(data) as OrganizerGame[]).map(({ id }) => id).sort()).toEqual(
      [game.gameId, other.gameId].sort(),
    );

    await append(0, 3);
    expect(await parsed(viewer.next())).toMatchObject({
      type: 'game',
      game: { id: game.gameId, summary: { scores: { A: 0, B: 0 } } },
    });
    const goal = events.findIndex(({ action }) => action.type === 'GOAL') + 1;
    // Nothing but the goal changes what the list says: not the pass nor the turnover.
    for (let i = 3; i < goal; i++) await append(i, i + 1);
    expect(await parsed(viewer.next())).toMatchObject({
      type: 'game',
      game: { id: game.gameId, summary: { scores: { A: 1, B: 0 } } },
    });
    expect(at.connections.opened).toBe(0);
  });

  it('adds a game that is created and drops one that is deleted', async () => {
    const at = instance();
    const viewer = await watchList(at);
    expect((await viewer.next()).type).toBe('games');

    const created = await db.transaction(async (tx) => {
      const [added] = await tx
        .insert(schema.games)
        .values({ tournamentId, divisionId, scorekeeper: 'Grace' })
        .returning();
      await announce(tx, { tournamentId, gameId: added!.id });
      return added!.id;
    });
    expect(await parsed(viewer.next())).toEqual({
      type: 'game',
      game: {
        id: created,
        division: { id: divisionId, name: 'Mixed' },
        summary: null,
        readable: true,
        lastEvent: null,
        streamUrl: null,
        scorekeeper: 'Grace',
        prepared: null,
      },
    });

    await remove(at, `/games/${game.gameId}`);
    expect(await viewer.next()).toEqual({ type: 'gone', data: game.gameId });
    expect(JSON.parse((await (await watchList(at)).next()).data)).toHaveLength(1);
  });

  it('is not told of another tournament’s games', async () => {
    const [cup] = await db
      .insert(schema.tournaments)
      .values({ name: 'Other', slug: 'other', startsOn: '2027-04-10', endsOn: '2027-04-11' })
      .returning();
    const [division] = await db
      .insert(schema.divisions)
      .values({ tournamentId: cup!.id, name: 'Open', rules: defaultConfig })
      .returning();
    const viewer = await watchList(instance());
    await viewer.next();

    await db.insert(schema.games).values({ tournamentId: cup!.id, divisionId: division!.id });
    await announce(db, { tournamentId: cup!.id });
    await append(0, 1);
    expect(await parsed(viewer.next())).toMatchObject({ game: { id: game.gameId } });
  });

  it('keeps the heartbeat going while nothing that happens changes the list', async () => {
    const viewer = await watchList(instance({ heartbeatMs: 60 }));
    await viewer.next();
    const busy = setInterval(() => void announce(db, { tournamentId }), 15);
    await viewer.untilText(/(event: clock[^]*){3}/);
    clearInterval(busy);
  });
});

describe('a tournament that is deleted', () => {
  it('ends every stream about it, and connecting again finds nothing', async () => {
    const [cup] = await db
      .insert(schema.tournaments)
      .values({ name: 'Trial', slug: 'trial', startsOn: '2027-04-10', endsOn: '2027-04-11' })
      .returning();
    const { id } = cup!;
    const at = instance();
    await db.insert(schema.tournamentOrganizers).values({ tournamentId: id, userId: ADA });
    const paths = [`/api/tournaments/${id}/games/live`, '/api/public/tournaments/trial/games/live'];
    const lists = await Promise.all(paths.map((path) => open(at, path)));
    // An empty list is one too, and does not end by itself.
    for (const list of lists) await list.untilText(/event: games\ndata: \[\]/);
    const [division] = await db
      .insert(schema.divisions)
      .values({ tournamentId: id, name: 'Mixed', rules: defaultConfig })
      .returning();
    const [prepared] = await db
      .insert(schema.games)
      .values({ tournamentId: id, divisionId: division!.id })
      .returning();
    const path = pathOf({ tournamentId: id, gameId: prepared!.id });
    const viewer = await open(at, path);

    const response = await at.app.request(`/api/tournaments/${id}`, {
      method: 'DELETE',
      headers: { 'X-Test-Organizer': ADA },
    });
    expect(response.status).toBe(204);

    for (const list of lists) await list.untilEnd();
    await viewer.untilEnd();
    expect(viewer.text().endsWith(`event: gone\ndata: ${prepared!.id}\n\n`)).toBe(true);
    for (const each of [...paths, path]) {
      const again = await at.app.request(each, { headers: { 'X-Test-Organizer': ADA } });
      expect(again.status).toBe(404);
    }
    await waitFor(() => expect(at.connections.open).toBe(0));
  });
});

describe('losing the listener', () => {
  it('sends what was stored while it was down', async () => {
    const at = instance();
    const viewer = await watch(at);
    await append(0, 3);
    await viewer.until(3);

    at.connections.state.down = true;
    at.connections.cutAll();
    await append(3, 6);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(viewer.received()).toHaveLength(3);
    at.connections.state.down = false;

    expect(await viewer.until(6)).toEqual(orders(1, 6));
    await append(6, 8);
    expect(await viewer.until(8)).toEqual(orders(1, 8));
  });

  it('notices a connection that hears nothing, without being told', async () => {
    const at = instance({ checkMs: 20 });
    // As through a pooler, or a connection that died in silence.
    at.connections.state.deaf = true;
    const viewer = await watch(at);
    await waitFor(() => expect(at.connections.opened).toBeGreaterThan(1));
    await append(0, 3);
    // Not even then does a viewer miss anything: each new connection reads again.
    expect(await viewer.until(3)).toEqual(orders(1, 3));

    at.connections.state.deaf = false;
    await append(3, 5);
    expect(await viewer.until(5)).toEqual(orders(1, 5));
  });
});
