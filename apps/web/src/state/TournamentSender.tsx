import { useCallback, useEffect } from 'react';
import type { GameEvent } from '@scorekeeper/core';
import { useEventOutbox } from '../hooks/useEventOutbox';
import type { DeliverEvents, OutboxStatus } from './eventOutbox';
import { sendGameEvents } from './tournamentsApi';
import type { TournamentEntry } from './tournamentEntries';

/** Sends one tournament game's events to our server for as long as it is mounted. */
export function TournamentSender({
  entry: { gameId, token },
  events,
  onStatus,
}: {
  entry: TournamentEntry;
  /** Empty for a game that is not the one in hand: what is stored of it is sent. */
  events: readonly GameEvent[];
  /** Has to be stable. */
  onStatus?: (gameId: string, status: OutboxStatus) => void;
}) {
  const deliver = useCallback<DeliverEvents>(
    (batch, signal) => sendGameEvents(token, gameId, batch, signal),
    [token, gameId],
  );
  const { pending, offline, stopped, stored } = useEventOutbox(gameId, events, deliver);
  useEffect(
    () => onStatus?.(gameId, { pending, offline, stopped, stored }),
    [onStatus, gameId, pending, offline, stopped, stored],
  );
  return null;
}
