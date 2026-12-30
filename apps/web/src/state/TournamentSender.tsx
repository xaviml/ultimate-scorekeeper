import { useCallback, useEffect } from 'react';
import type { GameEvent } from '@scorekeeper/core';
import { useEventOutbox } from '../hooks/useEventOutbox';
import type { DeliverEvents, OutboxStatus } from './eventOutbox';
import { sendGameEvents } from './tournamentsApi';
import type { TournamentEntry } from './tournamentEntries';

/** Sends one tournament game's events to our server for as long as it is mounted. */
export function TournamentSender({
  entry: { gameId, token, control = 1, ownLink },
  events,
  onStatus,
}: {
  entry: TournamentEntry;
  /** Empty for a game that is not the one in hand: what is stored of it is sent. */
  events: readonly GameEvent[];
  /** Has to be stable. */
  onStatus?: (key: string, status: OutboxStatus) => void;
}) {
  const deliver = useCallback<DeliverEvents>(
    async (batch, signal) => {
      const answer = await sendGameEvents(token, gameId, batch, signal);
      // A game's own link is removed only with its game, a revoked one being kept: for
      // one of those, no such link means no such game.
      return ownLink && !answer.ok && answer.status === 404
        ? { ok: true, data: { ok: false, reason: 'noSuchGame' } }
        : answer;
    },
    [token, gameId, ownLink],
  );
  const { pending, offline, stopped, stored } = useEventOutbox(gameId, events, deliver);
  useEffect(
    () => onStatus?.(`${gameId}:${control}`, { pending, offline, stopped, stored }),
    [onStatus, gameId, control, pending, offline, stopped, stored],
  );
  return null;
}
