import { z } from 'zod';
import { divisionStatsSchema, halfBeforeTheEnd } from './division';
import { FIELD_NAME_MAX } from './tournamentLimits';

/*
 * A game its organizers prepare in advance. Whoever opens its link only decides the start
 * time, the coin toss and the colours.
 */

/** What is chosen about it besides its teams, which starts as the division's. */
export const preparedSettingsSchema = z.object({
  rules: halfBeforeTheEnd,
  stats: divisionStatsSchema,
  field: z.string().trim().max(FIELD_NAME_MAX),
});

export type PreparedSettings = z.infer<typeof preparedSettingsSchema>;

/** The body of preparing a game. */
export const preparedGameSchema = preparedSettingsSchema.extend({
  divisionId: z.uuid(),
  teams: z.object({ A: z.uuid(), B: z.uuid() }),
});

export type PreparedGame = z.input<typeof preparedGameSchema>;

/**
 * A prepared game's own scorekeeper link: null when none works. `token` is null for one
 * that works but cannot be shown again (see `divisionLinkSchema`).
 */
export const gameLinkSchema = z.object({
  link: z.object({ token: z.string().nullable() }).nullable(),
});

export type GameLink = z.infer<typeof gameLinkSchema>;
