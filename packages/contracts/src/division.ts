import { z } from 'zod';
import { divisionRulesSchema } from './gameRules';
import { DIVISION_NAME_MAX } from './tournamentLimits';

/** A half that is played, in a game with a target, has to come before the game ends. */
const halfBeforeTheEnd = divisionRulesSchema.refine(
  (r) => !r.halfTimeEnabled || !r.winConditionsEnabled || r.halfScore < r.targetScore,
  { path: ['halfScore'] },
);

/** What an organizer writes about a division: the body of adding one and of editing it. */
export const divisionDetailsSchema = z.object({
  name: z.string().trim().min(1).max(DIVISION_NAME_MAX),
  rules: halfBeforeTheEnd,
});

export type DivisionDetails = z.infer<typeof divisionDetailsSchema>;

/**
 * A division of a tournament, as the API answers it to its organizers. Not to be
 * confused with core's `Division`, which is its category (open, women or mixed).
 */
export const tournamentDivisionSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  rules: divisionRulesSchema,
});

export type TournamentDivision = z.infer<typeof tournamentDivisionSchema>;

/**
 * What would be lost with a division: the body of the 409 that answers removing one that
 * has something in it, until the request says how many played games it accepts losing
 * (`?games=`).
 */
export const divisionContentsSchema = z.object({
  /** Those with at least one event stored. */
  games: z.int().min(0),
  teams: z.int().min(0),
});

export type DivisionContents = z.infer<typeof divisionContentsSchema>;
