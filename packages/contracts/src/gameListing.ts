import type { GameSummary } from '@scorekeeper/core';
import { z } from 'zod';
import { inStepWith } from './inStepWith';

const team = z.object({ name: z.string(), color: z.string() });
const instant = z.int();

/** Core's `GameSummary`, as it travels. */
export const gameSummarySchema = inStepWith<GameSummary>()(
  z.object({
    teams: z.object({ A: team, B: team }),
    scores: z.object({ A: z.int(), B: z.int() }),
    field: z.string(),
    status: z.enum(['inProgress', 'left', 'finished']),
    startedAtMs: instant.nullable(),
    timeZone: z.string().optional(),
    clock: z.discriminatedUnion('running', [
      z.object({ running: z.literal(false), seconds: z.int() }),
      z.object({ running: z.literal(true), zeroAtMs: instant, stopsAtMs: instant.nullable() }),
    ]),
  }),
);

/** A game in a tournament's list, with nothing in it that anyone may not see. */
export const gameListingSchema = z.object({
  id: z.uuid(),
  division: z.object({ id: z.uuid(), name: z.string() }),
  /** Null while nothing has happened in it, or when none of it can be read. */
  summary: gameSummarySchema.nullable(),
  /** False when some event cannot be read here: `summary` is the game up to that one. */
  readable: z.boolean(),
  /**
   * The order of its last event, once it has ended or been left: what the address of its
   * stored events needs. Null while it goes on, so that not every tap changes the list.
   */
  lastEvent: z.int().positive().nullable(),
  /** Where to watch it, as its organizers set it (`gameDetailsSchema`). */
  streamUrl: z.string().nullable(),
});

export type GameListing = z.infer<typeof gameListingSchema>;

/** The same game as the tournament's organizers see it, and nobody else. */
export const organizerGameSchema = gameListingSchema.extend({
  /** The name of whoever started it, if they gave one. */
  scorekeeper: z.string().nullable(),
  /**
   * What was chosen for a game prepared in advance, which has no summary until it starts.
   * A team that has been removed since has no name. Null for any other game.
   */
  prepared: z
    .object({
      field: z.string(),
      teams: z.object({ A: z.string().nullable(), B: z.string().nullable() }),
    })
    .nullable(),
});

export type OrganizerGame = z.infer<typeof organizerGameSchema>;
