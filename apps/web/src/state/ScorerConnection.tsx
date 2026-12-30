import { useEffect } from 'react';
import { openLiveStream } from './liveStream';
import type { TournamentEntry } from './tournamentEntries';
import { linkEventsPath, sayAlive } from './tournamentsApi';

/** How often the phone with control says it is there (the server allows for two missed). */
export const ALIVE_MS = 10_000;

/** Past any game's last event: the stream is only for who has control. */
const NO_EVENTS_FROM = 2 ** 31 - 1;

/**
 * What the phone scoring a tournament game keeps up with our server while the game is in
 * hand, besides sending its events: it says it is there, and listens for another phone
 * taking the game over.
 */
export function ScorerConnection({
  entry,
  onControl,
}: {
  entry: TournamentEntry;
  /** Has to be stable. The key is the game's and the control number this phone holds. */
  onControl: (key: string, control: number) => void;
}) {
  const { gameId, token, control = 1 } = entry;

  useEffect(() => {
    const say = () => void sayAlive(token, gameId, control);
    say();
    const timer = setInterval(say, ALIVE_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') say();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', say);
    const close = openLiveStream(() => `${linkEventsPath(token, gameId)}?from=${NO_EVENTS_FROM}`, {
      messages: { control: (data) => onControl(`${gameId}:${control}`, Number(data)) },
      onClock: () => {},
      onConnection: () => {},
      onRefused: () => {},
    });
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', say);
      close();
    };
  }, [gameId, token, control, onControl]);

  return null;
}
