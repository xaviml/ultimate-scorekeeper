import type { OrganizerGame } from '@scorekeeper/contracts';
import { useCallback } from 'react';
import { fetchGames, gamesLivePath } from '../state/tournamentsApi';
import { useAnswer } from './useAnswer';
import { useLiveGameList } from './useLiveGameList';

/**
 * A tournament's games, kept up to date over one connection while the page is `active`.
 * The first list is asked for like any other page's data, so that a refusal is told the
 * same way; from then on the stream has the last word.
 */
export function useGameList(tournamentId: string, active: boolean, onExpired: () => void) {
  const load = useCallback(() => fetchGames(tournamentId), [tournamentId]);
  const { answer, retry } = useAnswer(load, onExpired, active);
  const loaded = answer?.ok === true;
  // A refusal is said by the list, to the organizer or to `onExpired`.
  const {
    games: live,
    setGames: setLive,
    clockOffsetMs,
    lost,
  } = useLiveGameList<OrganizerGame>(gamesLivePath(tournamentId), active && loaded, retry);
  const games = live ?? (answer?.ok ? answer.data : undefined);

  const forget = useCallback(
    (id: string) => setLive((current) => (current ?? games)?.filter((game) => game.id !== id)),
    [games, setLive],
  );

  return {
    /** Undefined until they are loaded. */
    games,
    /** The status our server refused them with, if it did. */
    refused: answer && !answer.ok ? answer.status : null,
    retry,
    /** Takes one that has been deleted out of the list, without waiting to be told. */
    forget,
    clockOffsetMs,
    /** The connection is down, and being tried again. */
    lost,
  };
}
