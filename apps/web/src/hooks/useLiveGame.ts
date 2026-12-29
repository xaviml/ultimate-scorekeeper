import { useEffect, useRef, useState } from 'react';
import type { GameEvent, TeamNames } from '@scorekeeper/core';
import { openLiveStream } from '../state/liveStream';
import type { Answer } from '../state/tournamentsApi';
import { useFollowedGame, type FollowedGame } from './useFollowedGame';

/** Events that arrive together, as the first ones do, are taken in one go. */
const BATCH_MS = 50;
/** How long after failing to get the stored events they are asked for again. */
const RETRY_MS = 5_000;

/**
 * Asks for all the events of a game that is over, which spares it a stream. It has to be
 * stable, and another one once there are more.
 */
export type StoredEvents = () => Promise<Answer<GameEvent[]>>;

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
  /** Its streaming link as the game's stream says it, undefined while it has not. */
  streamUrl: string | null | undefined;
  /** What its teams are called now, undefined while the stream has not said. */
  names: TeamNames | undefined;
}

interface Received {
  streamUrl?: string | null;
  names?: TeamNames;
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
 * does not have. With `stored` its events come from there instead, and it is for whoever
 * passes it to notice that there are more. The game stays on screen from one to the other.
 *
 * @param url the game's stream, without a query (see `gameEventsPath`).
 */
export function useLiveGame(
  gameId: string,
  url: string,
  stored: StoredEvents | null = null,
): LiveGame {
  const [received, setReceived] = useState(() => nothing(url));
  const kept = useRef<{ url: string; events: readonly GameEvent[] }>({ url, events: [] });

  useEffect(() => {
    const events = kept.current.url === url ? [...kept.current.events] : [];
    kept.current = { url, events };
    // What to add to this device's clock to get the server's, taken to be the
    // scorekeeper's too.
    let serverOffset = 0;
    // Unless an event comes from later than that: then the scorekeeper's is ahead.
    let aheadMs = -Infinity;
    let end: FollowingEnd | null = null;
    let lost = false;
    let streamUrl: string | null | undefined;
    let names: TeamNames | undefined;
    let flush: ReturnType<typeof setTimeout> | undefined;

    const publish = () => {
      flush ??= setTimeout(() => {
        flush = undefined;
        const clockOffsetMs = Math.max(serverOffset, aheadMs);
        setReceived({ url, events: [...events], clockOffsetMs, end, lost, streamUrl, names });
      }, BATCH_MS);
    };

    if (stored) {
      let current = true;
      const load = async () => {
        const answer = await stored();
        if (!current) return;
        lost = !answer.ok && answer.status !== 404;
        if (answer.ok) events.splice(0, events.length, ...answer.data);
        else if (lost) retry = setTimeout(() => void load(), RETRY_MS);
        else end = 'notFound';
        publish();
      };
      let retry: ReturnType<typeof setTimeout> | undefined;
      void load();
      return () => {
        current = false;
        clearTimeout(flush);
        clearTimeout(retry);
      };
    }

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
        stream: (data) => {
          streamUrl = JSON.parse(data) as string | null;
          publish();
        },
        names: (data) => {
          names = JSON.parse(data) as TeamNames;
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
  }, [url, stored]);

  const { events, clockOffsetMs, end, lost, streamUrl, names } =
    received.url === url ? received : nothing(url);
  return { ...useFollowedGame(gameId, events, clockOffsetMs), end, lost, streamUrl, names };
}
