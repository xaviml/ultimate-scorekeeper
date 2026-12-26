/**
 * The game log in words: each entry as the translated columns every surface that
 * shows the log renders (`logRow`), and the pieces they are built from.
 */
import { findGamePlayer, playerLabel } from '@scorekeeper/core';
import type { GameState, LogEntry } from '@scorekeeper/core';
import { formatClock, formatSeconds } from './durationFormat';
import type { TFunc } from '../i18n/useT';

/**
 * Scorer/assist suffix for a goal log entry, e.g. " — Goal: #7 Alex - Assist: #9 Sam".
 * Returns '' for non-goals and for goals with no attribution, so it can be
 * dropped straight into JSX or concatenated into the plain-text report.
 *
 * A Callahan takes the assist's place in the list rather than being a flag
 * beside it — it is what was answered when the assist was asked for, and the
 * report's aggregate line reads it the same way (see `playerStatLines`). It also
 * stands on its own, so a Callahan with nobody named still says so.
 */
export function goalPlayersDetail(state: GameState, e: LogEntry, t: TFunc): string {
  const line = goalPlayersLine(state, e, t);
  return line ? ` — ${line}` : '';
}

/**
 * The goal's players as one line for "Point by point": "Goal: #7 Alex - Assist: #9 Sam".
 * Same data and Callahan rule as `goalPlayersDetail`, laid out as labelled pairs.
 */
export function goalPlayersLine(
  state: GameState,
  e: LogEntry,
  t: TFunc,
  label: string = t('event_goal'),
): string {
  if (e.type !== 'goal' || !e.team || (!e.scorerId && !e.assistId && !e.callahan)) return '';
  const scorer = playerLabel(findGamePlayer(state, e.team, e.scorerId));
  const assist = playerLabel(findGamePlayer(state, e.team, e.assistId));
  const parts: string[] = [];
  if (scorer) parts.push(`${label}: ${scorer}`);
  if (e.callahan) parts.push(t('callahan'));
  else if (assist) parts.push(`${t('assistLabel')}: ${assist}`);
  return parts.join(' - ');
}

/**
 * The goal as the sideline says it, for a point's one-line summary: "#3 Dani → #9 Eli",
 * thrower first. The arrow needs both ends, so when only one half was named ("Don't
 * know" on the other) it falls back to the labelled form, "Goal: #9 Eli" or
 * "Assist: #3 Dani" — an arrow pointing at nothing read as something missing. A
 * Callahan has no thrower and says so after the scorer. The point's opened timeline
 * keeps the labelled form throughout (`goalPlayersLine`).
 */
export function goalPassLine(state: GameState, e: LogEntry, t: TFunc): string {
  if (e.type !== 'goal' || !e.team || (!e.scorerId && !e.assistId && !e.callahan)) return '';
  const scorer = playerLabel(findGamePlayer(state, e.team, e.scorerId));
  const assist = playerLabel(findGamePlayer(state, e.team, e.assistId));
  if (e.callahan) return scorer ? `${scorer} (${t('callahan')})` : t('callahan');
  if (scorer && assist) return `${assist} → ${scorer}`;
  return goalPlayersLine(state, e, t);
}

/**
 * Player suffix for a turnover log entry, e.g. " — turn: #7 Alex, D: #3 Sam".
 * The entry's team is the side that lost the disc, so the defender is looked up
 * in the other roster. Either half is optional (both are skippable in the dialog).
 */
export function turnoverPlayersDetail(state: GameState, e: LogEntry, t: TFunc): string {
  if (e.type !== 'turnover' || !e.team || (!e.turnoverId && !e.defenseId)) return '';
  const lost = playerLabel(findGamePlayer(state, e.team, e.turnoverId));
  const forced = playerLabel(findGamePlayer(state, e.team === 'A' ? 'B' : 'A', e.defenseId));
  const parts: string[] = [];
  if (lost) parts.push(t('turnoverBy', { name: lost }));
  if (forced) parts.push(t('defenseBy', { name: forced }));
  return parts.length ? ` — ${parts.join(', ')}` : '';
}

/**
 * Detail suffix for the two call log entries, e.g. "Foul" when it is made and
 * "Foul — Contested (resolved in 14s)" when it is settled. Returns '' for every
 * other entry type so it can be dropped straight into the log table.
 */
export function callDetail(e: LogEntry, t: TFunc): string {
  if (!e.callKind) return '';
  const kind = t(`callKind_${e.callKind}` as never);
  if (e.type === 'call') return kind;
  if (e.type !== 'callResolved' || !e.resolution) return '';
  const how = t(`callResolution_${e.resolution}` as never);
  const took = t('callResolvedIn', { n: e.resolutionSeconds ?? 0 });
  return `${kind} — ${how} (${took})`;
}

/**
 * Detail suffix for the two stoppage log entries, e.g. "Injury — #7 Alex" when
 * it is logged (the player, if any, comes from `e.detail` — an injury is the
 * only stoppage kind that ever carries one) and "Technical — resolved in 42s"
 * when it is resolved. Returns '' for every other entry type so it can be
 * dropped straight into the log table.
 *
 * This is the one place `e.detail` gets rendered for a stoppage entry — see
 * GameLogTable/ReportScreen, which skip their own generic `e.detail` output for
 * these entries so the player name isn't printed twice.
 */
export function stoppageDetail(e: LogEntry, t: TFunc): string {
  if (!e.stoppageKind) return '';
  const kind = t(`stoppageKind_${e.stoppageKind}` as never);
  if (e.type === 'stoppage') return e.detail ? `${kind} — ${e.detail}` : kind;
  if (e.type !== 'stoppageResolved') return '';
  return `${kind} — ${t('callResolvedIn', { n: e.resolutionSeconds ?? 0 })}`;
}

/**
 * How long the clock was stopped, for the row that says it started running again:
 * "lasted 42s". The game clock is frozen for the whole pause, so this is the one
 * duration in the log that `gameSeconds` cannot be read off — it comes from
 * `pauseElapsedSeconds`, counted by TICK (see SOTG_TOGGLE).
 */
export function pauseDetail(e: LogEntry, t: TFunc): string {
  if (e.type !== 'sotgEnd' && e.type !== 'pauseEnd') return '';
  return t('logLasted', { n: e.resolutionSeconds ?? 0 });
}

/**
 * How long the point took, on the goal that ended it: "in 1m 30s". Reads
 * `pointSeconds` off the entry — the same duration the point's `PointRecord`
 * carries — and says nothing when the point had no recorded start.
 */
export function pointDurationDetail(e: LogEntry, t: TFunc): string {
  if (e.type !== 'goal' || e.pointSeconds === undefined) return '';
  return ` — ${t('logPointLasted', { d: formatSeconds(e.pointSeconds) })}`;
}

/** How long a late pull took, e.g. "took 82s" — see `resolutionSeconds` on `latePull`. */
export function latePullDetail(e: LogEntry, t: TFunc): string {
  if (e.type !== 'latePull') return '';
  return t('logPullTook', { n: e.resolutionSeconds ?? 0 });
}

/** One log entry split into the three columns every surface renders it in. */
export interface LogRow {
  /** The game clock, `mm:ss`. */
  clock: string;
  /** The score once a goal counted ("2-1", team A first); empty for anything else. */
  score: string;
  /** The event, with "(break)" for a break and its team appended where it has one. */
  event: string;
  /** Everything else the entry carries, already concatenated in render order. */
  detail: string;
}

/** A goal written before `LogEntry.score` existed carried the score as its detail. */
const LEGACY_GOAL_DETAIL = /^(\d+)-(\d+)( \(break\))?$/;

/**
 * A goal entry's score and whether it was a break, or null for any other entry.
 *
 * TECH DEBT: the `detail` branch reads goals logged before the score was a field
 * of its own — the session save of a game in progress across the deploy, and
 * every game already in the match-history archive. Safe to drop once the archive
 * has turned over (those goals would then show no score and no "(break)").
 */
export function goalScore(e: LogEntry): { score: string; isBreak: boolean } | null {
  if (e.type !== 'goal') return null;
  if (e.score) return { score: `${e.score.A}-${e.score.B}`, isBreak: e.isBreak === true };
  const legacy = e.detail ? LEGACY_GOAL_DETAIL.exec(e.detail) : null;
  if (legacy) return { score: `${legacy[1]}-${legacy[2]}`, isBreak: legacy[3] !== undefined };
  return null;
}

/** The event label: the entry's name, "(break)" for a break, then its team. */
function eventLabel(state: GameState, e: LogEntry, t: TFunc): string {
  const goal = goalScore(e);
  const name = `${t(`event_${e.type}` as never)}${goal?.isBreak ? ` ${t('logBreak')}` : ''}`;
  return `${name}${e.team ? ` — ${state.config.teams[e.team].name}` : ''}`;
}

/**
 * Everything after the event, in render order, with no leading separator. A
 * goal's own `detail` is skipped when it is the legacy score string, which now
 * has a column of its own; a stoppage's is skipped because `stoppageDetail`
 * renders it (the injured player, if any).
 */
function detailParts(state: GameState, e: LogEntry, t: TFunc): string {
  const own = e.stoppageKind || (e.type === 'goal' && goalScore(e)) ? '' : (e.detail ?? '');
  const joined =
    own +
    goalPlayersDetail(state, e, t) +
    pointDurationDetail(e, t) +
    turnoverPlayersDetail(state, e, t) +
    callDetail(e, t) +
    stoppageDetail(e, t) +
    pauseDetail(e, t) +
    latePullDetail(e, t);
  return joined.replace(/^ — /, '');
}

/**
 * A log entry as the four columns of a row. Shared by the table (GameLogTable),
 * which renders the pieces as siblings, and by "Point by point" (pointsModel.ts),
 * which tells an event as its event and detail — so an entry can never say one
 * thing in the log and another in a point's story. The plain-text log builds its
 * own single line out of the same pieces (`logTextLines` below), the difference
 * being punctuation rather than content.
 */
export function logRow(state: GameState, e: LogEntry, t: TFunc): LogRow {
  return {
    clock: formatClock(e.gameSeconds),
    score: goalScore(e)?.score ?? '',
    event: eventLabel(state, e, t),
    detail: detailParts(state, e, t),
  };
}

/**
 * The log as plain text, one indented `[mm:ss] Event — Team (2-1) — detail` line
 * per entry, for the full-log dialog's copy button — built from `logRow`, so it
 * cannot drift from the table.
 */
export function logTextLines(state: GameState, entries: LogEntry[], t: TFunc): string[] {
  return entries.map((e) => {
    const row = logRow(state, e, t);
    const score = row.score ? ` (${row.score})` : '';
    const detail = row.detail ? ` — ${row.detail}` : '';
    return `  [${row.clock}] ${row.event}${score}${detail}`;
  });
}
