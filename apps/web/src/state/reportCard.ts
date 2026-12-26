/**
 * The report's shared text: the team figures (`teamStatRows`), the line over the
 * score (`reportMeta`), who lost (`gameLoser`) and the message a shared link is sent
 * with (`shareMessage`). Pure and unit-tested; the screen only lays these out.
 */
import type { TFunc } from '../i18n/useT';
import { formatDateTime } from './dateFormat';
import {
  gameHasEnded,
  passAverageFor,
  passesFor,
  passesTracked,
  rosterTeams,
  turnoversTracked,
} from './gameReducer';
import { pointStories, possessionsScored } from './pointStory';
import { teamStats } from './stats';
import type { GameConfig, GameState, TeamId } from './types';

export interface StatRow {
  label: string;
  a: string;
  b: string;
  /**
   * The share each side's figure is of what it could have been, already formatted
   * ("75%", or "—" with nothing to divide by). Only the rows that are a fraction
   * carry one.
   */
  aPct?: string;
  bPct?: string;
  /**
   * A small row qualifying the one above it — the clean holds under Holds, the
   * per-possession average under Passes — drawn smaller, with no rule between it
   * and its parent.
   */
  sub?: boolean;
}

/**
 * Where the app lives. The copied report ends on it, under `reportFooterCredit`, so
 * whoever receives the text can find the app.
 */
export const APP_URL = 'https://xaviml.github.io/ultimate-scorekeeper/';

/**
 * Which rosters the player table draws from — the followed team, both, or neither
 * where nothing is attributed to players. Shared with ReportScreen so the table and
 * the image can never disagree about it.
 */
export function playerStatsTeams(config: GameConfig): TeamId[] {
  return rosterTeams(config);
}

/**
 * The paired team-stat rows, in report order, modelled on a broadcast game
 * summary: a few large figures, each followed by the small rows that qualify it.
 *
 * Holds are counted out of the points the team received, which every game knows.
 * Breaks are counted out of break chances — how often the team got the disc back
 * on defence — which only exists once turnovers are recorded; without them the
 * row is the plain count, because the same "2/8" read out of D-points would look
 * identical to "2/8" out of chances while meaning something else. The clean
 * counts sit under the figure they are a part of, and need turnovers too.
 *
 * Passes can be a real number on one side and a dash on the other: a game
 * following a single team shows the other side a dash until a pass is recorded
 * for them (see `passesFor`).
 */
export function teamStatRows(state: GameState, t: TFunc): StatRow[] {
  const A = teamStats(state, 'A');
  const B = teamStats(state, 'B');
  const tracking = turnoversTracked(state.config);
  const passing = passesTracked(state.config);
  const stories = pointStories(state);
  const aScored = possessionsScored(state, 'A', stories);
  const bScored = possessionsScored(state, 'B', stories);
  const count = (n: number | null) => (n === null ? '—' : n);
  // One decimal, because the whole use of an average is the gap between 4.4 and
  // 4.6 that a rounded figure closes.
  const rate = (n: number | null) => (n === null ? '—' : n.toFixed(1));
  const pct = (made: number, of: number) => (of === 0 ? '—' : `${Math.round((made / of) * 100)}%`);
  const row = (label: string, a: string | number, b: string | number): StatRow => ({
    label,
    a: String(a),
    b: String(b),
  });
  const sub = (label: string, a: string | number, b: string | number): StatRow => ({
    ...row(label, a, b),
    sub: true,
  });
  const fraction = (label: string, a: [number, number], b: [number, number]): StatRow => ({
    label,
    a: `${a[0]}/${a[1]}`,
    b: `${b[0]}/${b[1]}`,
    aPct: pct(a[0], a[1]),
    bPct: pct(b[0], b[1]),
  });
  return [
    fraction(t('statHolds'), [A.oLineHolds, A.oPoints], [B.oLineHolds, B.oPoints]),
    ...(tracking ? [sub(t('statClean'), A.cleanHolds, B.cleanHolds)] : []),
    tracking
      ? fraction(t('statBreaks'), [A.breaks, A.breakChances], [B.breaks, B.breakChances])
      : row(t('statBreaks'), A.breaks, B.breaks),
    ...(tracking ? [sub(t('statClean'), A.cleanBreaks, B.cleanBreaks)] : []),
    ...(tracking ? [row(t('statTurnovers'), A.turnovers, B.turnovers)] : []),
    // Out of every possession the team had, so a point nobody turned over counts as
    // one possession and one score — see `possessionsScored`. Turnover-derived like
    // the rows above it: without them there is no count of possessions at all.
    ...(aScored && bScored
      ? [
          fraction(
            t('statPossessionsScored'),
            [aScored.scored, aScored.possessions],
            [bScored.scored, bScored.possessions],
          ),
        ]
      : []),
    ...(passing
      ? [
          row(t('statPasses'), count(passesFor(state, 'A')), count(passesFor(state, 'B'))),
          sub(
            t('statPassesPerPossession'),
            rate(passAverageFor(state, 'A')),
            rate(passAverageFor(state, 'B')),
          ),
        ]
      : []),
    row(t('statTimeouts'), A.timeoutsUsed, B.timeoutsUsed),
  ];
}

/**
 * When the game kicked off ("22/11/2026 10:00", see dateFormat.ts) — the line over
 * the score and the shared message both say it, with the year, so a report opened
 * weeks later still says when it was played. Null for a game that never started.
 */
function startedAt(state: GameState): string | null {
  const start = state.log.find((e) => e.type === 'gameStart');
  return start ? formatDateTime(start.atMs) : null;
}

/** The field as the report names it, or null for one left blank (left out rather than printed empty). */
function fieldLabel(state: GameState, t: TFunc): string | null {
  const field = state.config.fieldNumber.trim();
  return field ? t('field', { n: field }) : null;
}

/**
 * Field, date and start time, and how long the game ran — the line over the score
 * on the report screen. The duration is start to end on the wall clock, or the game
 * clock so far for a game not yet left.
 */
export function reportMeta(state: GameState, t: TFunc): string[] {
  const segments: string[] = [];
  const field = fieldLabel(state, t);
  if (field) segments.push(field);
  const when = startedAt(state);
  if (!when) return segments;
  segments.push(when);
  const start = state.log.find((e) => e.type === 'gameStart')!;
  const end = [...state.log].reverse().find((e) => e.type === 'gameEnd');
  const seconds = end ? Math.round((end.atMs - start.atMs) / 1000) : state.gameSeconds;
  segments.push(`${Math.max(1, Math.round(seconds / 60))} ${t('unitMin')}`);
  return segments;
}

/**
 * What a shared link is sent with — the result, then the field and when it started,
 * then a blank line and the link — so the chat says who won before anyone opens
 * anything, and the link stands on its own line:
 *
 *     RAVENS 15 — 12 FOXES
 *     Field 3 · 22/11/2026 10:00
 *
 *     https://…/#/s/k3J9xQ2a
 *
 * The same text whether it goes through the share sheet or is copied.
 */
export function shareMessage(state: GameState, t: TFunc, url: string): string {
  const { A, B } = state.config.teams;
  const score = `${A.name} ${state.scores.A} — ${state.scores.B} ${B.name}`;
  const details = [fieldLabel(state, t), startedAt(state)].filter(Boolean).join(' · ');
  return [[score, details].filter(Boolean).join('\n'), url].join('\n\n');
}

/**
 * The team that lost, or null while there is nothing to point at: only a game that
 * ended has a winner (`gameHasEnded` — the scoreline finished it, or a game with no
 * win conditions was ended from the menu) — one left early, or read mid-game, may yet
 * be played on.
 */
export function gameLoser(state: GameState): TeamId | null {
  if (!gameHasEnded(state) || state.scores.A === state.scores.B) return null;
  return state.scores.A < state.scores.B ? 'A' : 'B';
}
