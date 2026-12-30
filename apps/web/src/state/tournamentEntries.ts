import { loadGameHistory } from './gameHistory';
import { loadTournamentGame } from './tournamentGameStorage';

/**
 * Which of this phone's games are a tournament's, and the scorekeeper link each one is
 * sent with. A game with no entry is a local one, and never reaches our server. Their
 * events are in tournamentGameStorage.ts. In localStorage, the latest last.
 */
export const ENTRIES_KEY = 'ultimate-scorekeeper:tournament-entries';

/** What the game screen calls the tournament and the division. */
export interface EntryNames {
  tournament: string;
  division: string;
}

/** Games stored before the names were kept have none. */
export interface TournamentEntry extends Partial<EntryNames> {
  gameId: string;
  token: string;
  divisionId: string;
  /** The tournament's, for the game's public address. Entries from before it have none. */
  slug?: string;
  /** The link is this game's own, a prepared one's, rather than its division's. */
  ownLink?: boolean;
  /** The scorekeeper moved on to a new game: this one is no longer offered to continue. */
  left?: boolean;
  /** The control number this phone scores it with. 1 unless it has taken it over. */
  control?: number;
  /** Another phone has taken it over. */
  lost?: boolean;
}

/** Every entry stored, whether or not its game still is. */
export function readEntries(): TournamentEntry[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(ENTRIES_KEY) ?? '[]');
    return Array.isArray(stored) ? (stored as TournamentEntry[]) : [];
  } catch {
    return [];
  }
}

/** The entries with one added, or changed where it was. */
export const withEntry = (all: readonly TournamentEntry[], entry: TournamentEntry) =>
  all.some((e) => e.gameId === entry.gameId)
    ? all.map((e) => (e.gameId === entry.gameId ? entry : e))
    : [...all, entry];

function write(entries: readonly TournamentEntry[]): void {
  try {
    localStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
  } catch {
    /* storage unavailable: the game is known to be a tournament's while the app is open */
  }
}

/** Read and written one entry at a time, so that another tab's are kept. */
export const saveEntry = (entry: TournamentEntry) => write(withEntry(readEntries(), entry));

/**
 * The entries, without those of games this phone no longer has: not stored to be sent, not
 * in match history and not in hand.
 */
export function loadEntries(currentGameId: string): TournamentEntry[] {
  const all = readEntries();
  const inHistory = new Set(loadGameHistory().map((game) => game.id));
  const kept = all.filter(
    ({ gameId }) => gameId === currentGameId || inHistory.has(gameId) || loadTournamentGame(gameId),
  );
  if (kept.length < all.length) write(kept);
  return kept;
}
