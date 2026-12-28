import { gameHasEnded, MAX_CATCH_UP_SECONDS, PROLONGED_STOPPAGE_SECONDS } from './gameReducer';
import type { GameState, TeamId } from './types';

/**
 * What a list says of a game: who plays, the score and the clock. It is worked out from
 * the game's events wherever they are, and sent to whoever only wants the list, who can
 * keep its clock running without them.
 */
export interface GameSummary {
  teams: Record<TeamId, { name: string; color: string }>;
  scores: Record<TeamId, number>;
  /** As it was typed: it may be empty. */
  field: string;
  /** `left`: ended from the menu, before the score decided it. Play may be resumed. */
  status: 'inProgress' | 'left' | 'finished';
  /** Null while no kickoff has happened or been scheduled. */
  startedAtMs: number | null;
  /** See `GameState.timeZone`. */
  timeZone?: string;
  clock: SummaryClock;
}

/**
 * The game clock, said so that it changes only when something happens to it and not with
 * every second. Read it with `clockSeconds`. Instants are on the scorekeeper's clock.
 */
export type SummaryClock =
  | { running: false; seconds: number }
  /**
   * `zeroAtMs` is when it reads 0, still to come before a scheduled kickoff. At
   * `stopsAtMs` it stops by itself, if nothing happens before: an open stoppage.
   */
  | { running: true; zeroAtMs: number; stopsAtMs: number | null };

const SECOND = 1000;

/** The summary of a game, or null before its first event, when it has no teams yet. */
export function gameSummary(state: GameState): GameSummary | null {
  if (state.phase === 'config') return null;
  const { config, log, startingAtMs } = state;
  const team = ({ name, color }: { name: string; color: string }) => ({ name, color });
  return {
    teams: { A: team(config.teams.A), B: team(config.teams.B) },
    scores: { ...state.scores },
    field: config.fieldNumber,
    status: gameHasEnded(state) ? 'finished' : state.phase === 'report' ? 'left' : 'inProgress',
    startedAtMs: log.find((row) => row.type === 'gameStart')?.atMs ?? startingAtMs,
    ...(state.timeZone !== undefined && { timeZone: state.timeZone }),
    clock: summaryClock(state),
  };
}

function summaryClock(state: GameState): SummaryClock {
  const { status, gameSeconds, clockAnchorMs, startingAtMs, pendingStoppage } = state;
  // A finished game's clock goes on underneath, in case the last goal is undone.
  const end =
    status === 'finished' ? [...state.log].reverse().find((row) => row.type === 'gameEnd') : null;
  if (end) return { running: false, seconds: end.gameSeconds };
  if (clockAnchorMs === null || status === 'notStarted' || status === 'paused')
    return { running: false, seconds: gameSeconds };
  if (status === 'awaitingStart') {
    // The second that reaches the kickoff is already counted (see `tickOnce`).
    const wait = Math.ceil((startingAtMs! - clockAnchorMs) / SECOND) - 1;
    return { running: true, zeroAtMs: clockAnchorMs + wait * SECOND, stopsAtMs: null };
  }
  return {
    running: true,
    zeroAtMs: clockAnchorMs - gameSeconds * SECOND,
    stopsAtMs: pendingStoppage
      ? clockAnchorMs + (PROLONGED_STOPPAGE_SECONDS - pendingStoppage.elapsedSeconds) * SECOND
      : null,
  };
}

/**
 * What the clock reads at `atMs`: 0 until the kickoff. One that nobody stopped, of a game
 * left open, goes no further than a game follows a device that is away.
 */
export function clockSeconds(clock: SummaryClock, atMs: number): number {
  if (!clock.running) return clock.seconds;
  const seconds = Math.floor((Math.min(atMs, clock.stopsAtMs ?? atMs) - clock.zeroAtMs) / SECOND);
  return Math.min(Math.max(seconds, 0), MAX_CATCH_UP_SECONDS);
}
