import {
  divisionRulesSchema,
  parseGameEvent,
  statsConfig,
  type DivisionRules,
  type DivisionStats,
  type EventBatchAnswer,
  type GameRegistration,
  type GameRegistrationAnswer,
} from '@scorekeeper/contracts';
import { teamNameCase, type GameConfig } from '@scorekeeper/core';
import { and, eq, inArray } from 'drizzle-orm';
import { isDeepStrictEqual } from 'node:util';
import { UUID } from './access';
import type { Database } from './db/connect';
import { games, teams } from './db/schema';
import { appendEvents } from './gameEvents';

/*
 * The games of whoever holds a division's scorekeeper link: registering one and adding
 * its events. That the link works is for the caller to have checked.
 */

/** What a link says its games are of. */
export interface LinkDivision {
  tournamentId: string;
  divisionId: string;
  rules: DivisionRules;
  stats: DivisionStats;
}

/** Whether a game records what the division says, no more and no less. */
function records(stats: DivisionStats, config: GameConfig): boolean {
  const expected = statsConfig(stats);
  const keys = Object.keys(expected) as (keyof typeof expected)[];
  return !config.lines.enabled && keys.every((key) => config[key] === expected[key]);
}

/** Whether a game is set up by the division's rules. All it may change is dropping the water break. */
function playsBy(rules: DivisionRules, config: GameConfig): boolean {
  const expected = divisionRulesSchema.parse(rules);
  if (!config.waterBreaks.enabled) expected.waterBreaks.enabled = false;
  return isDeepStrictEqual(divisionRulesSchema.parse(config), expected);
}

const isOfDivision = (link: LinkDivision, gameId: string) =>
  and(
    eq(games.tournamentId, link.tournamentId),
    eq(games.divisionId, link.divisionId),
    eq(games.id, gameId),
  );

/**
 * Creates a game with its first event, both or neither. The id is the phone's, so asking
 * again after an answer that was lost finds the game already there. `invalid` is a request
 * that no phone of ours makes.
 */
export async function registerGame(
  db: Database,
  link: LinkDivision,
  gameId: string,
  { scorekeeper, teams: chosen, start }: GameRegistration,
): Promise<GameRegistrationAnswer | 'invalid'> {
  const parsed = parseGameEvent(start);
  if (!parsed.ok) return 'invalid';
  const { event } = parsed;
  const { action } = event;
  if (action.type !== 'START_GAME' || event.order !== 1 || event.control !== 1) return 'invalid';
  if (chosen.A === chosen.B) return 'invalid';

  const found = await db
    .select({ id: teams.id, name: teams.name })
    .from(teams)
    .where(and(eq(teams.divisionId, link.divisionId), inArray(teams.id, [chosen.A, chosen.B])));
  const isCalled = (side: 'A' | 'B') =>
    found.some(
      (team) =>
        team.id === chosen[side].toLowerCase() &&
        team.name === teamNameCase(action.config.teams[side].name),
    );
  const { config } = action;
  if (!isCalled('A') || !isCalled('B') || !playsBy(link.rules, config))
    return { ok: false, reason: 'changed' };
  if (!records(link.stats, config)) return { ok: false, reason: 'changed' };

  return db.transaction(async (tx) => {
    const { tournamentId, divisionId } = link;
    await tx
      .insert(games)
      .values({
        id: gameId,
        tournamentId,
        divisionId,
        teamAId: chosen.A,
        teamBId: chosen.B,
        scorekeeper,
      })
      .onConflictDoNothing();
    // The id may be taken by a game of another division, which this link says nothing about.
    const [own] = await tx.select({ id: games.id }).from(games).where(isOfDivision(link, gameId));
    if (!own) return 'invalid';
    const appended = await appendEvents(tx, { tournamentId, gameId }, [event]);
    // Only a game that already started with another event refuses its first one.
    return appended.ok ? { ok: true } : 'invalid';
  });
}

/** Adds events to a game of the link's division (see `appendEvents`). */
export async function addEventsFromLink(
  db: Database,
  link: LinkDivision,
  gameId: string,
  events: readonly unknown[],
): Promise<EventBatchAnswer> {
  const [own] = UUID.test(gameId)
    ? await db.select({ id: games.id }).from(games).where(isOfDivision(link, gameId))
    : [];
  if (!own) return { ok: false, reason: 'noSuchGame' };
  return appendEvents(db, { tournamentId: link.tournamentId, gameId }, events);
}
