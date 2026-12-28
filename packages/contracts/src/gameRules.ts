import { z } from 'zod';

const seconds = (min: number, max: number) => z.int().min(min).max(max);
const minutes = z.int().min(1).max(180);
/** A score to play to, and the highest one the setup screen takes. */
export const targetSchema = z.int().min(1).max(99);
const timeoutCount = z.int().min(0).max(10).nullable();

/**
 * The rules a game is played by: win conditions, half-time, timeouts and water breaks.
 * It is the part of core's `GameConfig` that a tournament sets for a whole division.
 *
 * The ranges are the ones of the setup screen's own fields, so widening one there means
 * widening it here first. What the fields say together (a half after the end of the
 * game, say) is not checked: that is not their shape.
 */
export const gameRulesSchema = z.object({
  winConditionsEnabled: z.boolean(),
  targetScore: targetSchema,
  timeLimitMinutes: minutes,
  endCap: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('none') }),
    z.object({ kind: z.literal('cap'), plus: z.literal([1, 2]) }),
    z.object({
      kind: z.literal('conditional'),
      plus: z.literal([1, 2]),
      minDiff: z.literal([1, 2, 3]),
    }),
  ]),
  halfTimeEnabled: z.boolean(),
  halfScore: targetSchema,
  halfTimeLimitMinutes: minutes,
  halfTimeBreakSeconds: seconds(0, 1800),
  halfCap: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('none') }),
    z.object({ kind: z.literal('cap'), plus: z.literal(1) }),
  ]),
  timeouts: z.object({
    enabled: z.boolean(),
    perHalf: timeoutCount,
    perGame: timeoutCount,
    durationSeconds: seconds(15, 300),
    disallowLastFiveMinutes: z.boolean(),
  }),
  waterBreaks: z.object({
    enabled: z.boolean(),
    // Each score once, so there cannot be more of them than scores.
    atScores: z.array(targetSchema).max(99),
    durationSeconds: seconds(15, 900),
  }),
});

export type GameRules = z.infer<typeof gameRulesSchema>;

/**
 * The rules a tournament division sets: the ones above, its category, whether the
 * gender ratio is announced (`mixedRule` 'A' is ABBA) and the players per side. What
 * each game decides (teams, coin toss, field) or records (statistics) is not in it.
 */
export const divisionRulesSchema = z.object({
  ...gameRulesSchema.shape,
  division: z.enum(['open', 'women', 'mixed']),
  mixedRule: z.enum(['A', 'B']),
  lineSize: z.int().min(1).max(15),
});

export type DivisionRules = z.infer<typeof divisionRulesSchema>;
