import {
  invitationRequestSchema,
  type InvitationSent,
  type ReceivedInvitation,
  type Tournament,
  type TournamentTeam,
} from '@scorekeeper/contracts';
import { and, asc, eq, getTableColumns, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { validator } from 'hono/validator';
import { isUuid, signedIn, type OrganizerEnv, type TournamentEnv } from './access';
import type { Database } from './db/connect';
import {
  rateLimits,
  tournamentInvitations,
  tournamentOrganizers,
  tournaments,
  users,
} from './db/schema';
import type { SendInvitation } from './invitationEmail';
import type { SignIn } from './signIn';

/** How many invitations an organizer may send in an hour, so nobody is flooded with them. */
export const INVITATIONS_PER_HOUR = 20;

const request = validator('json', (body, c) => {
  const { data, error } = invitationRequestSchema.safeParse(body);
  return data ?? c.json({ issues: error!.issues }, 400);
});

/**
 * A tournament's organizers and invitations. It is mounted under
 * `/:tournamentId`, where only that tournament's organizers get to.
 */
export function organizerRoutes(db: Database, sendInvitation: SendInvitation) {
  const routes = new Hono<TournamentEnv>();

  const teamOf = async (tournamentId: string, asking: string): Promise<TournamentTeam> => {
    const organizers = await db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(tournamentOrganizers)
      .innerJoin(users, eq(users.id, tournamentOrganizers.userId))
      .where(eq(tournamentOrganizers.tournamentId, tournamentId))
      .orderBy(asc(users.email));
    const invitations = await db
      .select({ id: tournamentInvitations.id, email: tournamentInvitations.email })
      .from(tournamentInvitations)
      .where(eq(tournamentInvitations.tournamentId, tournamentId))
      .orderBy(asc(tournamentInvitations.email));
    return {
      organizers: organizers.map((each) => ({ ...each, you: each.id === asking })),
      invitations,
    };
  };

  routes.get('/organizers', async (c) =>
    c.json<TournamentTeam>(await teamOf(c.var.tournament.id, c.var.organizer.id)),
  );

  // Inviting an address again sends its email again.
  routes.post('/invitations', request, async (c) => {
    const { id: tournamentId, name } = c.var.tournament;
    const { email, language } = c.req.valid('json');
    const team = await teamOf(tournamentId, c.var.organizer.id);
    if (team.organizers.some((each) => each.email.toLowerCase() === email))
      return c.body(null, 409);
    if (!(await mayInvite(db, c.var.organizer.id))) return c.body(null, 429);

    await db.insert(tournamentInvitations).values({ tournamentId, email }).onConflictDoNothing();
    const emailSent = await sendInvitation({
      to: email,
      from: team.organizers.find((each) => each.you)!.email,
      tournament: name,
      language,
    });
    const now = await teamOf(tournamentId, c.var.organizer.id);
    return c.json<InvitationSent>({ ...now, emailSent });
  });

  routes.delete('/invitations/:invitationId', async (c) => {
    const id = c.req.param('invitationId');
    const { id: tournamentId } = c.var.tournament;
    const cancelled = isUuid(id)
      ? await db
          .delete(tournamentInvitations)
          .where(
            and(
              eq(tournamentInvitations.id, id),
              eq(tournamentInvitations.tournamentId, tournamentId),
            ),
          )
          .returning()
      : [];
    if (!cancelled.length) return c.body(null, 404);
    return c.json<TournamentTeam>(await teamOf(tournamentId, c.var.organizer.id));
  });

  // Organizers remove each other, never themselves, so one is always left.
  routes.delete('/organizers/:userId', async (c) => {
    const userId = c.req.param('userId');
    const asking = c.var.organizer.id;
    const { id: tournamentId } = c.var.tournament;
    if (userId === asking) return c.body(null, 409);
    if (!isUuid(userId) || !(await removeOrganizer(db, tournamentId, asking, userId)))
      return c.body(null, 404);
    return c.json<TournamentTeam>(await teamOf(tournamentId, asking));
  });

  return routes;
}

/**
 * Removes an organizer on behalf of another, and says whether it did. One removal at a
 * time for each tournament: two organizers removing each other at once would otherwise
 * leave it with none.
 */
function removeOrganizer(db: Database, tournamentId: string, asking: string, userId: string) {
  const organizer = (id: string) =>
    and(eq(tournamentOrganizers.tournamentId, tournamentId), eq(tournamentOrganizers.userId, id));

  return db.transaction(async (tx) => {
    await tx.select().from(tournaments).where(eq(tournaments.id, tournamentId)).for('update');
    const [stillOne] = await tx.select().from(tournamentOrganizers).where(organizer(asking));
    if (!stillOne) return false;
    const removed = await tx.delete(tournamentOrganizers).where(organizer(userId)).returning();
    return removed.length > 0;
  });
}

/**
 * Counts an invitation against the organizer's hour, and says whether it fits. The count
 * is kept with sign-in's, under a key of its own.
 */
async function mayInvite(db: Database, userId: string) {
  const now = Date.now();
  const expired = sql`${rateLimits.lastRequest} <= ${now - 3_600_000}`;
  const [{ count } = { count: 0 }] = await db
    .insert(rateLimits)
    .values({ key: `invitations:${userId}`, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      // `lastRequest` is when the hour being counted started.
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        lastRequest: sql`case when ${expired} then ${now} else ${rateLimits.lastRequest} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return count <= INVITATIONS_PER_HOUR;
}

/**
 * The invitations waiting for whoever is signed in, which are those for their email.
 * Both ways of signing in prove it is theirs.
 */
export function invitationRoutes(db: Database, signIn: SignIn) {
  const routes = new Hono<OrganizerEnv>();

  routes.use(signedIn(signIn));

  const mine = (userId: string) =>
    and(
      eq(users.id, userId),
      eq(users.emailVerified, true),
      eq(tournamentInvitations.email, sql`lower(${users.email})`),
    );

  routes.get('/', async (c) => {
    const rows = await db
      .select({
        id: tournamentInvitations.id,
        tournament: {
          name: tournaments.name,
          startsOn: tournaments.startsOn,
          endsOn: tournaments.endsOn,
          venue: tournaments.venue,
        },
      })
      .from(tournamentInvitations)
      .innerJoin(users, mine(c.var.organizer.id))
      .innerJoin(tournaments, eq(tournaments.id, tournamentInvitations.tournamentId))
      .orderBy(asc(tournaments.startsOn), asc(tournaments.name));
    return c.json<ReceivedInvitation[]>(rows);
  });

  routes.post('/:invitationId/accept', async (c) => {
    const id = c.req.param('invitationId');
    const userId = c.var.organizer.id;
    const accepted = isUuid(id)
      ? await db.transaction(async (tx) => {
          const [invitation] = await tx
            .select({ tournamentId: tournamentInvitations.tournamentId })
            .from(tournamentInvitations)
            .innerJoin(users, mine(userId))
            .where(eq(tournamentInvitations.id, id));
          if (!invitation) return null;
          const { tournamentId } = invitation;
          // Nothing comes back if it has been cancelled meanwhile.
          const taken = await tx
            .delete(tournamentInvitations)
            .where(
              and(
                eq(tournamentInvitations.id, id),
                eq(tournamentInvitations.tournamentId, tournamentId),
              ),
            )
            .returning();
          if (!taken.length) return null;
          await tx
            .insert(tournamentOrganizers)
            .values({ tournamentId, userId })
            .onConflictDoNothing();
          const [tournament] = await tx
            .select(getTableColumns(tournaments))
            .from(tournaments)
            .where(eq(tournaments.id, tournamentId));
          return tournament!;
        })
      : null;
    return accepted ? c.json<Tournament>(accepted) : c.body(null, 404);
  });

  return routes;
}
