import { z } from 'zod';
import {
  TOURNAMENT_FIRST_DAY,
  TOURNAMENT_NAME_MAX,
  TOURNAMENT_VENUE_MAX,
} from './tournamentLimits';

/** A calendar day where the tournament is played ("2027-04-10"), with no time or zone. */
const daySchema = z.iso.date().refine((day) => day >= TOURNAMENT_FIRST_DAY);

/** What an organizer writes about a tournament: the body of creating one and of editing it. */
export const tournamentDetailsSchema = z
  .object({
    name: z.string().trim().min(1).max(TOURNAMENT_NAME_MAX),
    startsOn: daySchema,
    /** The last day of play, which is the first one too in a one-day tournament. */
    endsOn: daySchema,
    /** Null when it has not been said. */
    venue: z
      .string()
      .trim()
      .max(TOURNAMENT_VENUE_MAX)
      .transform((venue) => venue || null)
      .nullable(),
  })
  .refine(({ startsOn, endsOn }) => endsOn >= startsOn, { path: ['endsOn'] });

export type TournamentDetails = z.infer<typeof tournamentDetailsSchema>;

/** A tournament, as the API answers it to its organizers. */
export const tournamentSchema = z.object({
  id: z.uuid(),
  /** Its part of the public address. It never changes, not even with the name. */
  slug: z.string(),
  name: z.string(),
  startsOn: z.iso.date(),
  endsOn: z.iso.date(),
  venue: z.string().nullable(),
});

export type Tournament = z.infer<typeof tournamentSchema>;

/** The same tournament as its public page shows it, to anyone. */
export const publicTournamentSchema = tournamentSchema.omit({ id: true });

export type PublicTournament = z.infer<typeof publicTournamentSchema>;
