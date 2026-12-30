import { parseGameEvent } from '@scorekeeper/contracts';
import type { GameEvent } from '@scorekeeper/core';
import { and, asc, eq, exists, gte, inArray, lte, max, sql } from 'drizzle-orm';
import type { Database } from './db/connect';
import { gameEvents, games } from './db/schema';

/**
 * Where the games' events are stored. An event is added once and never changed, and a
 * game's are numbered from 1 without gaps. Nothing here says who may ask: that is for
 * whoever calls, which also names the tournament the game has to be of.
 */

/** Where changes to games are announced (see liveEvents.ts). */
export const EVENTS_CHANNEL = 'game_events';

/** A condition on `games`: the game has an event stored, so it has started. */
export const hasEvents = (db: Pick<Database, 'select'>) =>
  exists(db.select().from(gameEvents).where(eq(gameEvents.gameId, games.id)));

/**
 * Tells whoever is watching to read again: the tournament's games and, if it is named,
 * that game. Anything that adds, changes or removes a game or its events has to call it,
 * in the same transaction: Postgres delivers it on commit, and not if there is none.
 */
export async function announce(
  db: Pick<Database, 'execute'>,
  { tournamentId, gameId = '' }: { tournamentId: string; gameId?: string },
): Promise<void> {
  const ids = `${tournamentId}/${gameId}`.toLowerCase();
  await db.execute(sql`select pg_notify(${EVENTS_CHANNEL}, ${ids})`);
}

export interface GameRef {
  readonly tournamentId: string;
  readonly gameId: string;
}

/** Why nothing was stored. */
export type Refusal =
  /** No such game in that tournament. */
  | { reason: 'noSuchGame' }
  /** An event of the batch is not one: see `parseGameEvent`. */
  | { reason: 'malformed' | 'newerVersion' }
  /** A new event carries a control number other than the game's, which is `control`. */
  | { reason: 'wrongControl'; control: number }
  /** Events are missing before the first new one: they have to be sent from `missingFrom`. */
  | { reason: 'gap'; missingFrom: number }
  /** Another event is already in that place. */
  | { reason: 'orderTaken'; order: number };

/** `last` is the order of the game's latest event, 0 if it has none. */
export type Appended = { ok: true; last: number } | ({ ok: false } & Refusal);

const refused = (refusal: Refusal): Appended => ({ ok: false, ...refusal });

/**
 * Adds to a game the events it does not have yet, all of them or, when one cannot be
 * added, none. One whose id is already stored is left as it was, so sending again what
 * may not have arrived is safe, whatever has happened to the control since.
 */
export async function appendEvents(
  db: Database,
  { tournamentId, gameId }: GameRef,
  input: readonly unknown[],
): Promise<Appended> {
  const events: GameEvent[] = [];
  for (const one of input) {
    const parsed = parseGameEvent(one);
    if (!parsed.ok) return refused({ reason: parsed.reason });
    events.push(parsed.event);
  }
  events.sort((a, b) => a.order - b.order);

  return db.transaction(async (tx) => {
    // The lock makes appends to a game, and changes of its control, take turns: what is
    // read below stays true until this transaction ends, whichever server runs the rest.
    const [game] = await tx
      .select({ control: games.control })
      .from(games)
      .where(and(eq(games.tournamentId, tournamentId), eq(games.id, gameId)))
      .for('update');
    if (!game) return refused({ reason: 'noSuchGame' });

    const [{ stored }] = await tx
      .select({ stored: max(gameEvents.order) })
      .from(gameEvents)
      .where(eq(gameEvents.gameId, gameId));
    const known = await tx
      .select({ id: gameEvents.id })
      .from(gameEvents)
      .where(
        and(
          eq(gameEvents.gameId, gameId),
          inArray(
            gameEvents.id,
            events.map((event) => event.id),
          ),
        ),
      );
    const ids = new Set(known.map((row) => row.id));

    let last = stored ?? 0;
    const added: (typeof gameEvents.$inferInsert)[] = [];
    for (const { v, id, order, atMs, control, rules, action } of events) {
      if (ids.has(id)) continue;
      if (control !== game.control)
        return refused({ reason: 'wrongControl', control: game.control });
      if (order <= last) return refused({ reason: 'orderTaken', order });
      if (order > last + 1) return refused({ reason: 'gap', missingFrom: last + 1 });
      ids.add(id);
      last = order;
      added.push({ tournamentId, gameId, order, id, format: v, rules, control, atMs, action });
    }
    if (added.length > 0) {
      await tx.insert(gameEvents).values(added);
      await announce(tx, { tournamentId, gameId });
    }
    return { ok: true, last };
  });
}

/**
 * A game's events from the order `from` on, up to `to` if it is given, in order, as `receiveEvents` and
 * `replayGame` take them. None for a game that is not of that tournament.
 */
export async function readEvents(
  db: Database,
  { tournamentId, gameId }: GameRef,
  from = 1,
  to?: number,
): Promise<GameEvent[]> {
  const rows = await db
    .select()
    .from(gameEvents)
    .where(
      and(
        eq(gameEvents.tournamentId, tournamentId),
        eq(gameEvents.gameId, gameId),
        gte(gameEvents.order, from),
        to === undefined ? undefined : lte(gameEvents.order, to),
      ),
    )
    .orderBy(asc(gameEvents.order));
  return rows.map(({ format, id, order, atMs, control, rules, action }) => ({
    v: format,
    id,
    order,
    atMs,
    control,
    rules,
    action,
  }));
}
