import { z } from 'zod';
import { divisionStatsSchema } from './division';
import { divisionRulesSchema } from './gameRules';
import { tournamentTeamSchema } from './team';
import { SCOREKEEPER_NAME_MAX } from './tournamentLimits';

/** A division and the link its scorekeepers get in with, as its organizers see them. */
export const divisionLinkSchema = z.object({
  division: z.object({ id: z.uuid(), name: z.string() }),
  /**
   * Null when no link of the division works. `token` is null for a link that works but
   * cannot be shown again, since the server's secret has changed since it was made.
   */
  link: z.object({ token: z.string().nullable() }).nullable(),
});

export type DivisionLink = z.infer<typeof divisionLinkSchema>;

/** What a scorekeeper link says to whoever opens it. */
export const scorekeeperEntrySchema = z.object({
  tournament: z.string(),
  /** The tournament's, whose public page shows the games started here. */
  slug: z.string(),
  division: z.string(),
  /** A revoked link gets nobody in. */
  revoked: z.boolean(),
  /**
   * The one game the link is for, prepared by the organizers. Null for a division's link,
   * and for a revoked one. `setup` then has that game's rules and statistics, and its two
   * teams, team A first, or fewer if one has been removed.
   */
  game: z.object({ id: z.uuid(), field: z.string(), started: z.boolean() }).nullable(),
  /** What a game is set up with. Null for a revoked link. */
  setup: z
    .object({
      divisionId: z.uuid(),
      rules: divisionRulesSchema,
      stats: divisionStatsSchema,
      /**
       * By name. A team's colour is where its games start from. The rosters are empty
       * unless the statistics name players.
       */
      teams: z.array(tournamentTeamSchema),
    })
    .nullable(),
});

export type ScorekeeperEntry = z.infer<typeof scorekeeperEntrySchema>;

/** The body of registering a game, which a scorekeeper starts from a link. */
export const gameRegistrationSchema = z.object({
  /** Only for the tournament's organizers. */
  scorekeeper: z.string().trim().min(1).max(SCOREKEEPER_NAME_MAX),
  teams: z.object({ A: z.uuid(), B: z.uuid() }),
  /** The game's first event, `START_GAME`, read with `parseGameEvent`. */
  start: z.unknown(),
});

export type GameRegistration = z.input<typeof gameRegistrationSchema>;

/**
 * What the server made of it. `changed` is a game that no longer matches what the link
 * said (rules, statistics, teams or, for a prepared game, field), so it has to be asked for
 * again. `started` is a prepared game that another phone has started.
 */
export type GameRegistrationAnswer = { ok: true } | { ok: false; reason: 'changed' | 'started' };
