import { statsConfig, type EventBatchAnswer } from '@scorekeeper/contracts';
import { defaultConfig, emptyReplay, recordAction, type GameConfig } from '@scorekeeper/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { pgListener } from '../db/listen';
import * as schema from '../db/schema';
import { appendEvents, readEvents, type GameRef } from '../gameEvents';
import { takeControl, type LinkScope } from '../linkGames';
import { createLiveEvents, type LiveEvents } from '../liveEvents';
import { withinLimit } from '../rateLimit';
import { newLinkSecrets } from '../scorekeeperLinks';
import { openTestDatabase, TEST_DATABASE_URL } from './realPostgres';
import { recordGame } from './recordedGame';

/*
 * What happens when two phones, or two organizers, act at the same time. Each test says
 * who is first in the queue for a lock (see `race`), so nothing here depends on luck.
 */

const ADA = 'aaaaaaaa-0000-4000-8000-000000000001';
const BOB = 'bbbbbbbb-0000-4000-8000-000000000002';
const SECRET = 'a secret for tests';
const STATS = { goals: false, turnovers: false, turnoverPlayers: false, passes: false };
const RULES = defaultConfig;

describe.skipIf(!TEST_DATABASE_URL)('on a real Postgres', () => {
  let database: Awaited<ReturnType<typeof openTestDatabase>>;
  let db: typeof database.db;
  let race: typeof database.race;
  let live: LiveEvents;
  let server: ReturnType<typeof createApp>;

  let cup: string;
  let division: string;
  let ravens: string;
  let foxes: string;

  beforeAll(async () => {
    database = await openTestDatabase(TEST_DATABASE_URL!);
    ({ db, race } = database);
    live = createLiveEvents(db, pgListener(database.url));
    server = createApp(
      db,
      {
        methods: { google: false, email: true },
        handler: () => new Response(null, { status: 404 }),
        codeOf: async () => null,
        organizerOf: async (request) => ({ id: request.headers.get('X-Test-Organizer') ?? ADA }),
      },
      async () => false,
      live,
      SECRET,
    );
  }, 30_000);

  afterAll(async () => {
    live?.close();
    await database?.close();
  });

  beforeEach(async () => {
    await db.delete(schema.tournaments);
    await db.delete(schema.requestCounts);
    await db.delete(schema.users);
    await db.insert(schema.users).values([
      { id: ADA, name: 'Ada', email: 'ada@example.com', emailVerified: true },
      { id: BOB, name: 'Bob', email: 'bob@example.com', emailVerified: true },
    ]);
    const [tournament] = await db
      .insert(schema.tournaments)
      .values({ name: 'Cup', slug: 'cup', startsOn: '2027-04-10', endsOn: '2027-04-11' })
      .returning();
    cup = tournament!.id;
    await db.insert(schema.tournamentOrganizers).values({ tournamentId: cup, userId: ADA });
    const [added] = await db
      .insert(schema.divisions)
      .values({ tournamentId: cup, name: 'Mixed', rules: RULES, stats: STATS })
      .returning();
    division = added!.id;
    const teams = await db
      .insert(schema.teams)
      .values(
        ['RAVENS', 'FOXES'].map((name) => ({
          tournamentId: cup,
          divisionId: division,
          name,
          color: '#112233',
        })),
      )
      .returning();
    [ravens, foxes] = teams.map(({ id }) => id) as [string, string];
  });

  const request = (method: string, path: string, body?: unknown, who = ADA) =>
    Promise.resolve(
      server.request(`/api${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-Test-Organizer': who },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
  /** What an organizer of the tournament asks, and the status it gets. */
  const manage = async (method: string, path: string, body?: unknown, who = ADA) =>
    (await request(method, `/tournaments/${cup}${path}`, body, who)).status;

  const theTournament = () =>
    sql`select 1 from ${schema.tournaments} where ${schema.tournaments.id} = ${cup} for update`;
  const theGame = ({ gameId }: GameRef) =>
    sql`select 1 from ${schema.games} where ${schema.games.id} = ${gameId} for update`;

  /** A game with its first `STORED` events, and what the phone scoring it has recorded. */
  const STORED = 5;
  async function gameUnderWay() {
    const [game] = await db
      .insert(schema.games)
      .values({ tournamentId: cup, divisionId: division, teamAId: ravens, teamBId: foxes })
      .returning();
    const ref: GameRef = { tournamentId: cup, gameId: game!.id };
    const events = [...recordGame(ref.gameId).events];
    expect(await appendEvents(db, ref, events.slice(0, STORED))).toEqual({ ok: true, last: 5 });
    return { ref, events };
  }
  const ofDivision = (): LinkScope => ({
    tournamentId: cup,
    divisionId: division,
    gameId: null,
    rules: RULES,
    stats: STATS,
  });

  describe('two batches for one game at once', () => {
    it('store only the first when they want the same place', async () => {
      const { ref, events } = await gameUnderWay();
      const mine = events.slice(STORED, STORED + 2);
      const theirs = mine.map((event) => ({ ...event, id: `other ${event.id}` }));

      expect(
        await race(
          theGame(ref),
          () => appendEvents(db, ref, mine),
          () => appendEvents(db, ref, theirs),
        ),
      ).toEqual([
        { ok: true, last: STORED + 2 },
        { ok: false, reason: 'orderTaken', order: STORED + 1 },
      ]);
      expect(await readEvents(db, ref)).toEqual(events.slice(0, STORED + 2));
    });

    it('store an event once when it is sent again before the answer', async () => {
      const { ref, events } = await gameUnderWay();

      expect(
        await race(
          theGame(ref),
          () => appendEvents(db, ref, events.slice(STORED, STORED + 2)),
          () => appendEvents(db, ref, events.slice(STORED, STORED + 4)),
        ),
      ).toEqual([
        { ok: true, last: STORED + 2 },
        { ok: true, last: STORED + 4 },
      ]);
      expect(await readEvents(db, ref)).toEqual(events.slice(0, STORED + 4));
    });
  });

  describe('taking a game over', () => {
    it('leaves out what the old phone was sending, if it goes first', async () => {
      const { ref, events } = await gameUnderWay();
      const before = events.slice(0, STORED);

      expect(
        await race(
          theGame(ref),
          () => takeControl(db, ofDivision(), ref.gameId),
          () => appendEvents(db, ref, events.slice(STORED, STORED + 1)),
        ),
      ).toEqual([
        { ok: true, control: 2, divisionId: division, events: before },
        { ok: false, reason: 'wrongControl', control: 2 },
      ]);
      expect(await readEvents(db, ref)).toEqual(before);
    });

    it('hands over what the old phone was sending, if that goes first', async () => {
      const { ref, events } = await gameUnderWay();
      const all = events.slice(0, STORED + 1);

      expect(
        await race(
          theGame(ref),
          () => appendEvents(db, ref, all),
          () => takeControl(db, ofDivision(), ref.gameId),
        ),
      ).toEqual([
        { ok: true, last: STORED + 1 },
        { ok: true, control: 2, divisionId: division, events: all },
      ]);
    });

    it('gives two phones that do it at once different numbers', async () => {
      const { ref } = await gameUnderWay();
      const take = () => takeControl(db, ofDivision(), ref.gameId);

      expect(await race(theGame(ref), take, take)).toMatchObject([{ control: 2 }, { control: 3 }]);
      expect(await db.select().from(schema.games)).toMatchObject([{ control: 3 }]);
    });
  });

  describe('deleting a tournament', () => {
    let prepared: string;
    let divisionToken: string;
    let gameToken: string;

    beforeEach(async () => {
      const response = await request('POST', `/tournaments/${cup}/games`, toPrepare());
      prepared = ((await response.json()) as { id: string }).id;
      await db
        .insert(schema.scorekeeperLinks)
        .values({ tournamentId: cup, divisionId: division, ...newLinkSecrets(SECRET) });
      divisionToken = await tokenAt('/links', ([own]) => own.link.token);
      gameToken = await tokenAt(`/games/${prepared}/link`, ({ link }) => link.token);
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const tokenAt = async (path: string, find: (body: any) => string) =>
      find(await (await request('GET', `/tournaments/${cup}${path}`)).json());

    const toPrepare = () => ({
      divisionId: division,
      teams: { A: ravens, B: foxes },
      field: '1',
      rules: RULES,
      stats: STATS,
    });
    /** Starts a game through a link, as the phone that has just set it up. */
    const start = async (token: string, gameId: string) => {
      const config: GameConfig = {
        ...defaultConfig,
        ...statsConfig(STATS),
        fieldNumber: '1',
        teams: { A: { name: 'RAVENS', color: '#000000' }, B: { name: 'FOXES', color: '#ffffff' } },
      };
      const { events } = recordAction(
        emptyReplay(gameId),
        { type: 'START_GAME', config },
        { atMs: 1_800_000_000_000, control: 1, id: 'start' },
      );
      return request('PUT', `/public/links/${token}/games/${gameId}`, {
        scorekeeper: 'Robin',
        teams: { A: ravens, B: foxes },
        start: events[0],
      });
    };
    const aDivision = () => ({ name: 'Open', rules: RULES, stats: STATS });
    const aTeam = (name: string) => ({
      name,
      color: '#445566',
      players: [{ number: '7', name: 'Alex' }],
    });

    const status = async (asked: Promise<Response>) => (await asked).status;
    const remove = () => manage('DELETE', '');
    const left = async () => (await db.select().from(schema.tournaments)).length;
    const storedEvents = () => db.select().from(schema.gameEvents);

    /** Whoever writes in the tournament holds a row of it, and then needs the tournament's. */
    describe('lets whoever was already writing in it finish', () => {
      it.each([
        ['preparing a game', 201, () => manage('POST', '/games', toPrepare())],
        ['making a link', 204, () => manage('POST', `/links/${division}`)],
        [
          'editing a team',
          200,
          () => manage('PUT', `/divisions/${division}/teams/${ravens}`, aTeam('CROWS')),
        ],
      ])('%s', async (_, done, write) => {
        expect(await race(theTournament(), remove, write)).toEqual([204, done]);
        expect(await left()).toBe(0);
      });

      it('starting a prepared game, which then keeps the tournament', async () => {
        const starting = () => status(start(gameToken, prepared));
        expect(await race(theTournament(), remove, starting)).toEqual([409, 200]);
        expect(await storedEvents()).toHaveLength(1);
      });
    });

    describe('is refused when, just before, somebody', () => {
      it('starts a prepared game', async () => {
        const starting = () => status(start(gameToken, prepared));
        expect(await race(theTournament(), starting, remove)).toEqual([200, 409]);
        expect(await storedEvents()).toHaveLength(1);
      });

      it('starts a new one', async () => {
        const starting = () => status(start(divisionToken, crypto.randomUUID()));
        expect(await race(theTournament(), starting, remove)).toEqual([200, 409]);
        expect(await storedEvents()).toHaveLength(1);
      });

      it('adds to one under way', async () => {
        const { ref, events } = await gameUnderWay();
        const add = async () => {
          const path = `/public/links/${divisionToken}/games/${ref.gameId}/events`;
          const response = await request('POST', path, { events: events.slice(0, STORED + 1) });
          return (await response.json()) as EventBatchAnswer;
        };
        expect(await race(theTournament(), add, remove)).toEqual([
          { ok: true, last: STORED + 1 },
          409,
        ]);
        expect(await readEvents(db, ref)).toEqual(events.slice(0, STORED + 1));
      });
    });

    describe('answers 404 to whoever comes while it goes:', () => {
      /** Any number: the lock is the tests' own. */
      const GATE = sql.raw('4321');

      // Everything has been deleted and nobody else can see it yet: there it stops, for as
      // long as the gate is held, without the time limit the server sets for its locks.
      beforeAll(async () => {
        await db.execute(sql`
          create function wait_at_gate() returns trigger language plpgsql as $$
          begin
            perform set_config('lock_timeout', '0', true);
            perform pg_advisory_xact_lock(${GATE});
            return null;
          end $$`);
        // By name, which is the order they run in, after those of the foreign keys.
        await db.execute(sql`
          create trigger wait_at_gate after delete on ${schema.tournaments}
          for each row execute function wait_at_gate()`);
      });
      afterAll(async () => {
        await db.execute(sql`drop function wait_at_gate cascade`);
      });

      it.each([
        [
          'editing it',
          () =>
            manage('PUT', '', {
              name: 'Cup',
              startsOn: '2027-04-10',
              endsOn: '2027-04-11',
              venue: null,
            }),
        ],
        ['adding a division', () => manage('POST', '/divisions', aDivision())],
        ['editing a division', () => manage('PUT', `/divisions/${division}`, aDivision())],
        ['removing a division', () => manage('DELETE', `/divisions/${division}`)],
        ['adding a team', () => manage('POST', `/divisions/${division}/teams`, aTeam('OTTERS'))],
        [
          'editing a team',
          () => manage('PUT', `/divisions/${division}/teams/${ravens}`, aTeam('CROWS')),
        ],
        ['removing a team', () => manage('DELETE', `/divisions/${division}/teams/${ravens}`)],
        ['preparing a game', () => manage('POST', '/games', toPrepare())],
        ['starting a prepared game', () => status(start(gameToken, prepared))],
        ['starting a new game', () => status(start(divisionToken, crypto.randomUUID()))],
      ])('%s', async (_, write) => {
        const gate = sql`select pg_advisory_xact_lock(${GATE})`;
        expect(await race(gate, remove, write)).toEqual([204, 404]);
        expect(await left()).toBe(0);
      });
    });
  });

  it('two organizers who remove each other at once leave one', async () => {
    await db.insert(schema.tournamentOrganizers).values({ tournamentId: cup, userId: BOB });
    const organizers = schema.tournamentOrganizers;

    // Their own rows, so that both would get as far as removing the other.
    expect(
      await race(
        sql`select 1 from ${organizers} for update`,
        () => manage('DELETE', `/organizers/${BOB}`, undefined, ADA),
        () => manage('DELETE', `/organizers/${ADA}`, undefined, BOB),
      ),
    ).toEqual([200, 404]);
    expect(await db.select().from(organizers)).toEqual([{ tournamentId: cup, userId: ADA }]);
  });

  describe('deleting an account', () => {
    const organizers = schema.tournamentOrganizers;
    const theOrganizers = sql`select 1 from ${organizers} for update`;
    const theAccount = (id: string) =>
      sql`select 1 from ${schema.users} where ${schema.users.id} = ${id} for update`;

    const removeAccount = async (who: string) =>
      (await request('DELETE', '/account', undefined, who)).json();
    const create = async (who: string) => {
      const details = { name: 'New', startsOn: '2027-04-10', endsOn: '2027-04-11', venue: null };
      return (await request('POST', '/tournaments', details, who)).status;
    };
    const REMOVED = { ok: true };
    const onlyOrganizerOf = (name: string) => ({ ok: false, tournaments: [{ name }] });

    it('is refused to the second of two organizers who do it at once', async () => {
      await db.insert(organizers).values({ tournamentId: cup, userId: BOB });

      // Their own rows, so that both would get as far as deleting them.
      expect(
        await race(
          theOrganizers,
          () => removeAccount(ADA),
          () => removeAccount(BOB),
        ),
      ).toMatchObject([REMOVED, onlyOrganizerOf('Cup')]);
      expect(await db.select().from(organizers)).toEqual([{ tournamentId: cup, userId: BOB }]);
    });

    it('is refused to whoever was removing the other organizer', async () => {
      await db.insert(organizers).values({ tournamentId: cup, userId: BOB });

      expect(
        await race(
          theOrganizers,
          () => manage('DELETE', `/organizers/${BOB}`, undefined, ADA),
          () => removeAccount(ADA),
        ),
      ).toMatchObject([200, onlyOrganizerOf('Cup')]);
      expect(await db.select().from(organizers)).toEqual([{ tournamentId: cup, userId: ADA }]);
    });

    it('locks its tournaments in the order of their ids', async () => {
      const LOW = '00000000-0000-4000-8000-000000000001';
      const HIGH = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
      const days = { startsOn: '2027-04-10', endsOn: '2027-04-11' };
      // Stored the other way round, which is how they are found without asking for an order.
      for (const id of [HIGH, LOW]) {
        await db.insert(schema.tournaments).values({ id, name: id, slug: id, ...days });
        await db
          .insert(organizers)
          .values([ADA, BOB].map((userId) => ({ tournamentId: id, userId })));
      }
      const lock = (id: string) =>
        sql`select 1 from ${schema.tournaments} where ${schema.tournaments.id} = ${id} for update`;

      // While it waits for the last one, somebody else has to wait for the first.
      const [removed] = await race(
        lock(HIGH),
        () => removeAccount(BOB),
        () => db.execute(lock(LOW)),
      );
      expect(removed).toEqual(REMOVED);
    });

    it('is refused when, just before, they create a tournament', async () => {
      expect(
        await race(
          theAccount(BOB),
          () => create(BOB),
          () => removeAccount(BOB),
        ),
      ).toMatchObject([201, onlyOrganizerOf('New')]);
    });

    it('answers 401 to whoever creates a tournament while it goes', async () => {
      expect(
        await race(
          theAccount(BOB),
          () => removeAccount(BOB),
          () => create(BOB),
        ),
      ).toEqual([REMOVED, 401]);
      expect(await db.select().from(schema.tournaments)).toMatchObject([{ id: cup }]);
    });

    describe('with an invitation being accepted', () => {
      let accept: () => Promise<number>;

      beforeEach(async () => {
        const [invitation] = await db
          .insert(schema.tournamentInvitations)
          .values({ tournamentId: cup, email: 'bob@example.com' })
          .returning();
        accept = async () =>
          (await request('POST', `/invitations/${invitation!.id}/accept`, undefined, BOB)).status;
      });

      it('takes the invitation, if it goes first', async () => {
        expect(await race(theAccount(BOB), () => removeAccount(BOB), accept)).toEqual([
          REMOVED,
          404,
        ]);
        expect(await db.select().from(organizers)).toEqual([{ tournamentId: cup, userId: ADA }]);
      });

      it('leaves the tournament they have just joined, if it goes last', async () => {
        expect(await race(theAccount(BOB), accept, () => removeAccount(BOB))).toEqual([
          200,
          REMOVED,
        ]);
        expect(await db.select().from(organizers)).toEqual([{ tournamentId: cup, userId: ADA }]);
      });
    });
  });

  it('counting a request does not wait for an ended count that another one holds', async () => {
    const counts = schema.requestCounts;
    const stored = async () => (await db.select().from(counts)).map(({ key }) => key).sort();
    await db.insert(counts).values({ key: 'ended', count: 1, expiresAt: new Date(0) });

    let counting: Promise<boolean> | undefined;
    let fits: boolean | undefined;
    try {
      await db.transaction(async (tx) => {
        await tx.select().from(counts).for('update');
        counting = withinLimit(db, 'first', 1, 3_600_000).then((answer) => (fits = answer));
        await expect.poll(() => fits).toBe(true);
      });
    } finally {
      await counting;
    }
    expect(await stored()).toEqual(['ended', 'first']);

    await withinLimit(db, 'second', 1, 3_600_000);
    expect(await stored()).toEqual(['first', 'second']);
  });

  it('whoever follows a game is told of each event through LISTEN', async () => {
    const { ref, events } = await gameUnderWay();
    const response = await request('GET', `/tournaments/${cup}/games/${ref.gameId}/events`);
    const reader = response.body!.getReader();
    let text = '';
    const until = async (order: number) => {
      while (!text.includes(`id: ${order}\n`)) {
        const { value, done } = await reader.read();
        expect(done).toBe(false);
        text += new TextDecoder().decode(value);
      }
    };
    await until(STORED);
    // The stream reads once more when it starts to listen. What comes after that arrives
    // only by being notified.
    await expect
      .poll(async () => {
        const { rows } = await db.execute(sql`
          select 1 from pg_stat_activity
          where datname = current_database() and state = 'idle' and query like 'LISTEN "live_check%'`);
        return rows.length;
      })
      .toBe(1);
    for (let last = STORED; last < STORED + 3; last++) {
      await appendEvents(db, ref, events.slice(last, last + 1));
      await until(last + 1);
    }
    await reader.cancel();
  });
});
