import { useEffect, useRef, useState } from 'react';
import type { GameEvent } from '@scorekeeper/core';
import {
  openOutbox,
  type DeliverEvents,
  type Outbox,
  type OutboxStatus,
} from '../state/eventOutbox';
import { useOnline } from './useOnline';

const NOTHING: OutboxStatus = { pending: [], offline: false, stopped: null, stored: true };

/**
 * Sends a tournament game's events to our server while it is mounted, and says how it is
 * going. Never for a local game. After a reload the game itself is rebuilt by the caller,
 * from the events of `loadTournamentGame`.
 *
 * @param events all of the game's, in order.
 * @param deliver has to be stable: a new one starts the outbox again.
 */
export function useEventOutbox(
  gameId: string,
  events: readonly GameEvent[],
  deliver: DeliverEvents,
): OutboxStatus {
  const online = useOnline();
  const outbox = useRef<Outbox | null>(null);
  const [known, setKnown] = useState({ gameId, status: NOTHING });

  useEffect(() => {
    const opened = openOutbox({
      gameId,
      deliver,
      onChange: (status) => setKnown({ gameId, status }),
    });
    outbox.current = opened;
    const onVisible = () => {
      if (document.visibilityState === 'visible') opened.wake();
    };
    window.addEventListener('online', opened.wake);
    window.addEventListener('pageshow', opened.wake);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      opened.close();
      window.removeEventListener('online', opened.wake);
      window.removeEventListener('pageshow', opened.wake);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [gameId, deliver]);

  // After the one above, so a new outbox is given the events too.
  useEffect(() => outbox.current?.update(events), [gameId, deliver, events]);

  const status = known.gameId === gameId ? known.status : NOTHING;
  return { ...status, offline: status.offline || !online };
}
