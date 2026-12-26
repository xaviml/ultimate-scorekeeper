/**
 * The report's "Point by point": each point told as what happened in it — who had
 * the disc and for how many passes, where it was turned over and by whom, what
 * stopped play, who scored — rebuilt from the data every game already records.
 *
 * Nothing here is recorded for the purpose. A `PointRecord` carries the outline
 * (who received, who scored, how long, how many turns, the possessions' passes when
 * they were counted, the line), and the log carries the moments, each stamped with
 * the game second it happened at. The work is in lining the two up:
 *
 * - **A goal entry closes a point, but not always the n-th one.** An undo that had
 *   something logged after it leaves the goal row standing and appends an `undo`
 *   (see UNDO_GOAL), so the log is replayed the way that action does it — an `undo`
 *   reopens the point its goal closed, and whatever was logged in between rejoins
 *   it. `undoTurnover` likewise takes back the newest turnover still standing. When
 *   the replay and `state.points` still disagree about how many points there were
 *   (a game recorded by a much older build), the outline is drawn on its own with
 *   no moments rather than with moments attached to the wrong points.
 * - **Possession needs no record of its own.** A point opens with the receiving team
 *   holding the disc and every turnover hands it to the other, so the order of
 *   possessions falls out of `offense` and `turnovers`; the passes come from
 *   `passRuns` where they were counted, and the attribution from the turnover
 *   entries where those line up one for one.
 * - **The goal is always the scorer's possession.** A break with no Turn tapped on
 *   it (a Callahan, a missed tap) leaves the last recorded possession with the team
 *   that conceded, so the scorer's possession is added as `inferred` — drawn as
 *   unrecorded rather than credited to the wrong side.
 *
 * `pointStories` is the structure; putting it into words is each surface's own job.
 */
import { passesFor, passesTracked, turnoversTracked } from './gameReducer';
import { lineTeam } from './lines';
import type { GameState, LogEntry, LogType, PointRecord, TeamId } from './types';

const other = (t: TeamId): TeamId => (t === 'A' ? 'B' : 'A');

export interface Possession {
  team: TeamId;
  /** Passes completed in it, or null when this game was not counting them for this team. */
  passes: number | null;
  /** Ended by a turnover, by the goal, or not yet (the point in progress). */
  end: 'turn' | 'goal' | 'open';
  /** The turnover entry that ended it, when the log's turnovers line up with the point's. */
  turnover?: LogEntry;
  /** The scorer's possession on a break nobody tapped Turn on — see the file comment. */
  inferred?: boolean;
  /**
   * How long this team held the disc, play stopped taken out — see `timePossessions`.
   * Null where a boundary is not in the log (a turnover that could not be placed, the
   * possession either side of one nobody tapped, a point with no recorded start).
   */
  seconds: number | null;
}

export interface PointStory {
  /** 1-based, in the order the points were played. */
  number: number;
  /** Null for the point in progress (or the one a game was left in the middle of). */
  point: PointRecord | null;
  goal: LogEntry | null;
  offense: TeamId;
  scoredBy: TeamId | null;
  isBreak: boolean;
  /** The score once this point counted, or null for the point in progress. */
  score: Record<TeamId, number> | null;
  /** The pull's game second, or null for a point with no recorded start. */
  startSeconds: number | null;
  /** From the pull to the goal (or to now), timeouts and stoppages included; null with no recorded start. */
  durationSeconds: number | null;
  /** The same stretch with stopped play taken out; null where it was not recorded. */
  aliveSeconds: number | null;
  /** Turnovers recorded in the point, or null when the game was not recording them. */
  turnovers: number | null;
  /** In order; null when the game was not recording turnovers. */
  possessions: Possession[] | null;
  /** Everything else logged for the point, before the pull and during it, in log order. */
  events: LogEntry[];
  lineName?: string;
}

export type StoryItem =
  | { kind: 'point'; story: PointStory }
  /** Something logged outside any point: kickoff, half-time, a water break, the end. */
  | { kind: 'marker'; entry: LogEntry };

/**
 * Entries that belong to the game rather than to a point. Half-time and water breaks
 * are logged by the goal that brings them on, so they land at the head of the next
 * point's stretch of log — which is exactly where they are drawn: between the two.
 */
const MARKER_TYPES: readonly LogType[] = [
  'gameStart',
  'halftimeStart',
  'waterBreakStart',
  'gameEnd',
];

/**
 * Entries a point's story leaves out: the end of a break whose start already says it
 * (its only news would be a duration nobody chose), and the corrections, which the
 * replay has already applied.
 */
const SKIPPED_TYPES: readonly LogType[] = [
  'halftimeEnd',
  'waterBreakEnd',
  'timeoutEnd',
  'undo',
  'undoTurnover',
];

interface Bucket {
  entries: LogEntry[];
  goal: LogEntry | null;
}

/**
 * Replays the log into one bucket per finished point (closed by its goal) plus the
 * open stretch after the last goal. See the file comment for the two corrections.
 */
function bucketLog(log: LogEntry[]): { closed: Bucket[]; open: Bucket } {
  const closed: Bucket[] = [];
  let open: Bucket = { entries: [], goal: null };
  for (const [i, e] of log.entries()) {
    // Leaving the game from the menu stops the clock and then ends it (END_GAME), in
    // one tap: "Game end" already says so, and "Game paused" above it is the same moment.
    if (e.type === 'pauseStart' && log[i + 1]?.type === 'gameEnd') continue;
    if (e.type === 'goal') {
      closed.push({ entries: open.entries, goal: e });
      open = { entries: [], goal: null };
    } else if (e.type === 'undo') {
      const back = closed.pop();
      if (back) {
        // Play resumed inside the point the goal had closed. What that goal set off
        // (half-time, a water break, the end of the game) went with it.
        const kept = open.entries.filter(
          (x) => !MARKER_TYPES.includes(x.type) || x.type === 'gameStart',
        );
        open = { entries: [...back.entries, ...kept], goal: null };
      }
    } else if (e.type === 'undoTurnover') {
      const at = open.entries.map((x) => x.type).lastIndexOf('turnover');
      if (at !== -1) open = { ...open, entries: open.entries.filter((_, i) => i !== at) };
    } else {
      open.entries.push(e);
    }
  }
  return { closed, open };
}

/**
 * The possessions of one point, in order. `runs` are the point's pass runs (ground
 * truth for who held it, when counted); `turns` its surviving turnover entries, used
 * for attribution only when they match the recorded count one for one.
 */
function possessionsOf(
  counts: Record<TeamId, boolean>,
  offense: TeamId,
  turnovers: number,
  runs: { team: TeamId; passes: number }[] | undefined,
  turns: LogEntry[],
  scoredBy: TeamId | null,
): Possession[] {
  const counted = runs && runs.length === turnovers + 1 ? runs : null;
  const attributed = turns.length === turnovers ? turns : null;
  const list: Possession[] = [];
  let team = offense;
  for (let k = 0; k <= turnovers; k++) {
    const holder = counted ? counted[k].team : team;
    list.push({
      team: holder,
      seconds: null,
      passes: counted && counts[holder] ? counted[k].passes : null,
      end: k < turnovers ? 'turn' : scoredBy === null ? 'open' : 'goal',
      ...(attributed && k < turnovers ? { turnover: attributed[k] } : {}),
    });
    team = other(holder);
  }
  const last = list[list.length - 1];
  if (scoredBy !== null && last.team !== scoredBy) {
    last.end = 'turn';
    list.push({ team: scoredBy, seconds: null, passes: null, end: 'goal', inferred: true });
  }
  return list;
}

/** Entry pairs that open and close a stretch of stopped play inside a point. */
const HALTS: readonly [LogType, LogType][] = [
  ['timeout', 'timeoutEnd'],
  ['call', 'callResolved'],
  ['stoppage', 'stoppageResolved'],
];

/**
 * The stretches of game clock in which play was stopped: a timeout, a call being
 * talked through, an injury or technical stoppage. A pause needs no interval — the
 * game clock itself stops for it, so it never shows up in `gameSeconds` at all. One
 * still open runs to `until` on the point being played (a live report mid-discussion);
 * on a finished point an unclosed one is ignored rather than allowed to swallow
 * every possession after it.
 */
function haltedIntervals(
  entries: LogEntry[],
  until: number,
  openEnded: boolean,
): [number, number][] {
  const out: [number, number][] = [];
  for (const [openType, closeType] of HALTS) {
    let from: number | null = null;
    for (const e of entries) {
      if (e.type === openType && from === null) from = e.gameSeconds;
      else if (e.type === closeType && from !== null) {
        out.push([from, e.gameSeconds]);
        from = null;
      }
    }
    if (from !== null && openEnded) out.push([from, until]);
  }
  // Two kinds of stoppage can overlap in game time — an injury stoppage opening
  // inside a timeout, say. Time stopped is time stopped once, so the stretches are
  // merged before anything measures them; otherwise `timePossessions` subtracts an
  // overlap twice and reads a possession shorter than it actually was.
  out.sort((p, q) => p[0] - q[0]);
  const merged: [number, number][] = [];
  for (const [x, y] of out) {
    const last = merged[merged.length - 1];
    if (last && x <= last[1]) last[1] = Math.max(last[1], y);
    else merged.push([x, y]);
  }
  return merged;
}

/**
 * Each possession's time in play, read off the log rather than recorded: it runs from
 * the pull (or the turnover that opened it) to the turnover that ended it (or the goal,
 * or now), less whatever stopped play overlapped it. Every boundary is a log entry with
 * its game second, so nothing extra is ever stored — and an undone turnover is already
 * gone from the replay, so it cannot split a possession in two.
 */
function timePossessions(
  list: Possession[],
  start: number | null,
  end: number | null,
  entries: LogEntry[],
  openEnded = false,
): void {
  if (start === null || end === null) return;
  const halts = haltedIntervals(entries, end, openEnded);
  const stopped = (a: number, b: number) =>
    halts.reduce((sum, [x, y]) => sum + Math.max(0, Math.min(b, y) - Math.max(a, x)), 0);
  let from: number | null = start;
  for (const p of list) {
    const to: number | null = p.inferred
      ? null
      : p.end === 'turn'
        ? (p.turnover?.gameSeconds ?? null)
        : end;
    p.seconds = from !== null && to !== null ? Math.max(0, to - from - stopped(from, to)) : null;
    from = to;
  }
}

/**
 * The game as a list of points with the markers between them. Includes the point in
 * progress (a live report, or a game left in the middle of one) as a story with no
 * goal; entries logged after the last goal with no point under way are markers.
 */
export function pointStories(state: GameState): StoryItem[] {
  const { config } = state;
  const { closed, open } = bucketLog(state.log);
  const aligned = closed.length === state.points.length;
  const tracking = turnoversTracked(config);
  // Whose passes this game counted — `passesFor`'s rule, so a followed game shows
  // the other side's passes only once one was actually recorded for them.
  const counts: Record<TeamId, boolean> = {
    A: passesFor(state, 'A') !== null,
    B: passesFor(state, 'B') !== null,
  };
  const items: StoryItem[] = [];
  const score: Record<TeamId, number> = { A: 0, B: 0 };

  const split = (entries: LogEntry[]) => ({
    markers: entries.filter((e) => MARKER_TYPES.includes(e.type)),
    turns: entries.filter((e) => e.type === 'turnover'),
    events: entries.filter(
      (e) =>
        !MARKER_TYPES.includes(e.type) && !SKIPPED_TYPES.includes(e.type) && e.type !== 'turnover',
    ),
  });

  state.points.forEach((p, i) => {
    const bucket = aligned ? closed[i] : null;
    const parts = split(bucket?.entries ?? []);
    for (const entry of parts.markers) items.push({ kind: 'marker', entry });
    score[p.scoredBy] += 1;
    const goal = bucket?.goal ?? null;
    const duration =
      goal?.pointSeconds ?? (goal === null && p.durationSeconds > 0 ? p.durationSeconds : null);
    const recorded = tracking || p.possessionSeconds !== undefined || p.turnovers > 0;
    const startSeconds =
      goal && goal.pointSeconds !== undefined ? goal.gameSeconds - goal.pointSeconds : null;
    const possessions = recorded
      ? possessionsOf(counts, p.offense, p.turnovers, p.passRuns, parts.turns, p.scoredBy)
      : null;
    if (possessions)
      timePossessions(possessions, startSeconds, goal?.gameSeconds ?? null, bucket?.entries ?? []);
    items.push({
      kind: 'point',
      story: {
        number: i + 1,
        point: p,
        goal,
        offense: p.offense,
        scoredBy: p.scoredBy,
        isBreak: p.isBreak,
        score: { ...score },
        startSeconds,
        durationSeconds: duration,
        aliveSeconds: p.aliveSeconds ?? null,
        turnovers: recorded ? p.turnovers : null,
        possessions,
        events: parts.events,
        ...(p.lineName ? { lineName: p.lineName } : {}),
      },
    });
  });

  // The open stretch: the point under way, if there is one — the pull has been thrown
  // and no goal has closed it (a game-winning goal leaves `pointStartSeconds` set, so
  // `finished` is checked too) — and otherwise loose entries between points.
  const parts = split(
    aligned ? open.entries : open.entries.filter((e) => MARKER_TYPES.includes(e.type)),
  );
  const underway = state.pointStartSeconds !== null && state.status !== 'finished';
  if (!underway) {
    const loose = [...parts.markers, ...parts.events].sort((a, b) => a.id - b.id);
    for (const entry of loose) items.push({ kind: 'marker', entry });
    return items;
  }
  const start = state.pointStartSeconds as number;
  const live = tracking
    ? possessionsOf(
        counts,
        state.offenseTeam,
        state.pointTurnovers,
        passesTracked(config) ? state.passRuns : undefined,
        parts.turns,
        null,
      )
    : null;
  if (live) timePossessions(live, start, state.gameSeconds, aligned ? open.entries : [], true);
  // Kickoff and anything else game-level logged before this pull stays a marker above
  // it; a game left mid-point logs its `gameEnd` after the pull, which goes below.
  for (const entry of parts.markers.filter((e) => e.gameSeconds <= start)) {
    items.push({ kind: 'marker', entry });
  }
  items.push({
    kind: 'point',
    story: {
      number: state.points.length + 1,
      point: null,
      goal: null,
      offense: state.offenseTeam,
      scoredBy: null,
      isBreak: false,
      score: null,
      startSeconds: start,
      durationSeconds: state.gameSeconds - start,
      aliveSeconds: state.aliveSeconds,
      turnovers: tracking ? state.pointTurnovers : null,
      possessions: live,
      events: parts.events,
      ...(state.lineName && lineTeam(config) ? { lineName: state.lineName } : {}),
    },
  });
  for (const entry of parts.markers.filter((e) => e.gameSeconds > start)) {
    items.push({ kind: 'marker', entry });
  }
  return items;
}

/** The finished points' stories, for the game-wide figures. */
function finishedStories(items: StoryItem[]): PointStory[] {
  return items.flatMap((item) =>
    item.kind === 'point' && item.story.point !== null ? [item.story] : [],
  );
}

/**
 * How many of `team`'s possessions ended in their goal, out of how many they had —
 * every possession of every finished point the game recorded turnovers for, so a
 * point nobody turned over is one possession and one score. Null when the game
 * records no turnovers, where there is no count of possessions to divide by.
 */
export function possessionsScored(
  state: GameState,
  team: TeamId,
  items: StoryItem[] = pointStories(state),
): { scored: number; possessions: number } | null {
  if (!turnoversTracked(state.config)) return null;
  let scored = 0;
  let possessions = 0;
  for (const story of finishedStories(items)) {
    if (!story.possessions) continue;
    possessions += story.possessions.filter((p) => p.team === team).length;
    if (story.scoredBy === team) scored += 1;
  }
  return { scored, possessions };
}

export interface LineResult {
  name: string;
  /** Points this line started on offence, and how many of them it held. */
  oPlayed: number;
  oHeld: number;
  /** Points it started on defence, and how many of them it broke. */
  dPlayed: number;
  dBroken: number;
}

/**
 * How each predefined line did, for the followed team — read off `PointRecord.lineName`,
 * which only a point played by a named line carries. Sorted by name with numbers
 * compared as numbers, so O1, O2 … O10 and D1, D2 sit together in order.
 */
export function lineResults(state: GameState): LineResult[] {
  const team = state.config.trackedTeam;
  if (team === null) return [];
  const byName = new Map<string, LineResult>();
  for (const p of state.points) {
    if (!p.lineName) continue;
    const r = byName.get(p.lineName) ?? {
      name: p.lineName,
      oPlayed: 0,
      oHeld: 0,
      dPlayed: 0,
      dBroken: 0,
    };
    if (p.offense === team) {
      r.oPlayed += 1;
      if (p.scoredBy === team) r.oHeld += 1;
    } else {
      r.dPlayed += 1;
      if (p.scoredBy === team) r.dBroken += 1;
    }
    byName.set(p.lineName, r);
  }
  return [...byName.values()].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
}
