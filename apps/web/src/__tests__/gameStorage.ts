import type { GameState } from '@scorekeeper/core';
import { loadPersistedGame } from '../state/persistence';

/**
 * Puts the app in the middle of `state` when it is next mounted. It is stored the way
 * builds from before games were events did, which the app still picks up: a state made
 * by hand has no events to come from.
 */
export function storeGame(state: GameState): void {
  sessionStorage.removeItem('ultimate-scorekeeper:game-events');
  sessionStorage.setItem('ultimate-scorekeeper:game-state', JSON.stringify(state));
}

/** The game a reload would come back to, up to its last event. */
export function storedGame(): GameState {
  return loadPersistedGame()!.state;
}
