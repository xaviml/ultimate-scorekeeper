import { awayZone, formatDate } from './dateFormat';
import { reviveGameState } from './persistence';
import type { GameState } from '@scorekeeper/core';

const STORAGE_KEY = 'ultimate-scorekeeper:game-history';

/**
 * How many games the archive keeps. A stored game is the whole `GameState` — log,
 * points, roster, config — which is tens of KB for a heavily tracked game, and
 * localStorage is ~5 MB for the whole origin (the saved teams and the UI
 * preferences live there too). Fifty games is more than a season of tournaments
 * and leaves the quota a wide margin; past that the oldest game drops out.
 */
export const HISTORY_LIMIT = 50;

/**
 * Every finished or left game this device recorded, newest first.
 *
 * The archive stores whole states rather than a summary, because the report is a
 * pure read of one: everything it draws — the stat tables, the possession ledger,
 * the full log, the shareable image — comes out of `GameState` and nothing else, so
 * storing the state is what makes a game from last month open exactly as it did on
 * the day. It is `localStorage`, unlike the game in progress (`persistence.ts`,
 * sessionStorage, per-tab): the whole point is that it survives the app closing.
 *
 * Nothing here throws. Storage is unavailable in private mode and on a full quota,
 * and an archive that fails to save must never take the game down with it.
 */
export function loadGameHistory(): GameState[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const stored = JSON.parse(raw) as GameState[];
    if (!Array.isArray(stored)) return [];
    // Revived one at a time for the same reason the in-progress game is: a game
    // filed by an older build predates whatever fields have been added since, and
    // the report reads straight through them. One at a time, and a game that cannot
    // be revived is dropped on its own: reviving them all in a single `.map` would
    // let one corrupt entry fail the whole load, and the next save would then write
    // over an empty archive and erase every good game with it.
    const games: GameState[] = [];
    for (const entry of stored) {
      try {
        const game = reviveGameState(entry);
        // Reads the log, so a game whose log is broken throws here, on its own,
        // rather than in the sort below, where it would take the rest with it.
        gameStartedAtMs(game);
        if (Array.isArray(game.points)) games.push(game);
      } catch {
        /* one corrupt game is dropped; the rest of the archive survives */
      }
    }
    return sortNewestFirst(games);
  } catch {
    return [];
  }
}

function write(games: GameState[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(games));
  } catch {
    /* storage unavailable (private mode, quota, ...) — the game itself is unaffected */
  }
}

/**
 * Whether a game belongs in the archive right now: one the scoreline (or a cap)
 * finished, or one the volunteer left from the header menu (END_GAME). Leaving pauses
 * the clock rather than finishing the game, but it is the volunteer saying "this is
 * where it ended", so the afternoon is worth keeping. An unfinished game only reaches
 * phase 'report' through END_GAME — OPEN_REPORT needs 'finished', and the live report
 * is a layer over phase 'game' — so the phase is the whole test for having left.
 *
 * What stays out is a game that started and was simply never ended: closed mid-point,
 * or resumed from the report and abandoned there. A game left and then resumed keeps
 * the record it was filed with when it was left, exactly as a finished game whose
 * final goal is undone does, and is overwritten when it ends again.
 *
 * The 'gameStart' entry is what "started" means, so a game that never got past its
 * pull can't be filed by any path.
 */
export function shouldArchiveGame(state: GameState): boolean {
  if (!state.log.some((e) => e.type === 'gameStart')) return false;
  return state.status === 'finished' || state.phase === 'report';
}

/**
 * Files a finished or left game, or overwrites the record of one already filed.
 *
 * Identity is `state.id`, which the game carries from the moment it was set up, so
 * a game corrected after the final whistle — a mis-tapped goal undone from the
 * dashboard, an attribution fixed in the log — replaces its own record rather than
 * filing a second copy of the same afternoon.
 *
 * The caller decides when a game qualifies (see GameProvider, which asks
 * shouldArchiveGame). This function is deliberately not that judgement — it is the
 * writer, and the archive should be able to hold whatever a caller hands it.
 */
export function saveGameToHistory(state: GameState): void {
  const all = loadGameHistory();
  const idx = all.findIndex((g) => g.id === state.id);
  if (idx >= 0) all[idx] = state;
  else all.push(state);
  // Newest first, then the tail past the limit falls off — so the game just saved
  // can never be the one dropped, whatever order the archive was written in.
  write(sortNewestFirst(all).slice(0, HISTORY_LIMIT));
}

export function deleteGameFromHistory(id: string): void {
  write(loadGameHistory().filter((g) => g.id !== id));
}

/**
 * When the game kicked off, in epoch ms — the 'gameStart' log entry, which every
 * game that reached 'finished' has. Games are filed and grouped by this rather than
 * by when they ended: a tournament game that runs past midnight belongs to the day
 * it was played. Falls back to the last entry's timestamp so a state that somehow
 * lost its start still sorts sanely instead of landing in 1970.
 */
export function gameStartedAtMs(state: GameState): number {
  const start = state.log.find((e) => e.type === 'gameStart');
  if (start) return start.atMs;
  return state.log[state.log.length - 1]?.atMs ?? 0;
}

function sortNewestFirst(games: GameState[]): GameState[] {
  return [...games].sort((a, b) => gameStartedAtMs(b) - gameStartedAtMs(a));
}

export interface GameHistoryGroup {
  /** Calendar day where the games were played, `YYYY-MM-DD` — not what is displayed. */
  key: string;
  /** The first game of that day and its zone, so the heading can be formatted in the user's language. */
  atMs: number;
  timeZone: string | undefined;
  games: GameState[];
}

/**
 * The archive as the list draws it: one group per calendar day, days newest first
 * and games newest first inside each. Grouping is done here rather than in the
 * component so the "which day is this game on" rule lives next to the sort that
 * assumes it.
 *
 * The day is the one where the game was played, like the time in its row. Games from
 * distant zones can therefore alternate between two days, so a day is looked up rather
 * than expected to be the last one, and the days are sorted at the end.
 */
export function groupGamesByDate(games: GameState[]): GameHistoryGroup[] {
  const groups = new Map<string, GameHistoryGroup>();
  for (const game of games) {
    const atMs = gameStartedAtMs(game);
    const timeZone = awayZone(atMs, game.timeZone);
    const key = formatDate(atMs, timeZone).split('/').reverse().join('-');
    const group = groups.get(key);
    if (group) group.games.push(game);
    else groups.set(key, { key, atMs, timeZone, games: [game] });
  }
  return [...groups.values()].sort((a, b) => b.key.localeCompare(a.key));
}
