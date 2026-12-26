import { lineTeam } from './lines';
import type { GameState, LogEntry, PlayerInfo, PointRecord, TeamId } from './types';

export interface TeamStats {
  score: number;
  oLineHolds: number; // points won while on offense
  oPoints: number; // finished points this team started on offense — what holds are out of
  cleanHolds: number; // oLineHolds with zero turnovers all point
  breakChances: number; // times this team (as D-line) gained the disc — see teamStats
  turnovers: number; // this team's own turnovers, lifetime, net of undo
  breaks: number; // points won while on defense
  cleanBreaks: number; // breaks forced and converted with no turnover of their own
  timeoutsUsed: number;
}

/**
 * A hold is "clean" with zero turnovers in the point; a break is "clean" with
 * exactly one — the single turnover that handed the disc over, immediately
 * converted with none given back. See `PointRecord.turnovers`.
 */
export function teamStats(state: GameState, team: TeamId): TeamStats {
  const won = state.points.filter((p: PointRecord) => p.scoredBy === team);
  const holds = won.filter((p) => !p.isBreak);
  const breaks = won.filter((p) => p.isBreak);
  const t = state.timeoutsUsed[team];
  return {
    score: state.scores[team],
    oLineHolds: holds.length,
    oPoints: state.points.filter((p) => p.offense === team).length,
    cleanHolds: holds.filter((p) => p.turnovers === 0).length,
    breakChances: breakChances(state, team),
    turnovers: state.turnoversCommitted[team],
    breaks: breaks.length,
    cleanBreaks: breaks.filter((p) => p.turnovers === 1).length,
    timeoutsUsed: t.half1 + t.half2,
  };
}

/**
 * A point starts with the offense holding the disc, so turnovers within it
 * strictly alternate committer: the 1st is always the offense giving it away,
 * the 2nd is the defense giving it right back, the 3rd is the offense again,
 * and so on — regardless of who eventually scores. Each odd-numbered one hands
 * the disc to the defense (the team that pulled), i.e. a break chance. That
 * count is ceil(turnovers / 2), independent of the point's outcome — except
 * that a break scored on a point with no turnover recorded still counts one.
 *
 * Includes the point still in progress (via `pointTurnovers`/`pullingTeam`)
 * so a break chance earned right before a mid-point END_GAME isn't lost —
 * `pointTurnovers` is 0 whenever there's no such point (e.g. right after a
 * goal), so the term is a no-op then. The one exception is the goal that
 * *wins* the game: `finishGame` returns before that reset runs, so
 * `pointTurnovers`/`pullingTeam` are left holding the just-finished point's
 * values — which `fromFinishedPoints` has already counted via `state.points`.
 * Adding the current-point term on top of that would double it, so it is
 * skipped once the game is `finished`.
 */
function breakChances(state: GameState, team: TeamId): number {
  const other: TeamId = team === 'A' ? 'B' : 'A';
  // A break the team scored was a chance taken, even with no turnover recorded on
  // that point — a Callahan, or a Turn tap that never happened — so it counts at
  // least one; otherwise the report would show more breaks than chances.
  const fromFinishedPoints = state.points
    .filter((p) => p.offense === other) // team was pulling (defense) that point
    .reduce((sum, p) => sum + Math.max(Math.ceil(p.turnovers / 2), p.scoredBy === team ? 1 : 0), 0);
  const fromCurrentPoint =
    state.status !== 'finished' && state.pullingTeam === team
      ? Math.ceil(state.pointTurnovers / 2)
      : 0;
  return fromFinishedPoints + fromCurrentPoint;
}

/**
 * The `topTeam` share of a point's tracked possession, for the possession
 * ledger. A point tapped in a breath after the pull finishes with zero seconds
 * accrued, and a flat column there reads as a bug — so it falls back to
 * counting possessions instead: the offense held the disc first and every
 * turnover flipped it, so with n turnovers the offense had ceil((n+1)/2) of
 * the n+1 possessions. Null only when the point predates possession tracking
 * entirely (a legacy save), where inventing a share would state something false.
 */
export function possessionTopShare(point: PointRecord, topTeam: TeamId): number | null {
  const seconds = point.possessionSeconds;
  if (!seconds) return null;
  const total = seconds.A + seconds.B;
  if (total > 0) return seconds[topTeam] / total;
  const possessions = point.turnovers + 1;
  const offenseShare = Math.ceil(possessions / 2) / possessions;
  return point.offense === topTeam ? offenseShare : 1 - offenseShare;
}

export interface PlayerStatLine {
  team: TeamId;
  /** Empty on the aggregate line, which stands for no one in particular. */
  playerId: string;
  label: string;
  goals: number;
  assists: number;
  total: number; // goals + assists
  /**
   * Points this player took the field for, from `PointRecord.line`. Zero for every
   * line when line tracking is off, which is what collapses the table back to the
   * scoring columns it has always had.
   */
  pointsPlayed: number;
  /** Of `pointsPlayed`, the ones their team received the pull for (O) and pulled (D). */
  oPoints: number;
  dPoints: number;
  /** Points played that their team won, and won from defence. */
  holds: number;
  breaks: number;
  /** Points played won minus points played lost. */
  plusMinus: number;
  /**
   * Turnovers attributed to this player, from the log's `turnoverId`. Zero means
   * zero, whether or not anybody was ever named: an unattributed turnover is not
   * this player's, so the honest figure for them is none.
   */
  turns: number;
  /**
   * Turnovers this player forced, from the log's `defenseId` — the blocks and the
   * marks that ran the stall out. The entry belongs to the team that *lost* the
   * disc, so a defence is counted against the other roster (see `turnoverPlayersDetail`).
   */
  defenses: number;
  /** Break chances while on the field — the same ceil(turnovers / 2) as `teamStats`. */
  breakChances: number;
  /** Predefined lines this player appeared in, by name, with how many points each. */
  lines: { name: string; points: number }[];
  /** The per-team aggregate of everything nobody was named on — see `playerStatLines`. */
  unassigned?: boolean;
}

/** The three column groups the report offers behind pills — see `sortPlayerStatLines`. */
export type PlayerStatView = 'scoring' | 'playing' | 'possession';

/**
 * Which goal and turnover entries still stand after the log's two corrections,
 * replayed exactly as `pointStory`'s `bucketLog` replays them so the player table
 * and the point-by-point story can never disagree about what happened.
 *
 * An `undo` takes back the goal it follows — the most recent one, so goals are a
 * stack — and re-opens that point, handing its turnovers back to the stretch of
 * play still open. An `undoTurnover` takes back that open stretch's last turnover.
 * Everything else in the log is a correction or a note; only the entries returned
 * here are real enough to count, so an undone goal never leaves a phantom goal or
 * assist on a player.
 */
function survivingGoalTurnoverEntries(log: LogEntry[]): {
  goals: LogEntry[];
  turnovers: LogEntry[];
} {
  const goals: LogEntry[] = [];
  /** One group of turnovers per finished point, newest last — `undo` re-opens it. */
  const closed: LogEntry[][] = [];
  let open: LogEntry[] = [];

  for (const e of log) {
    if (e.type === 'goal') {
      goals.push(e);
      closed.push(open);
      open = [];
    } else if (e.type === 'undo') {
      goals.pop();
      const reopened = closed.pop();
      if (reopened) open = [...reopened, ...open];
    } else if (e.type === 'turnover') {
      open = [...open, e];
    } else if (e.type === 'undoTurnover') {
      open = open.slice(0, -1);
    }
  }

  return { goals, turnovers: [...closed.flat(), ...open] };
}

/**
 * One line per player who has scored or assisted at least once, across the
 * given teams, sorted by goals+assists descending (ties broken by goals, then
 * name, for a stable and readable order). Reads scorer/assist attribution off
 * the goal log entries — the same place `goalPlayersDetail` reads it from —
 * rather than `points`, since a goal's players can be filled in after the
 * point already closed (SET_GOAL_PLAYERS).
 *
 * Naming a player is always optional, so the columns would otherwise quietly
 * fail to add up to the score. Each team therefore gets one **aggregate line**
 * pinned below the named players, counting the goals with no scorer and the goals
 * with no assist — the report says how much went unrecorded rather than dropping it.
 * It stops there: an unattributed *turnover* is nobody's, since the disc going back
 * the other way says nothing about who lost it or whether anyone won it, so the
 * possession columns carry no aggregate figure at all. Three things about it are
 * deliberate:
 *
 * - **A Callahan is not unrecorded.** `callahan` on the entry is an answer to
 *   "who assisted?" — nobody, by the rules — so it is skipped rather than
 *   inflating the assists column with an assist that never existed.
 * - **It is per team**, because Player mode lists both rosters behind a team
 *   filter, and a combined line could sit in neither half of it.
 * - **It never appears alone.** With no named player anywhere, the aggregate is
 *   the whole table and it says nothing the score doesn't already — the callers
 *   hide the section on an empty result, so the line has to not be the thing
 *   that makes it non-empty.
 *
 * With line tracking on (see lines.ts) the same table also carries who was on the
 * field, read off `PointRecord.line`. That widens two things. A player who took ten
 * points without scoring now gets a row — the inclusion test is "did anything happen
 * involving this player", not "did they score" — and the aggregate additionally
 * counts the **points with no line recorded**, so the points column adds up to the
 * game instead of quietly under-reporting the ones nobody registered. With line
 * tracking off no point carries a `line`, so every one of those fields is zero, the
 * inclusion test collapses back to goals-or-assists, and the table is exactly what
 * it has always been.
 *
 * `unassignedLabel` is what the aggregate line is called, in the reader's language.
 */
export function playerStatLines(
  state: GameState,
  teams: TeamId[],
  unassignedLabel = '',
): PlayerStatLine[] {
  type Acc = {
    team: TeamId;
    playerId: string;
    goals: number;
    assists: number;
    pointsPlayed: number;
    oPoints: number;
    dPoints: number;
    holds: number;
    breaks: number;
    plusMinus: number;
    turns: number;
    defenses: number;
    breakChances: number;
    lines: Map<string, number>;
  };
  const counts = new Map<string, Acc>();
  const unnamed = new Map<TeamId, { goals: number; assists: number; pointsPlayed: number }>();
  const acc = (team: TeamId, playerId: string): Acc => {
    const key = `${team}:${playerId}`;
    const cur: Acc = counts.get(key) ?? {
      team,
      playerId,
      goals: 0,
      assists: 0,
      pointsPlayed: 0,
      oPoints: 0,
      dPoints: 0,
      holds: 0,
      breaks: 0,
      plusMinus: 0,
      turns: 0,
      defenses: 0,
      breakChances: 0,
      lines: new Map(),
    };
    counts.set(key, cur);
    return cur;
  };
  const bumpUnnamed = (team: TeamId, field: 'goals' | 'assists' | 'pointsPlayed') => {
    const cur = unnamed.get(team) ?? { goals: 0, assists: 0, pointsPlayed: 0 };
    cur[field] += 1;
    unnamed.set(team, cur);
  };
  // Only the entries that survive the log's corrections — see the helper above.
  const { goals, turnovers } = survivingGoalTurnoverEntries(state.log);
  for (const e of goals) {
    if (e.team && teams.includes(e.team)) {
      if (e.scorerId) acc(e.team, e.scorerId).goals += 1;
      else bumpUnnamed(e.team, 'goals');
      if (e.assistId) acc(e.team, e.assistId).assists += 1;
      else if (!e.callahan) bumpUnnamed(e.team, 'assists');
    }
  }
  // A turnover's team is the side that lost the disc, which is who `turnoverId`
  // belongs to; `defenseId` is the player who forced it and therefore belongs to
  // the *other* roster — one entry feeds a turn on one side and a D on the other.
  // An unattributed half is counted for nobody, unlike an unattributed goal: a
  // turnover the other team gave away is not a D for anyone here (their throw may
  // simply have missed), so there is no figure the aggregate could honestly claim.
  for (const e of turnovers) {
    if (e.team) {
      const defending: TeamId = e.team === 'A' ? 'B' : 'A';
      if (e.turnoverId && teams.includes(e.team)) acc(e.team, e.turnoverId).turns += 1;
      if (e.defenseId && teams.includes(defending)) acc(defending, e.defenseId).defenses += 1;
    }
  }

  // Line tracking follows one team, so a point's `line` belongs to `trackedTeam`.
  // Points recorded before it was switched on carry no `line` at all and fall to the
  // aggregate, which is exactly how an unregistered point should read.
  const tracked = lineTeam(state.config);
  if (tracked && teams.includes(tracked)) {
    for (const p of state.points) {
      if (!p.line || p.line.length === 0) {
        bumpUnnamed(tracked, 'pointsPlayed');
        continue;
      }
      const onOffense = p.offense === tracked;
      const won = p.scoredBy === tracked;
      const chances = onOffense ? 0 : Math.ceil(p.turnovers / 2);
      for (const { playerId } of p.line) {
        const a = acc(tracked, playerId);
        a.pointsPlayed += 1;
        if (onOffense) a.oPoints += 1;
        else a.dPoints += 1;
        if (won) {
          if (onOffense) a.holds += 1;
          else a.breaks += 1;
        }
        a.plusMinus += won ? 1 : -1;
        a.breakChances += chances;
        if (p.lineName) a.lines.set(p.lineName, (a.lines.get(p.lineName) ?? 0) + 1);
      }
    }
  }

  const lines: PlayerStatLine[] = [...counts.values()].map(({ lines: named, ...rest }) => ({
    ...rest,
    label: playerLabel(findGamePlayer(state, rest.team, rest.playerId)),
    total: rest.goals + rest.assists,
    lines: [...named.entries()]
      .map(([name, points]) => ({ name, points }))
      .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name)),
  }));
  if (lines.length === 0) return [];
  const sorted = sortPlayerStatLines(lines, 'scoring');

  const aggregates: PlayerStatLine[] = teams.flatMap((team) => {
    const u = unnamed.get(team);
    if (!u || u.goals + u.assists + u.pointsPlayed === 0) return [];
    return [
      {
        team,
        playerId: '',
        label: unassignedLabel,
        goals: u.goals,
        assists: u.assists,
        total: u.goals + u.assists,
        pointsPlayed: u.pointsPlayed,
        oPoints: 0,
        dPoints: 0,
        holds: 0,
        breaks: 0,
        plusMinus: 0,
        turns: 0,
        defenses: 0,
        breakChances: 0,
        lines: [],
        unassigned: true,
      },
    ];
  });
  return [...sorted, ...aggregates];
}

/**
 * Orders the table for one view, so the screen, the copied text and the shared card
 * can never disagree about who is at the top. Each view sorts by the column it is
 * about — a Defence view ranked by goals would be answering a different question —
 * and every one falls back to the label, so the order is stable and readable.
 *
 * The aggregate always ends up last, whatever the view. It stands for nobody, so
 * ranked among the players it would read as a very good one; pinning it here rather
 * than in the caller means re-sorting a list that already contains it (which the
 * report does on every view switch) can't shuffle it back into the middle.
 */
export function sortPlayerStatLines(
  lines: PlayerStatLine[],
  view: PlayerStatView,
): PlayerStatLine[] {
  const byLabel = (a: PlayerStatLine, b: PlayerStatLine) => a.label.localeCompare(b.label);
  const rank: Record<PlayerStatView, (a: PlayerStatLine, b: PlayerStatLine) => number> = {
    playing: (a, b) =>
      b.pointsPlayed - a.pointsPlayed || b.plusMinus - a.plusMinus || byLabel(a, b),
    // Ranked by the defences made, not by the first column: Turns leads the view
    // because it is the disc's story in order, but a table sorted by it would be a
    // leaderboard of the sloppiest player on the team.
    possession: (a, b) =>
      b.defenses - a.defenses || b.breakChances - a.breakChances || byLabel(a, b),
    scoring: (a, b) => b.total - a.total || b.goals - a.goals || byLabel(a, b),
  };
  return [...lines].sort(
    (a, b) => Number(a.unassigned ?? false) - Number(b.unassigned ?? false) || rank[view](a, b),
  );
}

export function findPlayer(players: PlayerInfo[], id?: string): PlayerInfo | undefined {
  if (!id) return undefined;
  return players.find((p) => p.id === id);
}

/**
 * A player of this game by id: the roster first, then whoever was removed from it
 * mid-game. Everything that names a player for something already recorded — the log,
 * the report — goes through this, so taking someone off the roster stops the pickers
 * offering them without blanking out the goals they already scored.
 */
export function findGamePlayer(
  state: GameState,
  team: TeamId,
  id?: string,
): PlayerInfo | undefined {
  return findPlayer(state.config.players[team], id) ?? findPlayer(state.removedPlayers[team], id);
}

export function playerLabel(player?: PlayerInfo): string {
  if (!player) return '';
  return player.number ? `#${player.number} ${player.name}`.trim() : player.name;
}
