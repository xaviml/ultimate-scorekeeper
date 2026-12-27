import { z } from 'zod';

/** What `GET /health` answers while the server is running. */
export const healthSchema = z.object({ status: z.literal('ok') });

export type Health = z.infer<typeof healthSchema>;
