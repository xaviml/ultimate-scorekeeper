import { useEffect, useRef, type MutableRefObject } from 'react';

const LOCK_PREFIX = 'ultimate-scorekeeper:game:';

/** The games some tab has in hand. None in a browser without the Web Locks API. */
export async function gamesOpenInTabs(): Promise<ReadonlySet<string>> {
  try {
    const { held = [] } = await navigator.locks.query();
    const games = held.filter(({ name }) => name?.startsWith(LOCK_PREFIX));
    return new Set(games.map(({ name }) => name!.slice(LOCK_PREFIX.length)));
  } catch {
    return new Set();
  }
}

/**
 * Only one tab of a phone scores a game: two would share a tournament game's control number,
 * and each would undo what the other sends, or stores of a local one. The tab with the game
 * in hand holds a lock named after it (the Web Locks API; a browser without it goes
 * unguarded, but for what GameContext does for local games).
 *
 * A game opened on purpose (`claim` names it) takes the lock from whoever has it. One that
 * is merely there, as after a reload or in a duplicated tab, only takes a free one.
 *
 * @param onTaken the lock is another tab's: this one has to let go of the game.
 */
export function useOneTab(
  gameId: string | null,
  claim: MutableRefObject<string | null>,
  onTaken: (gameId: string) => void,
) {
  const held = useRef<{ gameId: string; release: () => void } | null>(null);
  // Not released by the effect's cleanup, but when the game changes: asking again for a
  // lock just released can find it still taken, and React runs effects twice in development.
  useEffect(() => {
    if ((held.current?.gameId ?? null) === gameId) return;
    held.current?.release();
    held.current = null;
    if (!gameId || !navigator.locks) return;

    const steal = claim.current === gameId;
    claim.current = null;
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    const mine = { gameId, release };
    held.current = mine;
    const taken = () => {
      if (held.current !== mine) return;
      held.current = null;
      onTaken(gameId);
    };
    navigator.locks
      .request(LOCK_PREFIX + gameId, steal ? { steal: true } : { ifAvailable: true }, (lock) =>
        lock ? released : taken(),
      )
      // How a lock that another tab steals ends.
      .catch(taken);
  }, [gameId, claim, onTaken]);
}
