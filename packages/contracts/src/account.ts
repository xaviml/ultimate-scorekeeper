import { z } from 'zod';
import { tournamentSchema } from './tournament';

/**
 * What deleting one's account answers. It is refused while there are tournaments that
 * nobody else organizes, which are the ones it names: they would be left with no one.
 */
export const accountRemovalSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true) }),
  z.object({
    ok: z.literal(false),
    tournaments: z.array(tournamentSchema.pick({ id: true, name: true })).min(1),
  }),
]);

export type AccountRemoval = z.infer<typeof accountRemovalSchema>;
