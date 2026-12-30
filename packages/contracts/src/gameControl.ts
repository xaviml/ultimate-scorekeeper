import type { GameEvent } from '@scorekeeper/core';
import { z } from 'zod';

/*
 * Only one phone scores a tournament game: the one holding its control number, which goes
 * up each time another takes it over. Events carrying an older one are refused.
 */

/** What whoever is about to take a game over is told about the phone scoring it. */
export const gameControlSchema = z.object({
  /** False when it has not been heard from lately: it may have actions it has not sent. */
  online: z.boolean(),
});

export type GameControl = z.infer<typeof gameControlSchema>;

/** What the phone with control says every few seconds, to be known to be there. */
export const aliveRequestSchema = z.object({ control: z.int().min(1) });

/**
 * What taking control gives: the new number and all of the game's events, the ones the
 * phone goes on from. A game that has finished, or that the server cannot read, stays
 * with whoever had it.
 */
export type TakeControlAnswer =
  | { ok: true; control: number; divisionId: string; events: GameEvent[] }
  | { ok: false; reason: 'finished' | 'unreadable' };
