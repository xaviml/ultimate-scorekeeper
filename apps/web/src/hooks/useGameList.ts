import type { OrganizerGame } from '@scorekeeper/contracts';
import { useCallback, useEffect, useState } from 'react';
import { openLiveStream } from '../state/liveStream';
import { fetchGames, gamesLivePath } from '../state/tournamentsApi';
import { useAnswer } from './useAnswer';

/**
 * A tournament's games, kept up to date over one connection while the page is `active`.
 * The first list is asked for like any other page's data, so that a refusal is told the
 * same way; from then on the stream has the last word.
 */
export function useGameList(tournamentId: string, active: boolean, onExpired: () => void) {
  const load = useCallback(() => fetchGames(tournamentId), [tournamentId]);
  const { answer, retry } = useAnswer(load, onExpired, active);
  const [live, setLive] = useState<OrganizerGame[]>();
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [lost, setLost] = useState(false);

  const loaded = answer?.ok === true;
  const games = live ?? (answer?.ok ? answer.data : undefined);

  const forget = useCallback(
    (id: string) => setLive((current) => (current ?? games)?.filter((game) => game.id !== id)),
    [games],
  );

  useEffect(() => {
    if (!active || !loaded) return;
    return openLiveStream(() => gamesLivePath(tournamentId), {
      messages: {
        games: (data) => setLive(JSON.parse(data) as OrganizerGame[]),
        game: (data) => {
          const changed = JSON.parse(data) as OrganizerGame;
          setLive((current) => [
            ...(current ?? []).filter((game) => game.id !== changed.id),
            changed,
          ]);
        },
        gone: (id) => setLive((current) => current?.filter((game) => game.id !== id)),
      },
      onClock: setClockOffsetMs,
      onConnection: (up) => setLost(!up),
      // The list says why, to the organizer or to `onExpired`.
      onRefused: retry,
    });
  }, [tournamentId, active, loaded, retry]);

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
