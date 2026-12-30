import {
  tournamentDetailsSchema,
  type Tournament,
  type TournamentDetails,
} from '@scorekeeper/contracts';
import { asc, desc, eq, getTableColumns, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { organizesTournament, signedIn, type TournamentEnv } from './access';
import type { Database } from './db/connect';
import { databaseError } from './db/errors';
import { gameEvents, games, tournamentOrganizers, tournaments } from './db/schema';
import { divisionRoutes } from './divisions';
import { announce } from './gameEvents';
import { gameRoutes } from './games';
import { jsonBody } from './jsonBody';
import type { SendInvitation } from './invitationEmail';
import type { LiveEvents } from './liveEvents';
import { organizerRoutes } from './organizers';
import { linkRoutes } from './scorekeeperLinks';
import type { SignIn } from './signIn';
import { slugOf, withRandomEnding } from './slug';

const details = jsonBody(tournamentDetailsSchema);

/**
 * An organizer's tournaments. Whatever hangs from `/:tournamentId` is already only for
 * that tournament's organizers.
 */
export function tournamentRoutes(
  db: Database,
  signIn: SignIn,
  sendInvitation: SendInvitation,
  live: LiveEvents,
  linkSecret: string,
) {
  const routes = new Hono<TournamentEnv>();

  routes.use(signedIn(signIn));
  routes.use('/:tournamentId/*', organizesTournament(db));

  routes.get('/', async (c) => {
    const own = await db
      .select(getTableColumns(tournaments))
      .from(tournaments)
      .innerJoin(tournamentOrganizers, eq(tournamentOrganizers.tournamentId, tournaments.id))
      .where(eq(tournamentOrganizers.userId, c.var.organizer.id))
      .orderBy(desc(tournaments.startsOn), asc(tournaments.name), asc(tournaments.id));
    return c.json<Tournament[]>(own);
  });

  routes.post('/', details, async (c) =>
    c.json<Tournament>(await createTournament(db, c.var.organizer.id, c.req.valid('json')), 201),
  );

  routes.get('/:tournamentId', (c) => c.json<Tournament>(c.var.tournament));

  routes.put('/:tournamentId', details, async (c) => {
    const [edited] = await db
      .update(tournaments)
      .set(c.req.valid('json'))
      .where(eq(tournaments.id, c.var.tournament.id))
      .returning();
    // Another organizer may have deleted it since it was found.
    return edited ? c.json<Tournament>(edited) : c.body(null, 404);
  });

  routes.delete('/:tournamentId', async (c) => {
    const outcome = await removeTournament(db, c.var.tournament.id);
    if (outcome === 'notFound') return c.body(null, 404);
    return c.body(null, outcome === 'hasGames' ? 409 : 204);
  });

  routes.route('/:tournamentId/divisions', divisionRoutes(db));
  routes.route('/:tournamentId/games', gameRoutes(db, live, linkSecret));
  routes.route('/:tournamentId/links', linkRoutes(db, linkSecret));
  routes.route('/:tournamentId', organizerRoutes(db, sendInvitation));

  return routes;
}

/** Stores a tournament together with its first organizer, under a slug nobody else has. */
function createTournament(db: Database, userId: string, details: TournamentDetails) {
  return db.transaction(async (tx) => {
    const base = slugOf(details.name);
    let slug = base;
    for (;;) {
      const [created] = await tx
        .insert(tournaments)
        .values({ ...details, slug })
        .onConflictDoNothing({ target: tournaments.slug })
        .returning();
      if (created) {
        await tx.insert(tournamentOrganizers).values({ tournamentId: created.id, userId });
        return created;
      }
      slug = withRandomEnding(base);
    }
  });
}

/** How many times deleting a tournament is tried while others are writing in it. */
const REMOVE_ATTEMPTS = 10;

/**
 * Deletes a tournament with everything in it, unless one of its games has an event stored:
 * what has been played stays.
 *
 * Whoever writes in a tournament holds a row of it (a game, a division, a team) and then
 * needs the tournament's, for the foreign key. This goes the other way, so it never waits
 * for those rows while it holds the tournament's: it lets go of everything and starts again.
 */
async function removeTournament(db: Database, tournamentId: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await tryToRemove(db, tournamentId);
    } catch (error) {
      if (databaseError(error).code !== LOCK_NOT_AVAILABLE || attempt === REMOVE_ATTEMPTS)
        throw error;
    }
  }
}

/** Postgres's code for a lock that was not given within `lock_timeout`. */
const LOCK_NOT_AVAILABLE = '55P03';

const tryToRemove = (db: Database, tournamentId: string) =>
  db.transaction(async (tx) => {
    const addressed = eq(tournaments.id, tournamentId);
    // Until the end of the transaction nothing can be added to the tournament, neither a
    // game nor an event, so what is read holds.
    const [found] = await tx
      .select({ id: tournaments.id })
      .from(tournaments)
      .where(addressed)
      .for('update');
    if (!found) return 'notFound';
    const [played] = await tx
      .select({ id: gameEvents.gameId })
      .from(gameEvents)
      .where(eq(gameEvents.tournamentId, tournamentId))
      .limit(1);
    if (played) return 'hasGames';

    const going = await tx
      .select({ id: games.id })
      .from(games)
      .where(eq(games.tournamentId, tournamentId));
    // Well under the second after which Postgres looks for a deadlock and fails one of the two.
    await tx.execute(sql`set local lock_timeout = '200ms'`);
    await tx.delete(tournaments).where(addressed);
    // Its lists of games, and then whoever has one of those open.
    await announce(tx, { tournamentId });
    for (const { id: gameId } of going) await announce(tx, { tournamentId, gameId });
    return 'removed';
  });
