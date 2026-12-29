import { z } from 'zod';
import type { GameEvent } from '@scorekeeper/core';
import { MAX_EVENTS_PER_REQUEST } from './gameEventLimits';

/**
 * The body of sending some of a game's events. They are not read here: `parseGameEvent`
 * does that one by one, because it tells an event from a newer version from a wrong one.
 */
export const eventBatchRequestSchema = z.object({
  events: z.array(z.unknown()).min(1).max(MAX_EVENTS_PER_REQUEST),
});

/** The same body as whoever sends it writes it. */
export interface EventBatchRequest {
  events: readonly GameEvent[];
}

/** Why none of the batch was stored. */
export const eventBatchRefusalSchema = z.discriminatedUnion('reason', [
  /** There is no such game. */
  z.object({ reason: z.literal('noSuchGame') }),
  /** Some event is not one, or only a newer version than the server's can read it. */
  z.object({ reason: z.literal('malformed') }),
  z.object({ reason: z.literal('newerVersion') }),
  /** A new event carries a control number other than the game's, which is `control`. */
  z.object({ reason: z.literal('wrongControl'), control: z.int().min(1) }),
  /** Events are missing before these: they have to be sent from the order `missingFrom`. */
  z.object({ reason: z.literal('gap'), missingFrom: z.int().min(1) }),
  /** Another event is already in that place. */
  z.object({ reason: z.literal('orderTaken'), order: z.int().min(1) }),
]);

export type EventBatchRefusal = z.infer<typeof eventBatchRefusalSchema>;

/**
 * What the server made of a batch, which it stores whole or not at all. A refusal is an
 * answer like the other, so it travels with a 200: any other status says nothing about
 * the events. `last` is the order of the game's latest event.
 */
export const eventBatchAnswerSchema = z.union([
  z.object({ ok: z.literal(true), last: z.int().min(0) }),
  z.object({ ok: z.literal(false) }).and(eventBatchRefusalSchema),
]);

export type EventBatchAnswer = z.infer<typeof eventBatchAnswerSchema>;
