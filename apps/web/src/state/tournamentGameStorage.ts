import type { GameEvent } from '@scorekeeper/core';

/**
 * The tournament games scored on this phone: their events and how many of them our server
 * is known to have. In localStorage, so that closing the browser with events still to be
 * sent does not lose them. A local game is never here (see persistence.ts).
 *
 * Each game has a key of its own, so one that cannot be read, or another tab scoring
 * another game, takes nothing from the rest. Nothing here throws.
 */
const PREFIX = 'ultimate-scorekeeper:tournament-game:';
/** How long a game stays after its last change once all of it was sent, for a reload. */
const KEEP_SENT_MS = 24 * 60 * 60 * 1000;

export interface TournamentGame {
  /** All of the game's events: the one of order `n` is at `n - 1`. */
  events: readonly GameEvent[];
  /** The server has the events up to this order. */
  confirmed: number;
  /** The game's control number once this phone was told it had lost it. */
  lostControlTo: number | null;
}

interface StoredGame extends TournamentGame {
  savedAtMs: number;
}

const isEventAt = (event: Partial<GameEvent> | null, index: number) =>
  event?.order === index + 1 &&
  typeof event.id === 'string' &&
  typeof event.atMs === 'number' &&
  typeof event.action?.type === 'string';

function read(key: string): StoredGame | null {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<StoredGame> | null;
    if (!Array.isArray(stored?.events) || !stored.events.every(isEventAt)) return null;
    const { events, confirmed, lostControlTo, savedAtMs } = stored;
    const counted = Number.isInteger(confirmed) && confirmed! >= 0 && confirmed! <= events.length;
    return {
      events,
      // Sending again what the server has is harmless; skipping what it lacks is not.
      confirmed: counted ? confirmed! : 0,
      lostControlTo: typeof lostControlTo === 'number' ? lostControlTo : null,
      savedAtMs: typeof savedAtMs === 'number' ? savedAtMs : 0,
    };
  } catch {
    return null;
  }
}

export function loadTournamentGame(gameId: string): TournamentGame | null {
  const stored = read(PREFIX + gameId);
  if (!stored) return null;
  const { events, confirmed, lostControlTo } = stored;
  return { events, confirmed, lostControlTo };
}

const listeners = new Set<() => void>();

/** Called when a game is stored, here or in another tab. */
export function subscribeTournamentGames(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/**
 * Whether the server has confirmed every event of a tournament game. One that is no longer
 * stored counts, since only a game sent whole is removed (see `removeSentGames`).
 */
export function isSentWhole(gameId: string): boolean {
  const key = PREFIX + gameId;
  try {
    if (localStorage.getItem(key) === null) return true;
  } catch {
    return false;
  }
  const game = read(key);
  return game !== null && game.confirmed >= game.events.length;
}

/** False when it could not be stored: the game goes on, but closing the tab would lose it. */
export function saveTournamentGame(gameId: string, game: TournamentGame): boolean {
  const key = PREFIX + gameId;
  // Events are only ever added, so a longer list of the same game is not replaced: it is
  // from the tab scoring it, and this one is from a tab that is only sending it.
  const before = read(key);
  const last = game.events.length - 1;
  const longer =
    before &&
    before.events.length > game.events.length &&
    before.events[last]?.id === game.events[last]?.id;
  const stored: StoredGame = {
    ...game,
    events: longer ? before.events : game.events,
    savedAtMs: Date.now(),
  };
  const text = JSON.stringify(stored);
  const write = () => {
    try {
      localStorage.setItem(key, text);
      listeners.forEach((listener) => listener());
      return true;
    } catch {
      return false;
    }
  };
  if (write()) return true;
  // Most likely it is full, and games the server already has are what can go.
  removeSentGames(key, 0);
  return write();
}

/** Forgets a game, whatever was not sent included. */
export function forgetTournamentGame(gameId: string): void {
  try {
    localStorage.removeItem(PREFIX + gameId);
  } catch {
    /* storage unavailable: there is nothing to forget */
  }
}

/** Makes room: games sent whole and not touched for a day. One with unsent events stays. */
export function clearSentGames(currentGameId: string): void {
  removeSentGames(PREFIX + currentGameId, KEEP_SENT_MS);
}

function removeSentGames(exceptKey: string, unchangedForMs: number): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(PREFIX) || key === exceptKey) continue;
      // One that cannot be read stays: a newer version of the app may know how.
      const game = read(key);
      if (!game || game.confirmed < game.events.length) continue;
      if (Date.now() - game.savedAtMs >= unchangedForMs) localStorage.removeItem(key);
    }
  } catch {
    /* storage unavailable */
  }
}
