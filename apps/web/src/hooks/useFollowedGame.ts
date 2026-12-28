import { useCallback, useMemo, useState } from 'react';
import {
  emptyReplay,
  gameOnScreen,
  receiveEvents,
  type GameEvent,
  type GameState,
} from '@scorekeeper/core';
import { useHeartbeat } from './useHeartbeat';

export interface FollowedGame {
  /** The game to show now. Its phase is `config` until the first event arrives. */
  state: GameState;
  /** The order from which events have to be asked for again, or null (see `receiveEvents`). */
  missingFrom: number | null;
  /** The game goes on in events only a newer version of the app can read. */
  newerVersion: boolean;
}

/**
 * A read-only copy of a game that another device scores, with its clocks running.
 *
 * It only reads: no whistles, no storage, no match history. Hand `state` to a screen
 * through `StateCtx`, with a dispatch that does nothing, as SharedGameScreen does.
 *
 * @param events every event received so far, in any order and with any repeats.
 * @param clockOffsetMs what to add to this device's clock to get the scorekeeper's,
 *   which is the one the events are timed on.
 */
export function useFollowedGame(
  gameId: string,
  events: readonly GameEvent[],
  clockOffsetMs: number,
): FollowedGame {
  // Kept between renders so an event is added to the game instead of rebuilding it.
  const [kept, setKept] = useState(() => ({ gameId, confirmed: emptyReplay(gameId) }));
  const base = useMemo(
    () => (kept.gameId === gameId ? kept.confirmed : emptyReplay(gameId)),
    [kept, gameId],
  );
  const { confirmed, missingFrom, newerVersion } = useMemo(
    () => receiveEvents(base, events),
    [base, events],
  );
  if (confirmed !== kept.confirmed) setKept({ gameId, confirmed });

  const [nowMs, setNowMs] = useState(() => Date.now());
  const tick = useCallback(() => setNowMs(Date.now()), []);
  useHeartbeat(confirmed.state.phase === 'game', tick);

  const state = useMemo(
    () => gameOnScreen(confirmed, nowMs + clockOffsetMs),
    [confirmed, nowMs, clockOffsetMs],
  );
  return { state, missingFrom, newerVersion };
}
