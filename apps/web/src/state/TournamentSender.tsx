import { useCallback } from 'react';
import type { GameEvent } from '@scorekeeper/core';
import { useEventOutbox } from '../hooks/useEventOutbox';
import type { DeliverEvents } from './eventOutbox';
import { sendGameEvents } from './tournamentsApi';
import type { TournamentEntry } from './tournamentEntries';

/** Sends one tournament game's events to our server for as long as it is mounted. */
export function TournamentSender({
  entry: { gameId, token },
  events,
}: {
  entry: TournamentEntry;
  /** Empty for a game that is not the one in hand: what is stored of it is sent. */
  events: readonly GameEvent[];
}) {
  const deliver = useCallback<DeliverEvents>(
    (batch, signal) => sendGameEvents(token, gameId, batch, signal),
    [token, gameId],
  );
  useEventOutbox(gameId, events, deliver);
  return null;
}
