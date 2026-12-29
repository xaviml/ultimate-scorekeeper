import type { GameListing, OrganizerGame } from '@scorekeeper/contracts';
import {
  emptyReplay,
  gameSummary,
  receiveEvents,
  withTeamNames,
  type GameReplay,
  type GameSummary,
} from '@scorekeeper/core';
import { asc, eq, sql } from 'drizzle-orm';
import type { Database } from './db/connect';
import { divisions, gameEvents, games } from './db/schema';
import { readEvents } from './gameEvents';
import { isTeamA, isTeamB, nameColumns, teamA, teamB, teamNames } from './teamNames';

/**
 * A game of the list. What only its organizers may see is kept apart from `listing`, so
 * that nobody else is ever sent it by accident.
 */
export interface ListedGame {
  readonly listing: GameListing;
  readonly scorekeeper: string | null;
  readonly prepared: OrganizerGame['prepared'];
  /** Prepared and not started, so it is none of the public's business yet. */
  readonly waiting: boolean;
}

export const forOrganizers = ({ listing, scorekeeper, prepared }: ListedGame): OrganizerGame => ({
  ...listing,
  scorekeeper,
  prepared,
});

export const forPublic = ({ listing, waiting }: ListedGame): GameListing | null =>
  waiting ? null : listing;

/** What has been read of a game so far. */
interface Read {
  /** The order of the last event read, whether or not it was understood. */
  readonly last: number;
  readonly replay: GameReplay;
  readonly summary: GameSummary | null;
  readonly readable: boolean;
}

/**
 * `read` with the events after it, up to one that cannot be read: a game that goes wrong
 * is shown as far as it goes, and never takes the list with it.
 */
async function readOn(db: Database, tournamentId: string, gameId: string, read: Read) {
  const events = await readEvents(db, { tournamentId, gameId }, read.replay.events.length + 1);
  let { replay } = read;
  let readable = true;
  try {
    for (const event of events) {
      const { confirmed, missingFrom, newerVersion } = receiveEvents(replay, [event]);
      readable = missingFrom === null && !newerVersion;
      if (!readable) break;
      replay = confirmed;
    }
  } catch (error) {
    console.error(`Game ${gameId} cannot be read.`, error);
    readable = false;
  }
  const last = events.at(-1)?.order ?? read.last;
  return { last, replay, summary: gameSummary(replay.state), readable };
}

/**
 * A tournament's games, worked out from their events. Each `read` gives them all, and one
 * after the first only takes from the database the events there are since. It keeps the
 * games in memory, so it is to be let go once nobody is watching.
 */
export function gameList(db: Database, tournamentId: string) {
  let known = new Map<string, Read>();

  return {
    async read(): Promise<ListedGame[]> {
      const rows = await db
        .select({
          id: games.id,
          division: { id: divisions.id, name: divisions.name },
          scorekeeper: games.scorekeeper,
          streamUrl: games.streamUrl,
          prepared: games.prepared,
          ...nameColumns,
          last: sql<number>`coalesce((
            select max(${gameEvents.order}) from ${gameEvents}
            where ${gameEvents.gameId} = ${games.id}
          ), 0)`.mapWith(Number),
        })
        .from(games)
        .innerJoin(divisions, eq(divisions.id, games.divisionId))
        .leftJoin(teamA, isTeamA)
        .leftJoin(teamB, isTeamB)
        .where(eq(games.tournamentId, tournamentId))
        .orderBy(asc(divisions.name), asc(divisions.id), asc(games.id));

      const current = new Map<string, Read>();
      const list: ListedGame[] = [];
      for (const { id, division, scorekeeper, streamUrl, prepared, last, ...names } of rows) {
        let read = known.get(id) ?? {
          last: 0,
          replay: emptyReplay(id),
          summary: null,
          readable: true,
        };
        if (last > read.last) read = await readOn(db, tournamentId, id, read);
        current.set(id, read);
        const { readable } = read;
        const summary = read.summary && {
          ...read.summary,
          teams: withTeamNames(read.summary.teams, teamNames(names)),
        };
        const over = readable && summary !== null && summary.status !== 'inProgress';
        const lastEvent = over ? read.last : null;
        const listing = { id, division, summary, readable, lastEvent, streamUrl };
        list.push({
          listing,
          scorekeeper,
          prepared: prepared && { field: prepared.field, teams: teamNames(names) },
          waiting: prepared !== null && last === 0,
        });
      }
      known = current;
      return list;
    },
  };
}
