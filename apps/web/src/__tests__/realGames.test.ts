import { describe, expect, it } from 'vitest';
import {
  emptyReplay,
  gameOnScreen,
  receiveEvents,
  replayGame,
  type GameEvent,
  type GameState,
} from '@scorekeeper/core';
import { REAL_GAMES, realGame } from './realGameEvents';

/** Compares a game rebuilt from events with the one that was shared. */
function expectSameGame(state: GameState, real: GameState) {
  const rebuilt = JSON.parse(JSON.stringify(state)) as GameState;
  // The taps moved back to their second are the only difference, by under a second.
  rebuilt.log.forEach((row, i) => expect(Math.abs(row.atMs - real.log[i].atMs)).toBeLessThan(1000));
  const timeless = (g: GameState) => ({ ...g, log: g.log.map((row) => ({ ...row, atMs: 0 })) });
  expect(timeless(rebuilt)).toEqual(timeless(real));
}

describe('real games', () => {
  it.each(REAL_GAMES)('game %i is rebuilt from its events exactly as it was shared', async (n) => {
    const { real, events } = await realGame(n);
    expectSameGame(gameOnScreen(replayGame(real.id, events), real.clockAnchorMs!), real);
  });

  it.each(REAL_GAMES)('game %i ends up the same for someone following it', async (n) => {
    const { real, events } = await realGame(n);
    let confirmed = emptyReplay(real.id);
    const received: GameEvent[] = [];
    for (let i = 0; i < events.length; i += 3) {
      // Three at a time, the last one first, half a minute after the newest of them
      // and with the screen running all along.
      const batch = events.slice(i, i + 3).reverse();
      for (const seconds of [1, 10, 30]) gameOnScreen(confirmed, batch[0].atMs + seconds * 1000);
      received.push(...batch);
      const result = receiveEvents(confirmed, received);
      expect(result).toMatchObject({ missingFrom: null, newerVersion: false });
      confirmed = result.confirmed;
    }
    expectSameGame(gameOnScreen(confirmed, real.clockAnchorMs!), real);
  });
});
