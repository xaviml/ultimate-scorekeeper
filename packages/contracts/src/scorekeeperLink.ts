import { z } from 'zod';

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
  division: z.string(),
  /** A revoked link gets nobody in. */
  revoked: z.boolean(),
});

export type ScorekeeperEntry = z.infer<typeof scorekeeperEntrySchema>;
