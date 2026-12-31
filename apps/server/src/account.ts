import type { AccountRemoval } from '@scorekeeper/contracts';
import { and, asc, eq, inArray, ne, notExists, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { Hono } from 'hono';
import { signedIn, type OrganizerEnv } from './access';
import type { Database } from './db/connect';
import {
  tournamentInvitations,
  tournamentOrganizers,
  tournaments,
  users,
  verifications,
} from './db/schema';
import type { SignIn } from './signIn';

/** The account of whoever is signed in. No address names one, so nobody reaches another's. */
export function accountRoutes(db: Database, signIn: SignIn) {
  const routes = new Hono<OrganizerEnv>();

  routes.use(signedIn(signIn));

  routes.delete('/', async (c) =>
    c.json<AccountRemoval>(await removeAccount(db, c.var.organizer.id)),
  );

  return routes;
}

/**
 * Deletes an organizer's account, unless a tournament would be left without organizers.
 * Better Auth's own deletion does not fit: its check runs before its transaction, and it
 * wants a session opened that same day.
 *
 * It locks the account, so that no tournament is added to it meanwhile (created or
 * accepted), and then its tournaments, always in the same order, so that whoever else is
 * leaving one of them, or being removed from it, takes turns with this.
 */
function removeAccount(db: Database, userId: string) {
  return db.transaction(async (tx): Promise<AccountRemoval> => {
    const [account] = await tx.select().from(users).where(eq(users.id, userId)).for('update');
    // Deleted from another device a moment ago.
    if (!account) return { ok: true };

    const own = tx
      .select({ id: tournamentOrganizers.tournamentId })
      .from(tournamentOrganizers)
      .where(eq(tournamentOrganizers.userId, userId));
    // Enough to take turns with whoever removes organizers, without holding back the games.
    await tx
      .select({ id: tournaments.id })
      .from(tournaments)
      .where(inArray(tournaments.id, own))
      .orderBy(asc(tournaments.id))
      .for('no key update');

    // Read only now, when nobody can leave them until this ends.
    const others = alias(tournamentOrganizers, 'others');
    const left = await tx
      .select({ id: tournaments.id, name: tournaments.name })
      .from(tournaments)
      .where(
        and(
          inArray(tournaments.id, own),
          notExists(
            tx
              .select()
              .from(others)
              .where(and(eq(others.tournamentId, tournaments.id), ne(others.userId, userId))),
          ),
        ),
      )
      .orderBy(asc(tournaments.name), asc(tournaments.id));
    if (left.length) return { ok: false, tournaments: left };

    // What has the address and not the account: invitations not accepted, and links to sign
    // in not opened, which would create the account again.
    const email = account.email.toLowerCase();
    if (account.emailVerified)
      await tx.delete(tournamentInvitations).where(eq(tournamentInvitations.email, email));
    await tx
      .delete(verifications)
      .where(sql`strpos(lower(${verifications.value}), ${JSON.stringify(email)}) > 0`);
    // Its sessions, its Google account and its place in each tournament go with it.
    await tx.delete(users).where(eq(users.id, userId));
    return { ok: true };
  });
}
