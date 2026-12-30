import { z } from 'zod';
import { divisionRulesSchema } from './gameRules';
import { DIVISION_NAME_MAX } from './tournamentLimits';

/** A half that is played, in a game with a target, has to come before the game ends. */
export const halfBeforeTheEnd = divisionRulesSchema.refine(
  (r) => !r.halfTimeEnabled || !r.winConditionsEnabled || r.halfScore < r.targetScore,
  { path: ['halfScore'] },
);

/**
 * What a division's games record besides the score, which its organizers choose and
 * scorekeepers cannot change. `turnoverPlayers` (who lost the disc and who got the D)
 * and `passes` only count with `turnovers`. There are no lines in tournament games.
 */
export const divisionStatsSchema = z.object({
  /** Who scored and who assisted. */
  goals: z.boolean(),
  turnovers: z.boolean(),
  turnoverPlayers: z.boolean(),
  passes: z.boolean(),
});

export type DivisionStats = z.infer<typeof divisionStatsSchema>;

/** What an organizer writes about a division: the body of adding one and of editing it. */
export const divisionDetailsSchema = z.object({
  name: z.string().trim().min(1).max(DIVISION_NAME_MAX),
  rules: halfBeforeTheEnd,
  stats: divisionStatsSchema,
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
  stats: divisionStatsSchema,
});

export type TournamentDivision = z.infer<typeof tournamentDivisionSchema>;
