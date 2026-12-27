import { advanceClock, applyEvent, isFromNewerVersion } from './gameEvent';
import type { GameEvent, GameReplay } from './gameEvent';
import type { GameState } from './types';

/**
 * Following a game that another device scores, from its events as they arrive.
 *
 * An event always arrives after its own `atMs`, while the clock on the follower's
 * screen keeps running. So there are two games: the confirmed one, a `GameReplay` that
 * only events move, and the one on screen, a copy of it advanced to now. The copy is
 * never what the next event is applied to: it may have counted seconds, fired a cap or
 * ended a timeout that, in the real game, that event came before.
 *
 * Start from `emptyReplay(gameId)`.
 */

export interface ReceivedEvents {
  /** The confirmed game, with every event that could be added to it. */
  readonly confirmed: GameReplay;
  /**
   * The order from which events have to be asked for again, or null when none is missing.
   * The ones received after the gap are not kept: they have to be passed in again.
   */
  readonly missingFrom: number | null;
  /** The next event was written by a newer version, so this one can follow no further. */
  readonly newerVersion: boolean;
}

/**
 * Adds events to the confirmed game, in any order and with any repeats, up to the first
 * one that cannot be added. With nothing new, `confirmed` is the same object.
 *
 * Two different events in one position is not a game's list at all, and throws.
 */
export function receiveEvents(confirmed: GameReplay, events: readonly GameEvent[]): ReceivedEvents {
  for (const event of [...events].sort((a, b) => a.order - b.order)) {
    // Checked by position, so passing in the whole list every time stays cheap.
    if (confirmed.events[event.order - 1]?.id === event.id) continue;
    const next = confirmed.events.length + 1;
    if (event.order > next) return { confirmed, missingFrom: next, newerVersion: false };
    if (isFromNewerVersion(event)) return { confirmed, missingFrom: null, newerVersion: true };
    confirmed = applyEvent(confirmed, event);
  }
  return { confirmed, missingFrom: null, newerVersion: false };
}

/**
 * The game to show at `atMs`, on the clock of the device that scores. Never one from
 * before the last event: a clock that runs behind shows the game as that event left it.
 */
export function gameOnScreen(confirmed: GameReplay, atMs: number): GameState {
  const last = confirmed.events[confirmed.events.length - 1] as GameEvent | undefined;
  return advanceClock(confirmed, Math.max(atMs, last?.atMs ?? atMs)).state;
}
