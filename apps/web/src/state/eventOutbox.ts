import {
  MAX_EVENTS_PER_REQUEST,
  type EventBatchAnswer,
  type EventBatchRefusal,
} from '@scorekeeper/contracts';
import type { GameEvent } from '@scorekeeper/core';
import { clearSentGames, loadTournamentGame, saveTournamentGame } from './tournamentGameStorage';
import type { Answer } from './tournamentsApi';

/** The first and the longest wait before trying again when the events do not get through. */
const RETRY_MS = 2_000;
const MAX_RETRY_MS = 30_000;
/** A request with no answer by then is given up: on a dead connection it can hang for minutes. */
const TIMEOUT_MS = 20_000;

/**
 * Sends some events to wherever the game is. Status 0 is no answer, or one that is not our
 * server's (a venue wifi's sign-in page). `signal` aborts when it is no longer waited for.
 */
export type DeliverEvents = (
  events: readonly GameEvent[],
  signal: AbortSignal,
) => Promise<Answer<EventBatchAnswer>>;

/** Why nothing else will be sent: waiting does not change it. */
export type OutboxStop =
  | Exclude<EventBatchRefusal, { reason: 'gap' }>
  /** The request itself was turned away, whatever was in it. */
  | { reason: 'rejected'; status: number };

export interface OutboxStatus {
  /** What the server is not known to have, in order. */
  pending: readonly GameEvent[];
  /** The last try did not get through, and there will be another. */
  offline: boolean;
  /** Null while it is sending, or would be if there were anything to send. */
  stopped: OutboxStop | null;
  /** False when the phone could not store the game, which then lives only in memory. */
  stored: boolean;
}

export interface Outbox {
  /** The game's events so far, all of them. A list that is not longer changes nothing. */
  update: (events: readonly GameEvent[]) => void;
  /** Tries now instead of waiting: the connection is back, or someone is looking. */
  wake: () => void;
  close: () => void;
}

const isTemporary = (status: number) => status === 0 || status === 429 || status >= 500;

/**
 * Takes a game's events to the server, in order and one request at a time, for as long as
 * it takes. It goes on from what this phone had stored of the game, and stores each event
 * before sending it.
 *
 * Sending twice is harmless (`appendEvents` in apps/server/src/gameEvents.ts), so whenever
 * it is not known whether a batch arrived, it is sent again.
 */
export function openOutbox({
  gameId,
  deliver,
  onChange,
}: {
  gameId: string;
  deliver: DeliverEvents;
  onChange: (status: OutboxStatus) => void;
}): Outbox {
  const kept = loadTournamentGame(gameId);
  let events = kept?.events ?? [];
  let confirmed = kept?.confirmed ?? 0;
  // Only losing control outlives a reload: a new version of the app or of the server can
  // solve the other reasons, so those are asked about again.
  let stopped: OutboxStop | null =
    kept?.lostControlTo != null ? { reason: 'wrongControl', control: kept.lostControlTo } : null;
  let offline = false;
  let stored = true;

  let batchSize = MAX_EVENTS_PER_REQUEST;
  let retryMs = RETRY_MS;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let request: AbortController | null = null;
  let wokenMeanwhile = false;
  let closed = false;

  const publish = () => onChange({ pending: events.slice(confirmed), offline, stopped, stored });
  const save = () => {
    const lostControlTo = stopped?.reason === 'wrongControl' ? stopped.control : null;
    const control = kept?.control;
    stored = saveTournamentGame(gameId, { events, confirmed, lostControlTo, control });
  };

  /** Status 0 when no answer came in time. */
  const ask = async (batch: readonly GameEvent[]): Promise<Answer<EventBatchAnswer>> => {
    const asking = new AbortController();
    request = asking;
    const givenUp = new Promise<Answer<EventBatchAnswer>>((resolve) =>
      asking.signal.addEventListener('abort', () => resolve({ ok: false, status: 0 })),
    );
    const timeout = setTimeout(() => asking.abort(), TIMEOUT_MS);
    try {
      return await Promise.race([deliver(batch, asking.signal), givenUp]);
    } catch {
      return { ok: false, status: 0 };
    } finally {
      clearTimeout(timeout);
      request = null;
    }
  };

  const tryLater = () => {
    offline = true;
    const waitMs = wokenMeanwhile ? 0 : retryMs;
    retryMs = wokenMeanwhile ? RETRY_MS : Math.min(retryMs * 2, MAX_RETRY_MS);
    retry = setTimeout(() => void send(), waitMs);
  };

  /**
   * A batch is refused whole, though the server may have its first events (an answer that
   * was lost) or want them. So smaller ones are tried until the event refused is alone:
   * what is pending then is exactly what the server does not have.
   */
  const refused = (batch: readonly GameEvent[], reason: OutboxStop) => {
    if (batch.length > 1) batchSize = Math.floor(batch.length / 2);
    else stopped = reason;
  };

  const take = (batch: readonly GameEvent[], answer: Answer<EventBatchAnswer>) => {
    if (!answer.ok && isTemporary(answer.status)) return tryLater();
    offline = false;
    retryMs = RETRY_MS;
    if (!answer.ok) return refused(batch, { reason: 'rejected', status: answer.status });
    if (answer.data.ok) {
      confirmed = batch[batch.length - 1].order;
    } else if (answer.data.reason === 'gap') {
      // The server has less than it said, as after restoring a backup. A gap further on
      // than what was sent makes no sense, and going there would skip events.
      if (answer.data.missingFrom > confirmed) return tryLater();
      confirmed = answer.data.missingFrom - 1;
    } else {
      refused(batch, answer.data);
    }
  };

  const send = async () => {
    clearTimeout(retry);
    retry = undefined;
    while (!closed && !stopped && !retry && !request && confirmed < events.length) {
      wokenMeanwhile = false;
      const batch = events.slice(confirmed, confirmed + batchSize);
      const before = confirmed;
      const answer = await ask(batch);
      if (closed) return;
      take(batch, answer);
      if (confirmed !== before || stopped) save();
      publish();
    }
  };

  clearSentGames(gameId);
  publish();
  void send();

  return {
    update: (all) => {
      if (closed || all.length <= events.length) return;
      events = all;
      save();
      publish();
      // While it waits to try again, a new event waits too.
      if (!retry) void send();
    },
    wake: () => {
      wokenMeanwhile = true;
      if (!retry) return;
      retryMs = RETRY_MS;
      void send();
    },
    close: () => {
      closed = true;
      clearTimeout(retry);
      request?.abort();
    },
  };
}
