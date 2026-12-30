import {
  divisionRulesSchema,
  parseGameEvent,
  statsConfig,
  type DivisionRules,
  type DivisionStats,
  type EventBatchAnswer,
  type TakeControlAnswer,
  type GameRegistration,
  type GameRegistrationAnswer,
} from '@scorekeeper/contracts';
import { replayGame, teamNameCase, type GameConfig } from '@scorekeeper/core';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { isDeepStrictEqual } from 'node:util';
import { UUID } from './access';
import type { Database } from './db/connect';
import { games, teams } from './db/schema';
import { announce, appendEvents, hasEvents, readEvents } from './gameEvents';

/*
 * The games of whoever holds a scorekeeper link: registering one and adding its events.
 * That the link works is for the caller to have checked.
 */

/** What a link says its games are of. */
export interface LinkScope {
  tournamentId: string;
  divisionId: string;
  /** The one game of a prepared game's link. Null for a division's link. */
  gameId: string | null;
  /** The division's, which a prepared game's link does not go by. */
  rules: DivisionRules;
  stats: DivisionStats;
}

/** Whether a game records what was chosen, no more and no less. */
function records(stats: DivisionStats, config: GameConfig): boolean {
  const expected = statsConfig(stats);
  const keys = Object.keys(expected) as (keyof typeof expected)[];
  return !config.lines.enabled && keys.every((key) => config[key] === expected[key]);
}

/** Whether a game is set up by the rules. */
const playsBy = (rules: DivisionRules, config: GameConfig): boolean =>
  isDeepStrictEqual(divisionRulesSchema.parse(config), divisionRulesSchema.parse(rules));

/** The division's rules as this game may have them: all it may change is dropping the water break. */
const droppingWater = (rules: DivisionRules, config: GameConfig): DivisionRules =>
  config.waterBreaks.enabled
    ? rules
    : { ...rules, waterBreaks: { ...rules.waterBreaks, enabled: false } };

/** Whether both teams are of the division, and called what they are called now. */
async function calledRight(
  db: Pick<Database, 'select'>,
  divisionId: string,
  chosen: Record<'A' | 'B', string>,
  config: GameConfig,
) {
  const found = await db
    .select({ id: teams.id, name: teams.name })
    .from(teams)
    .where(and(eq(teams.divisionId, divisionId), inArray(teams.id, [chosen.A, chosen.B])));
  return (['A', 'B'] as const).every((side) =>
    found.some(
      (team) =>
        team.id === chosen[side].toLowerCase() &&
        team.name === teamNameCase(config.teams[side].name),
    ),
  );
}

const isOfDivision = (link: LinkScope, gameId: string) =>
  and(
    eq(games.tournamentId, link.tournamentId),
    eq(games.divisionId, link.divisionId),
    eq(games.id, gameId),
  );

/** Whether a link says anything about this game. A prepared game's is about that one alone. */
const reaches = (link: LinkScope, gameId: string) =>
  UUID.test(gameId) && (link.gameId === null || link.gameId === gameId.toLowerCase());

/**
 * Registers a game with its first event, both or neither. From a division's link it creates
 * the game, whose id is the phone's, so asking again after an answer that was lost finds it
 * already there. From a prepared game's link it starts that game, which has to be set up as
 * prepared. `invalid` is a request that no phone of ours makes, and `removed` one for a
 * prepared game that was deleted after the link was found.
 */
export async function registerGame(
  db: Database,
  link: LinkScope,
  gameId: string,
  { scorekeeper, teams: chosen, start }: GameRegistration,
): Promise<GameRegistrationAnswer | 'invalid' | 'removed'> {
  const parsed = parseGameEvent(start);
  if (!parsed.ok) return 'invalid';
  const { event } = parsed;
  const { action } = event;
  if (action.type !== 'START_GAME' || event.order !== 1 || event.control !== 1) return 'invalid';
  if (chosen.A === chosen.B || !reaches(link, gameId)) return 'invalid';
  const { config } = action;
  const { tournamentId, divisionId } = link;
  const ref = { tournamentId, gameId };
  const changed = { ok: false, reason: 'changed' } as const;

  if (link.gameId === null) {
    if (
      !(await calledRight(db, divisionId, chosen, config)) ||
      !playsBy(droppingWater(link.rules, config), config) ||
      !records(link.stats, config)
    )
      return changed;
    return db.transaction(async (tx) => {
      await tx
        .insert(games)
        .values({
          id: gameId,
          tournamentId,
          divisionId,
          teamAId: chosen.A,
          teamBId: chosen.B,
          scorekeeper,
          seenAt: sql`now()`,
        })
        .onConflictDoNothing();
      // The id may be taken by a game this link says nothing about: one of another
      // division, or one that was prepared.
      const [own] = await tx
        .select({ prepared: games.prepared })
        .from(games)
        .where(isOfDivision(link, gameId));
      if (!own || own.prepared) return 'invalid';
      const appended = await appendEvents(tx, ref, [event]);
      // Only a game that already started with another event refuses its first one.
      return appended.ok ? { ok: true } : 'invalid';
    });
  }

  return db.transaction(async (tx) => {
    // Locked, so that of two phones starting it at once only one does.
    const [game] = await tx
      .select({ prepared: games.prepared, teamAId: games.teamAId, teamBId: games.teamBId })
      .from(games)
      .where(isOfDivision(link, gameId))
      .for('update');
    if (!game) return 'removed';
    if (!game.prepared) return 'invalid';
    const { rules, stats, field } = game.prepared;
    if (
      chosen.A.toLowerCase() !== game.teamAId ||
      chosen.B.toLowerCase() !== game.teamBId ||
      !(await calledRight(tx, divisionId, chosen, config)) ||
      !playsBy(rules, config) ||
      !records(stats, config) ||
      config.fieldNumber !== field
    )
      return changed;
    const appended = await appendEvents(tx, ref, [event]);
    if (!appended.ok)
      return appended.reason === 'orderTaken' ? { ok: false, reason: 'started' } : 'invalid';
    await tx
      .update(games)
      .set({ scorekeeper, seenAt: sql`now()` })
      .where(isOfDivision(link, gameId));
    return { ok: true };
  });
}

/** Whether the link reaches this game and it has started, which is when it can be followed. */
export async function hasStarted(db: Database, link: LinkScope, gameId: string) {
  const [own] = reaches(link, gameId)
    ? await db
        .select({ id: games.id })
        .from(games)
        .where(and(isOfDivision(link, gameId), hasEvents(db)))
    : [];
  return own !== undefined;
}

/**
 * Adds events to a game the link reaches (see `appendEvents`), once it has been registered:
 * the first event is only ever stored by `registerGame`, which checks it.
 */
export async function addEventsFromLink(
  db: Database,
  link: LinkScope,
  gameId: string,
  events: readonly unknown[],
): Promise<EventBatchAnswer> {
  if (!(await hasStarted(db, link, gameId))) return { ok: false, reason: 'noSuchGame' };
  return appendEvents(db, { tournamentId: link.tournamentId, gameId }, events);
}

/*
 * Only one phone scores a game at a time: the one that holds its control number. Whether it
 * is still there is told by `games.seen_at`, which it renews every few seconds, since no
 * server keeps anything about who is connected.
 */

/** How long after it was last heard from a phone is taken to be offline. */
export const OFFLINE_AFTER_SECONDS = 30;

/** Notes that the phone holding `control` is there. From one that has lost it, says nothing. */
export async function heardFrom(db: Database, link: LinkScope, gameId: string, control: number) {
  if (!reaches(link, gameId)) return;
  await db
    .update(games)
    .set({ seenAt: sql`now()` })
    .where(and(isOfDivision(link, gameId), eq(games.control, control)));
}

/** Whether the phone with control has been heard from lately. Null without such a game. */
export async function scorerOnline(db: Database, link: LinkScope, gameId: string) {
  if (!reaches(link, gameId)) return null;
  // On the database's clock, which every server shares.
  const [game] = await db
    .select({
      online: sql<boolean>`coalesce(
        ${games.seenAt} > now() - make_interval(secs => ${OFFLINE_AFTER_SECONDS}), false
      )`,
    })
    .from(games)
    .where(and(isOfDivision(link, gameId), hasEvents(db)));
  return game?.online ?? null;
}

/**
 * Hands a game over to whoever asks: its control number goes up, so nothing more is taken
 * from the phone that had it, and they are given the events to go on from. Null without
 * such a game. One that has finished, or that cannot be read, stays as it was.
 */
export async function takeControl(
  db: Database,
  link: LinkScope,
  gameId: string,
): Promise<TakeControlAnswer | null> {
  if (!reaches(link, gameId)) return null;
  const { tournamentId } = link;
  return db.transaction(async (tx) => {
    // The lock `appendEvents` takes: what is read here is all there is from the old phone.
    const [game] = await tx
      .select({ control: games.control, divisionId: games.divisionId })
      .from(games)
      .where(isOfDivision(link, gameId))
      .for('update');
    if (!game) return null;
    const events = await readEvents(tx, { tournamentId, gameId });
    if (events.length === 0) return null;
    let finished: boolean;
    try {
      finished = replayGame(gameId, events).state.status === 'finished';
    } catch {
      return { ok: false, reason: 'unreadable' };
    }
    if (finished) return { ok: false, reason: 'finished' };
    const control = game.control + 1;
    await tx
      .update(games)
      .set({ control, seenAt: sql`now()` })
      .where(isOfDivision(link, gameId));
    await announce(tx, { tournamentId, gameId });
    return { ok: true, control, divisionId: game.divisionId, events };
  });
}
