import type { GameEvent } from '@scorekeeper/core';
import { sql } from 'drizzle-orm';
import type { Database } from './db/connect';
import { EVENTS_CHANNEL, readEvents, type GameRef } from './gameEvents';

/**
 * Sends a game's events to whoever is following it, as Server-Sent Events: the stored
 * ones first, then each new one. Any instance can serve any viewer, because what is new
 * arrives through Postgres (`LISTEN`, notified by `appendEvents`) and is read from the
 * table. A notification only says which game to read again, so losing one delays
 * events and never skips them: a viewer is sent them strictly in order.
 *
 * What is kept in memory lasts as long as somebody is watching: the events of the games
 * watched, as the text that is sent, and the one connection that listens.
 */

/** A connection of its own, which listens: see db/listen.ts. */
export interface ListenerConnection {
  listen(channel: string, onPayload: (payload: string) => void): Promise<void>;
  close(): Promise<void>;
}

/** `onLost` is called when the connection stops working. */
export type OpenListener = (onLost: (error?: unknown) => void) => Promise<ListenerConnection>;

export interface LiveTimings {
  /** How long a stream stays quiet before something is sent to show it is alive. */
  heartbeatMs: number;
  /** How often the listening is checked. */
  checkMs: number;
  /** How long a check waits for its notification. */
  checkTimeoutMs: number;
  /** How long after losing the listener it is opened again. */
  retryMs: number;
}

const TIMINGS: LiveTimings = {
  // Well under the 100 seconds after which Cloudflare gives up on a quiet response.
  heartbeatMs: 15_000,
  checkMs: 30_000,
  checkTimeoutMs: 5_000,
  retryMs: 2_000,
};

/** How long a viewer waits before connecting again after its stream ends. */
const RECONNECT_MS = 2_000;

const encoder = new TextEncoder();

/** Its id is what a viewer says it got last when it connects again (`Last-Event-ID`). */
const frameOf = (event: GameEvent) =>
  encoder.encode(`id: ${event.order}\ndata: ${JSON.stringify(event)}\n\n`);

/** The server's time, by which a viewer corrects its own clock. Also the heartbeat. */
const clockFrame = () => encoder.encode(`event: clock\ndata: ${Date.now()}\n\n`);

interface Viewer {
  wake(): void;
  end(): void;
}

/** A game being watched. */
interface Feed {
  /** Its events as they are sent, the one of order `n` at `n - 1`. */
  readonly frames: Uint8Array[];
  readonly viewers: Set<Viewer>;
  /** Reads whatever has been stored since the last time, and wakes the viewers. */
  pull(): void;
}

export type LiveEvents = ReturnType<typeof createLiveEvents>;

export function createLiveEvents(
  db: Database,
  openListener: OpenListener,
  timings: Partial<LiveTimings> = {},
) {
  const { heartbeatMs, checkMs, checkTimeoutMs, retryMs } = { ...TIMINGS, ...timings };
  const feeds = new Map<string, Feed>();
  let closed = false;

  // There is a listener only while there are viewers, so that an idle server leaves
  // the database alone. Each attempt has a number, and what an older one still has
  // under way is ignored.
  let attempt = 0;
  let listening = false;
  let connection: ListenerConnection | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const stopListening = () => {
    attempt++;
    listening = false;
    clearTimeout(timer);
    // Not awaited: closing a connection that is already dead may never end.
    connection?.close().catch(() => {});
    connection = undefined;
  };

  async function startListening() {
    listening = true;
    const mine = ++attempt;
    const lost = (error?: unknown) => {
      if (mine !== attempt) return;
      console.error(
        'Live updates: listener lost, connecting again.',
        error instanceof Error ? error.message : '',
      );
      stopListening();
      listening = true;
      timer = setTimeout(() => void startListening(), retryMs);
    };

    try {
      const opened = await openListener(lost);
      if (mine !== attempt) return void opened.close().catch(() => {});
      connection = opened;

      // Every so often the database is asked to send this listener a notification, by
      // way of another connection. It finds a connection that has died without saying,
      // and an address that goes through a pooler, where LISTEN hears nothing.
      const check = `live_check_${crypto.randomUUID().replaceAll('-', '')}`;
      let heard = false;
      await opened.listen(EVENTS_CHANNEL, (gameId) => feeds.get(gameId)?.pull());
      await opened.listen(check, () => (heard = true));
      if (mine !== attempt) return;
      // What was stored while nobody was listening.
      for (const feed of feeds.values()) feed.pull();

      const verify = async () => {
        heard = false;
        // A database that cannot be reached sends nothing back either.
        db.execute(sql`select pg_notify(${check}, '')`).then(undefined, () => {});
        timer = setTimeout(() => {
          if (mine !== attempt) return;
          if (!heard) return lost(new Error('No notification arrives (is it a pooled address?)'));
          timer = setTimeout(() => void verify(), checkMs);
        }, checkTimeoutMs);
      };
      await verify();
    } catch (error) {
      lost(error);
    }
  }

  function openFeed(ref: GameRef): Feed {
    let stale = false;
    let reading = false;
    const feed: Feed = {
      frames: [],
      viewers: new Set(),
      pull() {
        stale = true;
        if (!reading) void read();
      },
    };
    // One read at a time, and another after it if something arrived meanwhile.
    const read = async () => {
      reading = true;
      try {
        while (stale) {
          stale = false;
          const events = await readEvents(db, ref, feed.frames.length + 1);
          if (events.length === 0) continue;
          for (const event of events) feed.frames.push(frameOf(event));
          for (const viewer of feed.viewers) viewer.wake();
        }
      } catch (error) {
        console.error('Live updates: could not read a game.', error);
        // They connect again, and it is tried again.
        for (const viewer of [...feed.viewers]) viewer.end();
      }
      reading = false;
    };
    feeds.set(ref.gameId, feed);
    feed.pull();
    return feed;
  }

  return {
    /**
     * The stream of a game's events from the order `from` on. It does not end by
     * itself. Whoever calls has already decided that this viewer may see the game.
     */
    stream(ref: GameRef, from: number): ReadableStream<Uint8Array> {
      let next = from;
      let feed: Feed | undefined;
      let ended = false;
      let wake = () => {};
      let viewer: Viewer;

      const leave = () => {
        ended = true;
        wake();
        if (!feed?.viewers.delete(viewer) || feed.viewers.size > 0) return;
        if (feeds.get(ref.gameId) === feed) feeds.delete(ref.gameId);
        if (feeds.size === 0) stopListening();
      };

      return new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode(`retry: ${RECONNECT_MS}\n`));
          controller.enqueue(clockFrame());
          if (closed) return controller.close();
          viewer = {
            wake: () => wake(),
            end: () => {
              leave();
              controller.close();
            },
          };
          feed = feeds.get(ref.gameId) ?? openFeed(ref);
          feed.viewers.add(viewer);
          if (!listening) void startListening();
        },
        // Called when the viewer is ready for more. It has to send something.
        async pull(controller) {
          while (!ended && next > feed!.frames.length) {
            const quiet = await new Promise<boolean>((resolve) => {
              const heartbeat = setTimeout(() => resolve(true), heartbeatMs);
              wake = () => {
                clearTimeout(heartbeat);
                resolve(false);
              };
            });
            if (quiet && !ended) return controller.enqueue(clockFrame());
          }
          if (ended) return;
          while (next <= feed!.frames.length) controller.enqueue(feed!.frames[next++ - 1]!);
        },
        cancel: leave,
      });
    },

    /** Ends every stream, for the server to stop. */
    close() {
      closed = true;
      for (const feed of [...feeds.values()]) for (const viewer of [...feed.viewers]) viewer.end();
      stopListening();
    },
  };
}
