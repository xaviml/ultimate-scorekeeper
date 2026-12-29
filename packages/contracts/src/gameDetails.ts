import { z } from 'zod';
import { isStreamUrl, STREAM_URL_MAX } from './streamUrl';

/** What a game's organizers can set about it, which is not in its events. */
export const gameDetailsSchema = z.object({
  /** Where to watch it, or null for a game nobody streams. */
  streamUrl: z.string().trim().max(STREAM_URL_MAX).refine(isStreamUrl).nullable(),
});

export type GameDetails = z.infer<typeof gameDetailsSchema>;
