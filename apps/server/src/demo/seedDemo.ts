import {
  divisionDetailsSchema,
  divisionRulesSchema,
  gameDetailsSchema,
  teamDetailsSchema,
  tournamentDetailsSchema,
  type DivisionRules,
} from '@scorekeeper/contracts';
import { defaultConfig } from '@scorekeeper/core';
import { eq, ne } from 'drizzle-orm';
import type { Database } from '../db/connect';
import { divisions, games, players, teams, tournaments, users } from '../db/schema';
import { announce, appendEvents } from '../gameEvents';
import { slugOf } from '../slug';
import { demoEvents, type DemoEnd, type DemoSide } from './games';

/*
 * A made-up tournament for the pull request previews, whose databases start empty
 * (docs/hosting.md). It is written again from nothing on every deploy, so it never
 * piles up and its days are always around today. Every name in it is invented.
 */

const NAME = 'Demo Cup';

/** The same ids every time, so that the address of a game outlives a deploy. */
const id = (kind: number, n: number) =>
  `de300000-0000-4000-8000-${kind}${String(n).padStart(11, '0')}`;
const TOURNAMENT_ID = id(1, 1);

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const STREAM = 'https://example.com/demo-stream';

/** A division's rules: the app's own defaults but for what is said. */
const rules = (own: Partial<DivisionRules>): DivisionRules =>
  divisionRulesSchema.parse({ ...defaultConfig, ...own });

const DIVISIONS = [
  {
    name: 'Open',
    rules: rules({ division: 'open' }),
    teams: [
      ['Paper Herons', '#d94141'],
      ['Copper Moths', '#2f6fd9'],
      ['Salt Otters', '#1f9d63'],
      ['Tin Comets', '#e0a100'],
    ],
  },
  {
    name: 'Mixed',
    rules: rules({ division: 'mixed' }),
    teams: [
      ['Velvet Pylons', '#8a4fd0'],
      ['Soggy Meteors', '#e2662b'],
      ['Quiet Badgers', '#3b4252'],
      ['Lemon Yetis', '#f2d22e'],
    ],
  },
  {
    name: 'Women',
    rules: rules({ division: 'women', targetScore: 13, halfScore: 7 }),
    teams: [
      ['Amber Newts', '#c98a1b'],
      ['Glass Foxes', '#0f8b8d'],
      ['Night Kites', '#22306b'],
      ['Moss Rockets', '#5c8a2e'],
    ],
  },
] as const;

const NICKNAMES = [
  ...['Acorn', 'Biscuit', 'Comet', 'Dune', 'Echo', 'Fern', 'Gizmo', 'Harbor', 'Indigo'],
  ...['Juniper', 'Kettle', 'Lumen', 'Marble', 'Nimbus', 'Onyx', 'Pebble', 'Quill', 'Ripple'],
  ...['Sprout', 'Tumble', 'Umber', 'Vortex', 'Waffle', 'Yarrow', 'Zephyr'],
];
const ROSTER = 10;

type Division = (typeof DIVISIONS)[number];

/** Team `t` of a division, with the ids it has in the database. */
function side(division: Division, d: number, t: number): DemoSide {
  const [name, color] = division.teams[t]!;
  const team = d * 10 + t;
  return {
    name: name.toUpperCase(),
    color,
    players: Array.from({ length: ROSTER }, (_, i) => ({
      id: id(4, team * 100 + i),
      number: String((team * 3 + i * 7) % 100),
      name: NICKNAMES[(team * ROSTER + i) % NICKNAMES.length]!,
      // Half and half, as a mixed team needs.
      ...(division.rules.division !== 'open' && {
        gender: division.rules.division === 'women' || i % 2 === 0 ? 'female' : 'male',
      }),
    })),
  };
}

interface DemoGame {
  /** Index in `DIVISIONS`, and of its two teams in it. */
  division: number;
  teams: [number, number];
  field: string;
  atMs: number;
  end: DemoEnd;
  streamUrl?: string;
}

/**
 * The games around `now`: those of the two days before are over, today has some being
 * played, and tomorrow's have not started. Just after midnight every game played
 * "today" is still of the day before, so two past days keep the day filter useful.
 */
function schedule(now: number): DemoGame[] {
  const midnight = Math.floor(now / DAY) * DAY;
  /** An hour of the day, in UTC, `days` from today. */
  const at = (days: number, hour: number) => midnight + days * DAY + hour * HOUR;
  const finished: DemoEnd = { kind: 'finished' };
  const game = (
    division: number,
    teams: [number, number],
    field: string,
    atMs: number,
    end: DemoEnd,
    streamUrl?: string,
  ): DemoGame => ({ division, teams, field, atMs, end, streamUrl });

  return [
    game(0, [0, 1], '1', at(-2, 8), finished, STREAM),
    game(0, [2, 3], '2', at(-1, 8), finished),
    game(1, [0, 1], '3', at(-2, 10), finished),
    game(1, [2, 3], '1', at(-1, 10), finished),
    game(2, [0, 1], '2', at(-2, 12), finished),
    game(2, [2, 3], '3', at(-1, 14), { kind: 'left', score: [6, 4] }),
    game(0, [0, 2], '1', now - 3 * HOUR, finished),
    game(2, [0, 2], '2', now - 3 * HOUR, finished),
    game(1, [0, 2], '1', now, { kind: 'playing', score: [7, 5] }, STREAM),
    game(0, [1, 3], '2', now, { kind: 'playing', score: [3, 4] }),
    game(2, [1, 3], '3', now, { kind: 'playing', score: [9, 8], paused: true }),
    game(0, [0, 3], '1', at(1, 8), { kind: 'scheduled' }, STREAM),
    game(1, [1, 3], '2', at(1, 9), { kind: 'scheduled' }),
    game(2, [0, 3], '3', at(1, 10), { kind: 'scheduled' }),
    game(1, [0, 3], '1', now, { kind: 'notStarted' }),
  ];
}

/** The day of an instant, in UTC. */
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Stops if the database has anything of a real person's: an account, or a tournament
 * that is not this one. A preview's has neither.
 */
async function refuseRealData(db: Database) {
  const [account] = await db.select({ id: users.id }).from(users).limit(1);
  const [other] = await db
    .select({ id: tournaments.id })
    .from(tournaments)
    .where(ne(tournaments.id, TOURNAMENT_ID))
    .limit(1);
  if (account || other)
    throw new Error('This database has accounts or tournaments of its own: nothing was written.');
}

/**
 * Writes the demo tournament, in place of the one there was, all of it or nothing.
 * Returns the slug of its public page.
 */
export async function seedDemo(db: Database, now = Date.now()): Promise<string> {
  const slug = slugOf(NAME);
  await db.transaction(async (tx) => {
    await refuseRealData(tx);
    // Everything of a tournament goes with it.
    await tx.delete(tournaments).where(eq(tournaments.id, TOURNAMENT_ID));

    // Each thing is read with the schema its route reads it with, so it cannot be
    // anything an organizer could not have written.
    const details = tournamentDetailsSchema.parse({
      name: NAME,
      startsOn: day(now - 2 * DAY),
      endsOn: day(now + DAY),
      venue: 'Imaginary Fields',
    });
    await tx.insert(tournaments).values({ id: TOURNAMENT_ID, slug, ...details });

    for (const [d, division] of DIVISIONS.entries()) {
      const divisionId = id(2, d);
      await tx.insert(divisions).values({
        id: divisionId,
        tournamentId: TOURNAMENT_ID,
        ...divisionDetailsSchema.parse({
          name: division.name,
          rules: division.rules,
          // What the demo games below record.
          stats: { goals: true, turnovers: true, turnoverPlayers: false, passes: true },
        }),
      });
      for (const t of division.teams.keys()) {
        const own = side(division, d, t);
        const team = teamDetailsSchema.parse(own);
        const teamId = id(3, d * 10 + t);
        await tx.insert(teams).values({
          id: teamId,
          tournamentId: TOURNAMENT_ID,
          divisionId,
          name: team.name,
          color: team.color,
        });
        await tx.insert(players).values(
          team.players.map((player, position) => ({
            ...player,
            id: player.id!,
            tournamentId: TOURNAMENT_ID,
            teamId,
            position,
          })),
        );
      }
    }

    for (const [n, game] of schedule(now).entries()) {
      const gameId = id(5, n);
      const d = game.division;
      const division = DIVISIONS[d]!;
      const { streamUrl } = gameDetailsSchema.parse({ streamUrl: game.streamUrl ?? null });
      const [a, b] = game.teams;
      await tx.insert(games).values({
        id: gameId,
        tournamentId: TOURNAMENT_ID,
        divisionId: id(2, d),
        teamAId: id(3, d * 10 + a),
        teamBId: id(3, d * 10 + b),
        streamUrl,
      });
      const events = demoEvents(
        {
          gameId,
          rules: division.rules,
          field: game.field,
          teams: { A: side(division, d, a), B: side(division, d, b) },
          atMs: game.atMs,
          end: game.end,
        },
        now,
      );
      const appended = await appendEvents(tx, { tournamentId: TOURNAMENT_ID, gameId }, events);
      if (!appended.ok)
        throw new Error(`The demo game ${gameId} was not stored: ${appended.reason}.`);
    }
    // For whoever is watching a game that is no longer there.
    await announce(tx, { tournamentId: TOURNAMENT_ID });
  });
  return slug;
}
