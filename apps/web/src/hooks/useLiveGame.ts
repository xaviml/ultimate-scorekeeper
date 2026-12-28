import { useEffect, useState } from 'react';
import type { GameEvent } from '@scorekeeper/core';
import { openLiveStream } from '../state/liveStream';
import { useFollowedGame, type FollowedGame } from './useFollowedGame';

/** Events that arrive together, as the first ones do, are taken in one go. */
const BATCH_MS = 50;

/** Why a game is no longer followed: it will not come back by waiting. */
export type FollowingEnd =
  /** It was deleted while it was being followed. */
  | 'deleted'
  /** There is no such game, or it is not for whoever asks. */
  | 'notFound'
  /** It needs a session, and there is none any more. */
  | 'signedOut';

export interface LiveGame extends FollowedGame {
  /** Null while it is followed. */
  end: FollowingEnd | null;
  /** The connection is down, and being tried again. */
  lost: boolean;
}

interface Received {
  url: string;
  events: readonly GameEvent[];
  clockOffsetMs: number;
  end: FollowingEnd | null;
  lost: boolean;
}

const nothing = (url: string): Received => ({
  url,
  events: [],
  clockOffsetMs: 0,
  end: null,
  lost: false,
});

/**
 * A game followed from our server's stream, asking on each connection only for what it
 * does not have.
 *
 * @param url the game's stream, without a query (see `gameEventsPath`).
 */
export function useLiveGame(gameId: string, url: string): LiveGame {
  const [received, setReceived] = useState(() => nothing(url));

  useEffect(() => {
    const events: GameEvent[] = [];
    // What to add to this device's clock to get the server's, taken to be the
    // scorekeeper's too.
    let serverOffset = 0;
    // Unless an event comes from later than that: then the scorekeeper's is ahead.
    let aheadMs = -Infinity;
    let end: FollowingEnd | null = null;
    let lost = false;
    let flush: ReturnType<typeof setTimeout> | undefined;

    const publish = () => {
      flush ??= setTimeout(() => {
        flush = undefined;
        const clockOffsetMs = Math.max(serverOffset, aheadMs);
        setReceived({ url, events: [...events], clockOffsetMs, end, lost });
      }, BATCH_MS);
    };

    const close = openLiveStream(() => `${url}?from=${events.length + 1}`, {
      messages: {
        message: (data) => {
          const event = JSON.parse(data) as GameEvent;
          // One already here is a repeat. They come in order, so there is no other case.
          if (event.order !== events.length + 1) return;
          events.push(event);
          aheadMs = Math.max(aheadMs, event.atMs - Date.now());
          publish();
        },
        gone: () => {
          close();
          end = 'deleted';
          publish();
        },
      },
      onClock: (offsetMs) => {
        serverOffset = offsetMs;
        publish();
      },
      onConnection: (up) => {
        if (lost === !up) return;
        lost = !up;
        publish();
      },
      onRefused: (status) => {
        end = status === 401 ? 'signedOut' : 'notFound';
        publish();
      },
    });

    return () => {
      clearTimeout(flush);
      close();
    };
  }, [url]);

  const { events, clockOffsetMs, end, lost } = received.url === url ? received : nothing(url);
  return { ...useFollowedGame(gameId, events, clockOffsetMs), end, lost };
}
