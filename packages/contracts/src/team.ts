import { teamNameCase } from '@scorekeeper/core';
import { z } from 'zod';

/*
 * The limits of a game event (`gameEvent.ts`), since these teams are what games will be
 * played with: at least as much as the app lets anyone type or paste.
 */
const text = z.string().trim().max(200);
const MAX_PLAYERS = 500;

const teamPlayer = z.object({
  number: text,
  name: text,
  gender: z.enum(['male', 'female']).optional(),
});

/** What an organizer writes about a team: the body of adding one and of editing it. */
export const teamDetailsSchema = z.object({
  name: text.min(1).transform(teamNameCase),
  color: z.string().trim().min(1).max(64),
  /** The roster, which may be empty. A player needs a number or a name. */
  players: z
    .array(
      teamPlayer
        // Of a player already on the team, who keeps it. Any other is given a new one.
        .extend({ id: z.string().max(64).optional() })
        .refine((p) => p.number !== '' || p.name !== ''),
    )
    .max(MAX_PLAYERS),
});

export type TeamDetails = z.input<typeof teamDetailsSchema>;

/** A team of a division, as the API answers it to the tournament's organizers. */
export const tournamentTeamSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  color: z.string(),
  /** In the order they were written. */
  players: z.array(teamPlayer.extend({ id: z.uuid() })),
});

export type TournamentTeam = z.infer<typeof tournamentTeamSchema>;
