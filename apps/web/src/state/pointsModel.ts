/**
 * "Point by point" in words: `pointsModel` freezes the points' stories
 * (`pointStories`) into translated, formatted strings for the surfaces that show
 * them — the report screen and the copied text — so neither can tell a point
 * differently.
 */
import { lineResults, passesFor, pointStories } from '@scorekeeper/core';
import type {
  GameState,
  LogEntry,
  LogType,
  PointStory,
  Possession,
  StoryItem,
  TeamId,
} from '@scorekeeper/core';
import { formatClock, formatSeconds } from './durationFormat';
import { goalPassLine, goalPlayersLine, logRow, turnoverPlayersDetail } from './logText';
import type { TFunc } from '../i18n/useT';

const other = (t: TeamId): TeamId => (t === 'A' ? 'B' : 'A');

/** Entries that can only be logged with the disc live — never before a pull. */
const LIVE_ONLY_TYPES: readonly LogType[] = ['turnover', 'call', 'callResolved', 'travel'];

/** One possession of the point's track — see `components/possessionTrack.ts`, which lays it out. */
export interface TrackSegment {
  team: TeamId;
  /** Time in play, which sets the segment's length; null where the log cannot time it. */
  seconds: number | null;
  /** Completed passes, printed under the segment; null when nobody was counting this team's. */
  passes: number | null;
  /** "6 passes" under the segment, or '' when none were completed or nobody counted. */
  passText: string;
  /** "18s", or '' when untimed. */
  time: string;
  /** `done` ended in a turnover; `goal` scored; `open` is still going; `inferred` was never recorded. */
  state: 'done' | 'goal' | 'open' | 'inferred';
}

export interface TimelineLine {
  /** The game clock, `mm:ss`, or '' for a moment the log cannot place. */
  clock: string;
  /** The team the line is about, for its colour dot; null for a line about nobody. */
  team: TeamId | null;
  text: string;
  /** The goal, drawn a step brighter than the rest. */
  goal?: boolean;
}

export interface PointRowModel {
  kind: 'point';
  /**
   * The point's 1-based position, as an identity only — it keys the row and remembers
   * which rows are open, and is never printed: the score already says which point it
   * is, and the point in progress is labelled by its outcome tag alone.
   */
  number: string;
  offense: TeamId;
  scoredBy: TeamId | null;
  isBreak: boolean;
  /** "4-3", team A first; '' for the point in progress. */
  score: string;
  /** "Hold", "Break", or "Not finished". */
  outcome: string;
  /** "1m 42s", or '' with no recorded start. */
  duration: string;
  /** "1m 10s in play", only when play stopped during the point. */
  inPlay: string;
  /** The point as a track, one segment per possession; null when the game did not record turnovers. */
  track: TrackSegment[] | null;
  /** Turns, passes, who scored, the line, and what stopped play — the row's at-a-glance line. */
  summary: string[];
  /** The point told in order, from anything before the pull to the goal. */
  timeline: TimelineLine[];
}

export interface MarkerRowModel {
  kind: 'marker';
  clock: string;
  text: string;
  team: TeamId | null;
}

export type PointsRow = PointRowModel | MarkerRowModel;

export interface LinesTableModel {
  header: [string, string, string];
  rows: { name: string; o: string; d: string }[];
}

export interface PointsModel {
  title: string;
  /** Results by predefined line, or null when no point was played by a named line. */
  lines: LinesTableModel | null;
  rows: PointsRow[];
  /**
   * The most time in play any one point's segments add up to. Every track is drawn
   * against it, so a segment's length means the same number of seconds in every row.
   */
  trackScaleSeconds: number;
}

const passesText = (n: number, t: TFunc) =>
  n === 1 ? t('pointPassesOne') : t('pointPasses', { n });

const turnsText = (n: number, t: TFunc) =>
  n === 0 ? t('pointNoTurns') : n === 1 ? t('pointTurnsOne') : t('pointTurns', { n });

/** An entry as one timeline line: its event and detail exactly as the log reads them. */
function eventLine(state: GameState, e: LogEntry, t: TFunc): TimelineLine {
  const row = logRow(state, e, t);
  return {
    clock: row.clock,
    team: e.team ?? null,
    text: row.detail ? `${row.event} — ${row.detail}` : row.event,
  };
}

/** "FOXES · 18s · 6 passes" — who had it, for how long, and for how many passes where known. */
function possessionHead(state: GameState, p: Possession, t: TFunc): string {
  return [
    state.config.teams[p.team].name,
    ...(p.seconds !== null ? [formatSeconds(p.seconds)] : []),
    ...(p.passes !== null ? [passesText(p.passes, t)] : []),
  ].join(' · ');
}

/**
 * The point told in order. The log is chronological, so this is: what was logged
 * before the pull, the pull, then the point's own entries with a line for each
 * possession at the turnover that ended it, and the goal. A `call` is dropped when its
 * resolution is in the same point — that line already names the call, the outcome and
 * how long it took.
 */
function timelineOf(state: GameState, story: PointStory, t: TFunc): TimelineLine[] {
  const { config } = state;
  const start = story.startSeconds;
  const resolved = story.events.filter((e) => e.type === 'callResolved');
  const events = story.events.filter(
    (e) =>
      e.type !== 'call' ||
      !resolved.some((r) => r.id > e.id && r.callKind === e.callKind && r.team === e.team),
  );
  const beforePull = (e: LogEntry) =>
    start !== null && !LIVE_ONLY_TYPES.includes(e.type) && e.gameSeconds <= start;

  const lines: TimelineLine[] = events.filter(beforePull).map((e) => eventLine(state, e, t));
  if (start !== null) {
    lines.push({
      clock: formatClock(start),
      team: story.offense,
      text: t('pointPull', { team: config.teams[story.offense].name }),
    });
  }

  const possessions = story.possessions ?? [];
  const turnLine = (p: Possession): TimelineLine => {
    const who = p.turnover ? turnoverPlayersDetail(state, p.turnover, t) : '';
    return {
      clock: p.turnover ? formatClock(p.turnover.gameSeconds) : '',
      team: p.team,
      text: `${possessionHead(state, p, t)} — ${t('event_turnover')}${who}`,
    };
  };
  // Turnover entries carry a time, so each possession lands where it ended. When they
  // could not be lined up with the point they have none, and are listed together
  // before the goal instead — in order, just not interleaved with the rest.
  const placed = possessions.filter((p) => p.end === 'turn' && p.turnover);
  const unplaced = possessions.filter((p) => p.end === 'turn' && !p.turnover);
  const during = [
    ...events
      .filter((e) => !beforePull(e))
      .map((e) => ({ id: e.id, line: eventLine(state, e, t) })),
    ...placed.map((p) => ({ id: (p.turnover as LogEntry).id, line: turnLine(p) })),
  ].sort((a, b) => a.id - b.id);
  lines.push(...during.map((d) => d.line), ...unplaced.map(turnLine));

  const goal = story.goal;
  const last = possessions[possessions.length - 1];
  if (goal && story.scoredBy) {
    const goalText = `${t('event_goal')}${story.isBreak ? ` ${t('logBreak')}` : ''}`;
    const players = goalPlayersLine(state, goal, t, goalText);
    const named = players.startsWith(`${goalText}: `);
    const head = last ? possessionHead(state, last, t) : config.teams[story.scoredBy].name;
    lines.push({
      clock: formatClock(goal.gameSeconds),
      team: story.scoredBy,
      text: `${head} — ${named ? players : players ? `${goalText} — ${players}` : goalText}`,
      goal: true,
    });
  } else if (last && last.end === 'open') {
    lines.push({
      clock: '',
      team: last.team,
      text: `${possessionHead(state, last, t)} — ${t('pointOpen')}`,
    });
  }
  return lines;
}

/** One label per kind of thing that stopped or interrupted play, in the order it first happened. */
function flagsOf(story: PointStory, t: TFunc): string[] {
  const flags: string[] = [];
  const add = (label: string) => {
    if (!flags.includes(label)) flags.push(label);
  };
  for (const e of story.events) {
    if (e.type === 'timeout') add(t('event_timeout'));
    else if (e.type === 'stoppage' && e.stoppageKind)
      add(t(`stoppageKind_${e.stoppageKind}` as never));
    else if ((e.type === 'call' || e.type === 'callResolved') && e.callKind)
      add(t(`callKind_${e.callKind}` as never));
    else if (e.type === 'travel') add(t('event_travel'));
    else if (e.type === 'sotgStart') add(t('pointFlagSotg'));
    else if (e.type === 'timeCap') add(t('event_timeCap'));
    else if (e.type === 'halfTimeCap') add(t('event_halfTimeCap'));
    else if (e.type === 'latePull') add(t('event_latePull'));
  }
  return flags;
}

function pointRow(state: GameState, story: PointStory, t: TFunc): PointRowModel {
  const { config } = state;
  const possessions = story.possessions;
  const summary: string[] = [];
  if (story.turnovers !== null) summary.push(turnsText(story.turnovers, t));
  if (possessions && possessions.some((p) => p.passes !== null)) {
    const total = possessions.reduce((n, p) => n + (p.passes ?? 0), 0);
    // Named after the followed team only while theirs are the only passes counted;
    // once the other side has any, the total is both teams' as in any other game.
    const followed = config.trackedTeam;
    const onlyFollowed = followed !== null && passesFor(state, other(followed)) === null;
    summary.push(
      followed === null || !onlyFollowed
        ? passesText(total, t)
        : t('pointTeamPasses', {
            passes: passesText(total, t),
            team: config.teams[followed].name,
          }),
    );
  }
  const scorers = story.goal ? goalPassLine(state, story.goal, t) : '';
  if (scorers) summary.push(scorers);
  if (story.lineName) summary.push(t('pointLineName', { name: story.lineName }));
  summary.push(...flagsOf(story, t));

  const alive = story.aliveSeconds;
  const duration = story.durationSeconds;
  return {
    kind: 'point',
    number: String(story.number),
    offense: story.offense,
    scoredBy: story.scoredBy,
    isBreak: story.isBreak,
    score: story.score ? `${story.score.A}-${story.score.B}` : '',
    outcome:
      story.scoredBy === null
        ? t('pointNotFinished')
        : story.isBreak
          ? t('pointBreak')
          : t('pointHold'),
    duration: duration !== null ? formatSeconds(duration) : '',
    inPlay:
      duration !== null && alive !== null && alive < duration
        ? t('pointInPlay', { d: formatSeconds(alive) })
        : '',
    track: possessions
      ? possessions.map((p) => ({
          team: p.team,
          seconds: p.seconds,
          passes: p.passes,
          passText: p.passes ? passesText(p.passes, t) : '',
          time: p.seconds !== null ? formatSeconds(p.seconds) : '',
          state: p.inferred
            ? 'inferred'
            : p.end === 'goal'
              ? 'goal'
              : p.end === 'open'
                ? 'open'
                : 'done',
        }))
      : null,
    summary,
    timeline: timelineOf(state, story, t),
  };
}

function linesTable(state: GameState, t: TFunc): LinesTableModel | null {
  const results = lineResults(state);
  if (results.length === 0) return null;
  const frac = (made: number, of: number) => (of === 0 ? '—' : `${made}/${of}`);
  return {
    header: [t('pointsColLine'), t('pointsColOHeld'), t('pointsColDBroken')],
    rows: results.map((r) => ({
      name: r.name,
      o: frac(r.oHeld, r.oPlayed),
      d: frac(r.dBroken, r.dPlayed),
    })),
  };
}

export function pointsModel(
  state: GameState,
  t: TFunc,
  items: StoryItem[] = pointStories(state),
): PointsModel {
  const rows: PointsRow[] = items.map((item) => {
    if (item.kind === 'point') return pointRow(state, item.story, t);
    const line = eventLine(state, item.entry, t);
    return { kind: 'marker', clock: line.clock, text: line.text, team: line.team };
  });
  const tracks = rows.flatMap((r) => (r.kind === 'point' && r.track ? [r.track] : []));
  return {
    title: t('pointsTitle'),
    lines: linesTable(state, t),
    rows,
    trackScaleSeconds: Math.max(
      1,
      ...tracks.map((w) => w.reduce((sum, seg) => sum + (seg.seconds ?? 0), 0)),
    ),
  };
}

/**
 * The model as plain text, for the copied report: the lines table, then one block per
 * point — its heading, its summary, its timeline — with the markers between them.
 */
export function pointsTextLines(state: GameState, model: PointsModel): string[] {
  const out: string[] = [];
  if (model.lines) {
    const [l, o, d] = model.lines.header;
    out.push(`  ${l}: ${o} / ${d}`);
    for (const r of model.lines.rows) out.push(`    ${r.name}: ${r.o} / ${r.d}`);
    out.push('');
  }
  model.rows.forEach((row, i) => {
    // A blank line between blocks, so each point reads as a paragraph of its own.
    if (i > 0) out.push('');
    if (row.kind === 'marker') {
      out.push(`  [${row.clock}] ${row.text}`);
      return;
    }
    const who = row.scoredBy ? ` ${state.config.teams[row.scoredBy].name}` : '';
    const time = [row.duration, row.inPlay ? `(${row.inPlay})` : ''].filter(Boolean).join(' ');
    const head = [row.score, `${row.outcome}${who}`, time].filter(Boolean);
    out.push(`  ${head.join(' · ')}`);
    if (row.summary.length) out.push(`      ${row.summary.join(' · ')}`);
    for (const line of row.timeline) {
      out.push(`      ${line.clock ? `[${line.clock}] ` : ''}${line.text}`);
    }
  });
  return out;
}
