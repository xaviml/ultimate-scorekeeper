import {
  tournamentDetailsSchema,
  type Tournament,
  type TournamentDetails,
} from '@scorekeeper/contracts';
import { asc, desc, eq, getTableColumns } from 'drizzle-orm';
import { Hono } from 'hono';
import { organizesTournament, signedIn, type TournamentEnv } from './access';
import type { Database } from './db/connect';
import { tournamentOrganizers, tournaments } from './db/schema';
import { divisionRoutes } from './divisions';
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
    return c.json<Tournament>(edited!);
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
