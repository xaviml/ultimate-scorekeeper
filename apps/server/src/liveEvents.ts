import type { GameListing } from '@scorekeeper/contracts';
import type { GameEvent, TeamNames } from '@scorekeeper/core';
import { and, eq, sql } from 'drizzle-orm';
import type { Database } from './db/connect';
import { games, tournaments } from './db/schema';
import { EVENTS_CHANNEL, readEvents, type GameRef } from './gameEvents';
import { isTeamA, isTeamB, nameColumns, teamA, teamB, teamNames } from './teamNames';
import { forOrganizers, forPublic, gameList, type ListedGame } from './gameList';

/**
 * Sends what happens to whoever is watching, as Server-Sent Events. There are two things
 * to watch: a game, whose events are sent, the stored ones first and then each new one,
 * along with its streaming link and its teams' names; and a tournament's list of games,
 * sent whole and then each game that changes.
 *
 * Any instance can serve any viewer, because what is new arrives through Postgres
 * (`LISTEN`, notified by `announce`) and is read from the tables. A notification only
 * says what to read again, so losing one delays things and never skips them: a viewer is
 * sent events strictly in order.
 *
 * What is kept in memory lasts as long as somebody is watching: the games and lists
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
const eventFrame = (event: GameEvent) =>
  encoder.encode(`id: ${event.order}\ndata: ${JSON.stringify(event)}\n\n`);

const frame = (type: string, data: string) => encoder.encode(`event: ${type}\ndata: ${data}\n\n`);

/** The server's time, by which a viewer corrects its own clock. Also the heartbeat. */
const clockFrame = () => frame('clock', String(Date.now()));

/** What is watched, as it is sent. */
interface Source {
  /** Goes up with each thing that happens to it. */
  version(): number;
  /**
   * For one viewer: each call gives what it has not been sent yet. `from` is the order of
   * the first event one of a game wants.
   */
  cursor(from: number): () => Uint8Array[];
  /** Reads whatever has been stored since the last time. False if it is no longer there. */
  read(): Promise<boolean>;
  /** What its viewers are told last when it is no longer there, if it is anything. */
  readonly gone?: Uint8Array;
}

interface Viewer {
  wake(): void;
  /** Ends its stream, for it to connect again, or for good after a last message. */
  end(message?: Uint8Array): void;
}

interface Feed {
  readonly source: Source;
  readonly viewers: Set<Viewer>;
  /** Reads the source again, and wakes the viewers. */
  pull(): void;
}

/** The names of a game that has no other than those in its events. */
const NO_NAMES = JSON.stringify({ A: null, B: null } satisfies TeamNames);

/**
 * A game: its events from the order `from` on, `control`, its control number once it has
 * changed hands, which is how the phone that was scoring it finds out, and `stream`, its streaming link, which is
 * first sent to every viewer and again when it changes. So is `names`, what its teams are
 * called now, unless a viewer who has been told nothing yet can take both from the events.
 * Neither has an id, so they do not move the order a viewer asks from when it connects again.
 */
function gameSource(db: Database, ref: GameRef): Source {
  const frames: Uint8Array[] = [];
  /** Undefined until it has been read once. */
  let link: { url: string | null; frame: Uint8Array } | undefined;
  /** As it is sent. */
  let names = NO_NAMES;
  let control = 1;
  let version = 0;
  return {
    gone: frame('gone', ref.gameId),
    version: () => version,
    cursor(from) {
      let seen = from - 1;
      let sent: typeof link;
      // One that connects again may have been told names that are gone since.
      let named = from > 1 ? null : NO_NAMES;
      /** Every game starts with the first, which nobody has to be told. */
      let told = 1;
      return () => {
        const messages = frames.slice(seen);
        seen += messages.length;
        // After the events, so that whoever loses control has had them all.
        if (control !== told) {
          told = control;
          messages.push(frame('control', String(control)));
        }
        if (names !== named) {
          named = names;
          messages.push(frame('names', names));
        }
        if (link !== sent) messages.push((sent = link)!.frame);
        return messages;
      };
    },
    async read() {
      const events = await readEvents(db, ref, frames.length + 1);
      // After the events, so that a game deleted meanwhile is told as gone.
      const [game] = await db
        .select({ streamUrl: games.streamUrl, control: games.control, ...nameColumns })
        .from(games)
        .leftJoin(teamA, isTeamA)
        .leftJoin(teamB, isTeamB)
        .where(and(eq(games.tournamentId, ref.tournamentId), eq(games.id, ref.gameId)));
      if (!game) return false;
      for (const event of events) frames.push(eventFrame(event));
      const changed = !link || game.streamUrl !== link.url;
      if (changed)
        link = { url: game.streamUrl, frame: frame('stream', JSON.stringify(game.streamUrl)) };
      const called = JSON.stringify(teamNames(game));
      const renamed = called !== names;
      names = called;
      const handedOver = game.control !== control;
      control = game.control;
      if (changed || renamed || handedOver || events.length > 0) version++;
      return true;
    },
  };
}

/**
 * A tournament's games, each as `shown` to whoever this is for, which may be not at all: `games` is the whole list, which is
 * how every stream starts, `game` one that is new or has changed, and `gone` the id of
 * one that has been removed. When the tournament itself is, the stream just ends, and
 * whoever connects again is told that there is none.
 */
function gamesSource(
  db: Database,
  tournamentId: string,
  shown: (game: ListedGame) => GameListing | null,
): Source {
  const list = gameList(db, tournamentId);
  let last = 0;
  let whole: Uint8Array | undefined;
  /** Each game as text, and the number of its last change. */
  const texts = new Map<string, { text: string; frame: Uint8Array; changed: number }>();
  const removed = new Map<string, number>();
  // Each change has a number, from 1, and a viewer is known by the last one it has been sent.
  /** What brings a viewer up to `last` from `seen`. */
  const after = (seen: number) => {
    if (seen === 0)
      return [(whole ??= frame('games', `[${[...texts.values()].map((g) => g.text).join()}]`))];
    return [
      ...[...texts.values()].filter((game) => game.changed > seen).map((game) => game.frame),
      ...[...removed].filter(([, at]) => at > seen).map(([id]) => frame('gone', id)),
    ];
  };
  return {
    version: () => last,
    cursor() {
      let seen = 0;
      return () => {
        if (seen >= last) return [];
        const messages = after(seen);
        seen = last;
        return messages;
      };
    },
    async read() {
      const next = last + 1;
      let changed = last === 0;
      const ids = new Set<string>();
      const stored = await list.read();
      if (stored.length === 0) {
        const [tournament] = await db
          .select({ id: tournaments.id })
          .from(tournaments)
          .where(eq(tournaments.id, tournamentId));
        if (!tournament) return false;
      }
      for (const game of stored) {
        const { id } = game.listing;
        const seen = shown(game);
        if (!seen) continue;
        ids.add(id);
        const text = JSON.stringify(seen);
        if (texts.get(id)?.text === text) continue;
        texts.set(id, { text, frame: frame('game', text), changed: next });
        changed = true;
      }
      for (const id of [...texts.keys()].filter((id) => !ids.has(id))) {
        texts.delete(id);
        removed.set(id, next);
        changed = true;
      }
      if (changed) {
        last = next;
        whole = undefined;
      }
      return true;
    },
  };
}

/** Where the public's list of a tournament's games is kept, apart from its organizers'. */
const publicList = (tournamentId: string) => `public/${tournamentId}`;

export type LiveEvents = ReturnType<typeof createLiveEvents>;

export function createLiveEvents(
  db: Database,
  openListener: OpenListener,
  timings: Partial<LiveTimings> = {},
) {
  const { heartbeatMs, checkMs, checkTimeoutMs, retryMs } = { ...TIMINGS, ...timings };
  /** By the id of the game or the tournament watched, or by `publicList`. */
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
      await opened.listen(EVENTS_CHANNEL, (ids) => {
        for (const id of ids.split('/')) {
          feeds.get(id)?.pull();
          feeds.get(publicList(id))?.pull();
        }
      });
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

  function openFeed(id: string, source: Source): Feed {
    let stale = false;
    let reading = false;
    const feed: Feed = {
      source,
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
          const before = source.version();
          const there = await source.read();
          for (const viewer of [...feed.viewers]) {
            if (!there) viewer.end(source.gone);
            // Not for nothing new, which would put off the heartbeat of a quiet stream.
            else if (source.version() > before) viewer.wake();
          }
        }
      } catch (error) {
        console.error('Live updates: could not read what is watched.', error);
        // They connect again, and it is tried again.
        for (const viewer of [...feed.viewers]) viewer.end();
      }
      reading = false;
    };
    feeds.set(id, feed);
    feed.pull();
    return feed;
  }

  /** A stream of what happens to `id`, a game's events from the order `from` on. */
  function stream(id: string, sourceOf: () => Source, from = 1): ReadableStream<Uint8Array> {
    let feed: Feed | undefined;
    let next: () => Uint8Array[];
    let ended = false;
    let wake = () => {};
    let viewer: Viewer;

    const leave = () => {
      ended = true;
      wake();
      if (!feed?.viewers.delete(viewer) || feed.viewers.size > 0) return;
      if (feeds.get(id) === feed) feeds.delete(id);
      if (feeds.size === 0) stopListening();
    };

    return new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(`retry: ${RECONNECT_MS}\n`));
        controller.enqueue(clockFrame());
        if (closed) return controller.close();
        viewer = {
          wake: () => wake(),
          end: (message) => {
            leave();
            if (message) controller.enqueue(message);
            controller.close();
          },
        };
        feed = feeds.get(id) ?? openFeed(id, sourceOf());
        next = feed.source.cursor(from);
        feed.viewers.add(viewer);
        if (!listening) void startListening();
      },
      // Called when the viewer is ready for more. It has to send something.
      async pull(controller) {
        let messages: Uint8Array[] = [];
        // Since the last thing sent: being woken for nothing must not put it off.
        const due = Date.now() + heartbeatMs;
        while (!ended && (messages = next()).length === 0) {
          const quiet = await new Promise<boolean>((resolve) => {
            const heartbeat = setTimeout(() => resolve(true), due - Date.now());
            wake = () => {
              clearTimeout(heartbeat);
              resolve(false);
            };
          });
          if (quiet && !ended) return controller.enqueue(clockFrame());
        }
        if (ended) return;
        for (const message of messages) controller.enqueue(message);
      },
      cancel: leave,
    });
  }

  // No stream ends by itself while what it is about exists. Whoever calls has
  // already decided that this viewer may see it.
  return {
    /** A game's events from the order `from` on, its link, and `gone` if it is deleted. */
    streamGame: (ref: GameRef, from: number) => stream(ref.gameId, () => gameSource(db, ref), from),

    /** A tournament's games with what only its organizers may see. */
    streamOrganizerGames: (tournamentId: string) =>
      stream(tournamentId, () => gamesSource(db, tournamentId, forOrganizers)),

    /** The same games with nothing that anyone may not see. */
    streamPublicGames: (tournamentId: string) =>
      stream(publicList(tournamentId), () => gamesSource(db, tournamentId, forPublic)),

    /** Ends every stream, for the server to stop. */
    close() {
      closed = true;
      for (const feed of [...feeds.values()]) for (const viewer of [...feed.viewers]) viewer.end();
      stopListening();
    },
  };
}
