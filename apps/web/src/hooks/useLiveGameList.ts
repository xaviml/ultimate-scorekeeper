import type { GameListing } from '@scorekeeper/contracts';
import { useEffect, useState } from 'react';
import { openLiveStream } from '../state/liveStream';

/**
 * A tournament's games from our server's stream, over one connection while the page is
 * `active`. `onRefused`, which has to be stable, hears that it will not be answered.
 */
export function useLiveGameList<G extends GameListing>(
  address: string,
  active: boolean,
  onRefused: () => void,
) {
  const [games, setGames] = useState<G[]>();
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [lost, setLost] = useState(false);

  useEffect(() => {
    if (!active) return;
    return openLiveStream(() => address, {
      messages: {
        games: (data) => setGames(JSON.parse(data) as G[]),
        game: (data) => {
          const changed = JSON.parse(data) as G;
          setGames((current) => [
            ...(current ?? []).filter((game) => game.id !== changed.id),
            changed,
          ]);
        },
        gone: (id) => setGames((current) => current?.filter((game) => game.id !== id)),
      },
      onClock: setClockOffsetMs,
      onConnection: (up) => setLost(!up),
      onRefused,
    });
  }, [address, active, onRefused]);

  return {
    /** Undefined until the first list arrives. */
    games,
    setGames,
    clockOffsetMs,
    /** The connection is down, and being tried again. */
    lost,
  };
}
