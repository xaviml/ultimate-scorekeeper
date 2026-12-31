import { createContext, useContext, type Dispatch } from 'react';
import type { Occurrence } from './assistOccurrence';
import type { Action, GameEvent, GameReplay, GameState } from '@scorekeeper/core';
import type { OutboxStatus } from './eventOutbox';
import type { EntryNames, TournamentEntry } from './tournamentEntries';

export const StateCtx = createContext<GameState | null>(null);
export const DispatchCtx = createContext<Dispatch<Action> | null>(null);
/**
 * The message currently holding the assistance bar and the signal card, or null.
 *
 * One context for both, rather than a transient computed inside each: they show two
 * halves of the same announcement, and only a shared queue keeps the words and the
 * hand signal on the same item. Null outside a game — nothing has happened yet.
 */
export const AssistCtx = createContext<Occurrence | null>(null);

/**
 * The game actually in hand, whatever a screen is reading. Match history shows an
 * archived game by providing it as `StateCtx` with a dispatch that does nothing, so
 * anything about the *current* game opened from inside it — the app menu's "Start
 * new game" — reads this instead. Provided once, by GameProvider, and never overridden.
 */
export const CurrentGameCtx = createContext<{
  state: GameState;
  dispatch: Dispatch<Action>;
  /** Takes in hand a local game that was being played when the app was closed. */
  goOn: (game: GameReplay) => void;
} | null>(null);

export function useCurrentGame() {
  const c = useContext(CurrentGameCtx);
  if (!c) throw new Error('useCurrentGame outside GameProvider');
  return c;
}

export function useGame(): GameState {
  const s = useContext(StateCtx);
  if (!s) throw new Error('useGame outside GameProvider');
  return s;
}
export function useGameDispatch(): Dispatch<Action> {
  const d = useContext(DispatchCtx);
  if (!d) throw new Error('useGameDispatch outside GameProvider');
  return d;
}
export function useAssist(): Occurrence | null {
  return useContext(AssistCtx);
}

/** The tournament games of this phone (see tournamentEntries.ts). Provided by GameProvider. */
export const TournamentCtx = createContext<{
  entries: readonly TournamentEntry[];
  /** Whether the game in hand is one of them. */
  inTournament: boolean;
  /** Takes a tournament game in hand, one just registered or one to go on with. */
  open: (game: GameReplay, entry: TournamentEntry) => void;
  /**
   * A link that replaced another sends what the games of its division have left, or, for a
   * prepared game's link (`gameId`), what that game has left. It also says what the
   * tournament and the division are called now.
   */
  adopt: (divisionId: string, token: string, names: EntryNames, gameId?: string) => void;
  /** Takes over a game another phone was scoring, with the events the server gave. */
  take: (game: GameReplay, entry: TournamentEntry) => void;
  /** The game this phone or tab has last had to let go of, to another. */
  released: string | null;
} | null>(null);

export function useTournament() {
  const c = useContext(TournamentCtx);
  if (!c) throw new Error('useTournament outside GameProvider');
  return c;
}

/** The game in hand when it is a tournament's, and how sending it is going. */
export const TournamentGameCtx = createContext<{
  entry: TournamentEntry;
  events: readonly GameEvent[];
  /** Null until its outbox has said. */
  sending: OutboxStatus | null;
} | null>(null);

export const useTournamentGame = () => useContext(TournamentGameCtx);
