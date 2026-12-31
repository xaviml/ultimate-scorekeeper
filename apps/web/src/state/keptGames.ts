import { replayGame, type GameEvent, type GameReplay, type GameState } from '@scorekeeper/core';

/**
 * The local games being played, kept in localStorage so that closing the app does not lose
 * them: the same events that `persistence.ts` keeps in the tab, written with them. Setup
 * offers them when the app is opened with no game in hand (`hooks/useKeptGames.ts`). A
 * tournament's game is never here (see tournamentGameStorage.ts).
 *
 * Each game has a key of its own, so one that cannot be read, or another tab scoring
 * another game, takes nothing from the rest. Nothing here throws.
 */
const PREFIX = 'ultimate-scorekeeper:local-game:';
/**
 * How long after its last event a game is offered. Long enough for one stopped in the
 * evening to be finished the next day. Its clock counts the time away as after a reload,
 * so no more than `MAX_CATCH_UP_SECONDS`, and nothing if it was paused.
 */
const KEEP_MS = 24 * 60 * 60 * 1000;

/** What is stored of a game in hand, in the tab and here. */
export interface StoredGame {
  id: string;
  events: readonly GameEvent[];
}

export const keptGameKey = (gameId: string) => PREFIX + gameId;

/** Whether a game has kicked off and nobody has ended it. */
export const isBeingPlayed = ({ phase, status, log }: GameState) =>
  phase === 'game' && status !== 'finished' && log.some((row) => row.type === 'gameStart');

/** `stored` is a `StoredGame` as text. If it does not fit, what was kept before stays. */
export function keepGame(gameId: string, stored: string): void {
  try {
    localStorage.setItem(keptGameKey(gameId), stored);
  } catch {
    /* storage unavailable or full: the game goes on in its tab, as it would without this */
  }
}

export function forgetKeptGame(gameId: string): void {
  try {
    localStorage.removeItem(keptGameKey(gameId));
  } catch {
    /* storage unavailable: there is nothing to forget */
  }
}

/** The events under a key, or none for something that is not a game. */
function readEvents(key: string): readonly GameEvent[] {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<StoredGame> | null;
    return Array.isArray(stored?.events) ? stored.events : [];
  } catch {
    return [];
  }
}

/** A kept game, or null for one this build cannot read or that is not being played. */
function rebuild(gameId: string, events: readonly GameEvent[]): GameReplay | null {
  try {
    const game = replayGame(gameId, events);
    return isBeingPlayed(game.state) ? game : null;
  } catch {
    return null;
  }
}

/**
 * The game a tab has, as it went on in another: a browser can bring back a tab closed long
 * ago, with its game as it was then. Null when there is nothing newer.
 */
export function keptSince({ id, events }: StoredGame): GameReplay | null {
  const kept = readEvents(keptGameKey(id));
  const last = events.length - 1;
  return kept.length > events.length && kept[last]?.id === events[last]?.id
    ? rebuild(id, kept)
    : null;
}

/** The games that can be gone on with, the latest first. Drops those it is too late for. */
export function loadKeptGames(): GameReplay[] {
  const lastAtMs = (events: readonly GameEvent[]) => events[events.length - 1]?.atMs;
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .flatMap((key) => {
        const events = readEvents(key);
        // Either way from now, for a device whose clock was wrong. Never true of no events.
        if (Math.abs(Date.now() - lastAtMs(events)) < KEEP_MS)
          // One that cannot be rebuilt stays until then: a newer version may know how.
          return rebuild(key.slice(PREFIX.length), events) ?? [];
        localStorage.removeItem(key);
        return [];
      })
      .sort((a, b) => lastAtMs(b.events) - lastAtMs(a.events));
  } catch {
    return [];
  }
}
