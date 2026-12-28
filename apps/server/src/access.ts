import type { Tournament } from '@scorekeeper/contracts';
import { and, eq, getTableColumns } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import type { Database } from './db/connect';
import { divisions, tournamentOrganizers, tournaments } from './db/schema';
import type { Organizer, SignIn } from './signIn';

/*
 * Who may do what, for every route that is only for organizers. A route reached through
 * these finds in its context who asks and the tournament it is about, and filters its
 * queries by that tournament's id.
 */

export interface OrganizerEnv {
  Variables: { organizer: Organizer };
}

export interface TournamentEnv {
  Variables: { organizer: Organizer; tournament: Tournament };
}

export interface DivisionEnv {
  Variables: TournamentEnv['Variables'] & { divisionId: string };
}

export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Lets through only whoever is signed in. */
export const signedIn = (signIn: SignIn) =>
  createMiddleware<OrganizerEnv>(async (c, next) => {
    const organizer = await signIn.organizerOf(c.req.raw);
    if (!organizer) return c.body(null, 401);
    c.set('organizer', organizer);
    await next();
  });

/**
 * Lets through only the organizers of the tournament in the address (`:tournamentId`).
 * Anyone else gets what a tournament that does not exist answers, so that nobody learns
 * which ones do. It goes after `signedIn`.
 */
export const organizesTournament = (db: Database) =>
  createMiddleware<TournamentEnv, '/:tournamentId'>(async (c, next) => {
    const id = c.req.param('tournamentId');
    const [tournament] = UUID.test(id)
      ? await db
          .select(getTableColumns(tournaments))
          .from(tournaments)
          .innerJoin(tournamentOrganizers, eq(tournamentOrganizers.tournamentId, tournaments.id))
          .where(and(eq(tournaments.id, id), eq(tournamentOrganizers.userId, c.var.organizer.id)))
      : [];
    if (!tournament) return c.body(null, 404);
    c.set('tournament', tournament);
    await next();
  });

/**
 * Lets through only the divisions (`:divisionId`) of the tournament in the address: one
 * of another tournament answers like one that does not exist. It goes after
 * `organizesTournament`.
 */
export const divisionOfTournament = (db: Database) =>
  createMiddleware<DivisionEnv, '/:divisionId'>(async (c, next) => {
    const id = c.req.param('divisionId');
    const [division] = UUID.test(id)
      ? await db
          .select({ id: divisions.id })
          .from(divisions)
          .where(and(eq(divisions.tournamentId, c.var.tournament.id), eq(divisions.id, id)))
      : [];
    if (!division) return c.body(null, 404);
    c.set('divisionId', division.id);
    await next();
  });
