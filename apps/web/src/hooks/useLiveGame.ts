import { useEffect, useState } from 'react';
import type { GameEvent } from '@scorekeeper/core';
import { useFollowedGame, type FollowedGame } from './useFollowedGame';

/** How long the server may be silent, against its heartbeat every 15 s, before giving up. */
const SILENCE_MS = 40_000;
/** The first and the longest wait before asking again after being turned away. */
const RETRY_MS = 2_000;
const MAX_RETRY_MS = 30_000;
/** Events that arrive together, as the first ones do, are taken in one go. */
const BATCH_MS = 50;

interface Received {
  url: string;
  events: readonly GameEvent[];
  clockOffsetMs: number;
}

const nothing = (url: string): Received => ({ url, events: [], clockOffsetMs: 0 });

/**
 * A game followed from our server's stream (apps/server/src/liveEvents.ts), connecting
 * again for as long as it takes and asking only for what it does not have.
 *
 * @param url the game's stream, without a query (see `gameEventsPath`).
 */
export function useLiveGame(gameId: string, url: string): FollowedGame {
  const [received, setReceived] = useState(() => nothing(url));

  useEffect(() => {
    const events: GameEvent[] = [];
    let source: EventSource;
    let heardAt = 0;
    let retryMs = RETRY_MS;
    // What to add to this device's clock to get the server's, taken to be the
    // scorekeeper's too. A message held up on the way only makes it smaller, so the
    // largest of a connection is the closest.
    let serverOffset: number | null = null;
    let sampled = false;
    // Unless an event comes from later than that: then the scorekeeper's is ahead.
    let aheadMs = -Infinity;
    let flush: ReturnType<typeof setTimeout> | undefined;

    const publish = () => {
      flush ??= setTimeout(() => {
        flush = undefined;
        setReceived({
          url,
          events: [...events],
          clockOffsetMs: Math.max(serverOffset ?? 0, aheadMs),
        });
      }, BATCH_MS);
    };
    const heard = () => {
      heardAt = Date.now();
      retryMs = RETRY_MS;
    };

    const connect = () => {
      heardAt = Date.now();
      sampled = false;
      source = new EventSource(`${url}?from=${events.length + 1}`);
      source.addEventListener('clock', (message) => {
        heard();
        const offset = Number((message as MessageEvent<string>).data) - Date.now();
        serverOffset = sampled ? Math.max(serverOffset!, offset) : offset;
        sampled = true;
        publish();
      });
      source.onmessage = (message: MessageEvent<string>) => {
        heard();
        const event = JSON.parse(message.data) as GameEvent;
        // One already here is a repeat. They come in order, so there is no other case.
        if (event.order !== events.length + 1) return;
        events.push(event);
        aheadMs = Math.max(aheadMs, event.atMs - Date.now());
        publish();
      };
    };

    connect();
    // The browser connects again after a stream ends or the network drops. It gives up
    // when it is answered with an error, as during a deploy, and it does not notice a
    // connection that has died in silence: both are for this to see to.
    const watch = setInterval(() => {
      const closed = source.readyState === EventSource.CLOSED;
      if (Date.now() - heardAt < (closed ? retryMs : SILENCE_MS)) return;
      if (closed) retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
      source.close();
      connect();
    }, 1000);

    return () => {
      clearInterval(watch);
      clearTimeout(flush);
      source.close();
    };
  }, [url]);

  const current = received.url === url ? received : nothing(url);
  return useFollowedGame(gameId, current.events, current.clockOffsetMs);
}
