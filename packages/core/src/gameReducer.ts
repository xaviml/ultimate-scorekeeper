import { teamNameCase, withTeamNameCase } from './teamName';
import type {
  Action,
  GameConfig,
  GameState,
  Gender,
  GoalSnapshot,
  LinePlayer,
  LogEdit,
  LogEntry,
  LogType,
  PassRun,
  StoppagePlayer,
  TeamId,
  TimeoutConfig,
} from './types';
import { findGamePlayer, findPlayer, playerLabel } from './stats';
import { lineTrackedFor, lineTrackingEnabled } from './lines';
import { uid } from './uid';

export const defaultConfig: GameConfig = {
  division: 'mixed',
  fieldNumber: '1',
  teams: {
    A: { name: 'TEAM A', color: '#d94141' },
    B: { name: 'TEAM B', color: '#2f6fd9' },
  },
  mixedRule: 'A',
  startingOffense: 'A',
  startingSide: 'A',
  startingRatio: 'female',
  winConditionsEnabled: true,
  targetScore: 15,
  halfTimeEnabled: true,
  halfScore: 8,
  timeLimitMinutes: 100,
  halfTimeLimitMinutes: 55,
  halfTimeBreakSeconds: 75,
  endCap: { kind: 'cap', plus: 1 },
  halfCap: { kind: 'cap', plus: 1 },
  lineSize: 7,
  timeouts: {
    enabled: true,
    perHalf: 2,
    perGame: null,
    durationSeconds: 75,
    disallowLastFiveMinutes: false,
  },
  // Off by default: hydration breaks only exist when the officials declare the
  // hot-weather protocol. The numbers are the ones they most often declare (WFDF
  // Appendix B4.3 in practice: 3 minutes, at 4 and at 12).
  waterBreaks: { enabled: false, atScores: [4, 12], durationSeconds: 180 },
  startingTime: { enabled: false, time: '' },
  statsMode: 'none',
  trackedTeam: null,
  trackTurnovers: false,
  trackGoalPlayers: true,
  trackTurnoverPlayers: false,
  trackPasses: false,
  // Tracking itself is off by default, so a game set up the way it always has been
  // is untouched. The gender check, once turned on, defaults to following the ratio
  // this default config is already set to play (mixed, Rule A — see
  // ratioGenderCheckAvailable, which ConfigScreen re-derives this against as the
  // division/mixedRule fields change).
  lines: { enabled: false, genderCheck: 'gameRatio', fixedFemale: 3, saved: [] },
  players: { A: [], B: [] },
};

/**
 * Whether anything at all is attributed in this game — any mode but `none`. This
 * is the "is there a team to name?" gate: the team a call, a travel or a stoppage
 * is recorded against. It deliberately says nothing about *what* gets recorded;
 * for turnovers ask `turnoversTracked`, and for a roster `playerTrackingFor`.
 */
export function statsTrackingEnabled(config: GameConfig): boolean {
  return config.statsMode !== 'none';
}

/**
 * Whether this game records turnovers — the Turn button and everything derived
 * from it: the possession rule, per-point possession seconds, the live possession
 * ledger and the turnover-derived rows of the report.
 *
 * The flag alone isn't enough: with nothing attributed there is no team to record
 * a turnover against, so `none` refuses whatever the flag says (which is what
 * makes the flag safe to leave set while switching detail on the config screen).
 */
export function turnoversTracked(config: GameConfig): boolean {
  return statsTrackingEnabled(config) && config.trackTurnovers;
}

/**
 * Whether `team`'s specific players get attributed in this game — the goal/assist
 * picker, a turnover's role (drop or D), an injury's named-player picker. True in
 * `players` mode for the team named by `trackedTeam`, or for both when it is null.
 * The team a game does not follow stays at team-only detail, never a player picker.
 */
export function playerTrackingFor(config: GameConfig, team: TeamId): boolean {
  return (
    config.statsMode === 'players' && (config.trackedTeam === null || config.trackedTeam === team)
  );
}

/** The teams this game keeps a roster for, in board order. Empty without player detail. */
export function rosterTeams(config: GameConfig): TeamId[] {
  return (['A', 'B'] as TeamId[]).filter((team) => playerTrackingFor(config, team));
}

/**
 * Whether a goal by `team` stops to ask who scored and who assisted. Needs both
 * the flag and a roster for that team — the question has no answers otherwise.
 */
export function goalPlayersTracked(config: GameConfig, team: TeamId): boolean {
  return config.trackGoalPlayers && playerTrackingFor(config, team);
}

/**
 * Whether tapping Turn stops to ask who lost the disc and who forced it. The
 * setting alone isn't enough on either side: turnovers have to be recorded at all
 * for there to be a tap, and a game with no roster has no player question to ask.
 */
export function turnoverPlayersTracked(config: GameConfig): boolean {
  return (
    turnoversTracked(config) &&
    config.trackTurnoverPlayers &&
    (playerTrackingFor(config, 'A') || playerTrackingFor(config, 'B'))
  );
}

/**
 * Whether this game counts completed passes — the Pass button, its badge, the
 * Passes column in the live stats grid and the Passes row in the report.
 *
 * Nested under turnovers rather than sitting beside them, and not for tidiness: a
 * pass is credited to whoever is holding the disc, and `possessionTeam` only
 * changes hands when the Turn button exists. Without turnovers every pass in a
 * point would be credited to the team that received the pull, which for a followed
 * team would mean recording their O-points and silently dropping their D-points.
 */
export function passesTracked(config: GameConfig): boolean {
  return turnoversTracked(config) && config.trackPasses;
}

const other = (t: TeamId): TeamId => (t === 'A' ? 'B' : 'A');

/** How long an injury/technical stoppage may sit unresolved before the game clock auto-stops (see TICK), same threshold whether the stoppage started mid-point or between points. */
const PROLONGED_STOPPAGE_SECONDS = 2 * 60;

/** No more than this much real time is ever caught up in one TICK — see there. */
const MAX_CATCH_UP_SECONDS = 6 * 60 * 60;

/**
 * The instant a second being replayed by a catch-up TICK actually ended, while one
 * is running; null otherwise. Set and cleared only by TICK, around its loop. It is
 * what lets an entry logged inside that loop — a cap, a stoppage auto-stopping the
 * clock — carry the time it happened rather than the time the volunteer came back.
 */
let replayNowMs: number | null = null;
const nowMs = () => replayNowMs ?? Date.now();

function wallClock(): string {
  return new Date(nowMs()).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    // 24-hour whatever the phone's locale: a tournament schedule is written that way.
    hourCycle: 'h23',
  });
}

function log(
  state: GameState,
  type: LogType,
  team?: TeamId,
  detail?: string,
  extra?: Pick<
    LogEntry,
    | 'turnoverId'
    | 'defenseId'
    | 'callKind'
    | 'resolution'
    | 'resolutionSeconds'
    | 'stoppageKind'
    | 'stoppagePlayers'
    | 'pointSeconds'
    | 'score'
    | 'isBreak'
  >,
): GameState {
  return {
    ...state,
    log: [
      ...state.log,
      {
        id: state.nextLogId,
        wallClock: wallClock(),
        atMs: nowMs(),
        gameSeconds: state.gameSeconds,
        type,
        team,
        detail,
        ...extra,
      },
    ],
    nextLogId: state.nextLogId + 1,
  };
}

/**
 * Who an injury stoppage is attributed to: the players named, plus the generic
 * "this team, nobody in particular" attribution the team-only pickers produce
 * (see PendingStoppage.team).
 *
 * A team badge only makes sense when every injured party — named player or
 * generic team — is on the same side; more than one side involved (or nobody
 * named at all) leaves it off, and the label carries the full attribution
 * instead. Shared by STOPPAGE and EDIT_LOG_ENTRY so a corrected injury reads
 * exactly like one recorded right the first time.
 */
function injuryAttribution(
  state: GameState,
  team: TeamId | undefined,
  players: StoppagePlayer[] | undefined,
): { team?: TeamId; label?: string } {
  const named = players ?? [];
  const teams = [...new Set([...named.map((p) => p.team), ...(team ? [team] : [])])];
  const namedLabels = named
    .map((p) => {
      const label = playerLabel(findGamePlayer(state, p.team, p.playerId));
      return teams.length > 1 ? `${state.config.teams[p.team].name}: ${label}` : label;
    })
    .filter(Boolean);
  const label = team
    ? [...namedLabels, state.config.teams[team].name].join(', ')
    : namedLabels.join(', ');
  return { team: teams.length === 1 ? teams[0] : undefined, label: label || undefined };
}

/**
 * WFDF Appendix, Rule A ("prescribed"): the starting ratio applies to point 1,
 * then the ratio alternates every two points (A, B, B, A, A, B, B, ...).
 * pointIndex is 0-based (the point about to be played).
 */
export function ruleARatio(start: Gender, pointIndex: number): Gender {
  const flip: Gender = start === 'male' ? 'female' : 'male';
  // Pattern by index: 0:start 1:flip 2:flip 3:start 4:start 5:flip 6:flip ...
  const block = Math.floor((pointIndex + 1) / 2);
  return block % 2 === 0 ? start : flip;
}

/**
 * Which of the two points a gender is played for `pointIndex` is — 1 or 2 — or
 * null for point 1, which stands alone before the alternation begins and is never
 * a pair's second half. Mirrors `ruleARatio`'s own pattern (0:start 1:flip 2:flip
 * 3:start 4:start ...): index 0 is unpaired, and every pair after it is two
 * consecutive indices sharing one gender.
 */
export function ratioBlockPosition(pointIndex: number): 1 | 2 | null {
  if (pointIndex <= 0) return null;
  return (((pointIndex - 1) % 2) + 1) as 1 | 2;
}

/**
 * The ratio the point at `pointIndex` (0-based) is played to, or null where the game
 * has none — Rule B leaves it to the end zone, and the open and women's divisions
 * never compute one.
 *
 * **Read this rather than `state.ratio` when the question is about a point that has
 * not started yet.** A point begins the moment the goal before it is recorded, but
 * `ratio` only advances at `PULL_THROWN` — so between points `state.ratio` is still
 * the finished point's and `state.nextRatio` is the one about to be played. Deriving
 * from the index sidesteps that window entirely: the live point is
 * `state.points.length` (a point is appended when it ends), and the one after it is
 * `state.points.length + 1`, which is not in state at all.
 */
export function ratioForPoint(config: GameConfig, pointIndex: number): Gender | null {
  return config.division === 'mixed' && config.mixedRule === 'A'
    ? ruleARatio(config.startingRatio, pointIndex)
    : null;
}

export function createInitialState(config: GameConfig = defaultConfig): GameState {
  return {
    id: uid(),
    phase: 'config',
    config: withTeamNameCase(config),
    status: 'notStarted',
    statusBeforePause: null,
    statusBeforeTimeout: null,
    pauseSilent: false,
    pauseTeam: null,
    pauseElapsedSeconds: 0,
    half: 1,
    scores: { A: 0, B: 0 },
    // Rule B leaves the ratio to the end zone the teams are playing into — the
    // scorekeeper never tracks or announces it, same as open/women divisions.
    ratio: config.division === 'mixed' && config.mixedRule === 'A' ? config.startingRatio : null,
    nextRatio: null,
    pullingTeam: other(config.startingOffense),
    offenseTeam: config.startingOffense,
    possessionTeam: null,
    pointTurnovers: 0,
    passRuns: [],
    possessionSeconds: { A: 0, B: 0 },
    aliveSeconds: 0,
    turnoversCommitted: { A: 0, B: 0 },
    passesCompleted: { A: 0, B: 0 },
    gameSeconds: 0,
    clockAnchorMs: null,
    startingAtMs: null,
    pointStartSeconds: null,
    secondary: null,
    startWarned: false,
    timeoutsUsed: { A: { half1: 0, half2: 0 }, B: { half1: 0, half2: 0 } },
    timeoutTeam: null,
    cappedTarget: null,
    halfCappedTarget: null,
    timeCapReached: false,
    halfTimeCapReached: false,
    halftimePlayed: false,
    halfAnnounced: false,
    gameAnnounced: false,
    waterBreaksTaken: [],
    pendingCall: null,
    pendingStoppage: null,
    points: [],
    log: [],
    history: [],
    nextLogId: 1,
    assist: 'welcome',
    ratioSignalId: 0,
    line: [],
    pointLine: [],
    nextLine: null,
    lineName: null,
    removedPlayers: { A: [], B: [] },
  };
}

/**
 * Central validation: may this team's score change right now?
 *
 * Also blocks while a player call is unresolved (`pendingCall`): the disc is
 * dead until it's settled, so a goal or turnover can't be logged out from
 * under an open dispute — that would leave the call permanently stuck with
 * no way to resolve it against a point that has already moved on.
 */
export function canScore(state: GameState): { ok: boolean; reason?: string } {
  if (state.phase !== 'game' || state.status === 'notStarted' || state.status === 'awaitingStart')
    return { ok: false, reason: 'gameNotStarted' };
  if (state.status === 'finished') return { ok: false, reason: 'gameFinished' };
  if (state.status === 'paused') return { ok: false, reason: 'gamePaused' };
  if (state.status === 'timeout') return { ok: false, reason: 'timeoutActive' };
  if (state.status === 'halftime') return { ok: false, reason: 'halftimeActive' };
  if (state.status === 'waterBreak') return { ok: false, reason: 'waterBreakActive' };
  if (state.status === 'awaitingPull') return { ok: false, reason: 'pullNotThrown' };
  if (state.pendingCall !== null) return { ok: false, reason: 'callPending' };
  // A stoppage doesn't touch status (see canStoppage), so it has to be checked
  // explicitly here too — otherwise GOAL/TURNOVER stay live under an open injury
  // or technical call, same reason timeoutAvailability already guards against it.
  if (state.pendingStoppage !== null) return { ok: false, reason: 'stoppageInProgress' };
  return { ok: true };
}

/**
 * A turnover can only be registered while the disc is genuinely in play, which is
 * exactly when the score may change — so the blocking reasons (and therefore the
 * `assist_blocked_*` messages the UI shows) are shared with canScore.
 */
export function canTurnover(state: GameState): { ok: boolean; reason?: string } {
  const base = canScore(state);
  if (!base.ok) return base;
  if (state.possessionTeam === null) return { ok: false, reason: 'pullNotThrown' };
  return { ok: true };
}

/**
 * May the last turnover be taken back (long-press on Turn)? Same conditions as
 * recording one — it is the same button, and possession only means anything while
 * the disc is live — plus something to take back: only a turnover recorded in the
 * point being played can be undone, since undoing hands the disc to the other team
 * and on a point with no turnovers that would take it off the receiving team.
 */
export function canUndoTurnover(state: GameState): { ok: boolean; reason?: string } {
  const base = canTurnover(state);
  if (!base.ok) return base;
  if (state.pointTurnovers === 0) return { ok: false, reason: 'noTurnoverToUndo' };
  return { ok: true };
}

/**
 * Which team a pass tapped right now would be credited to, or null if none would.
 *
 * It is simply whoever holds the disc — in every game, a game following a single
 * team (`trackedTeam`) included. Counting the other side there is optional rather
 * than refused: a coach who only cares about their own team just doesn't tap while
 * the other side has it, and `passesFor` keeps the report reading as if they had
 * never been counted until a pass actually lands on them.
 */
export function passTeam(state: GameState): TeamId | null {
  if (!passesTracked(state.config)) return null;
  return state.possessionTeam;
}

/**
 * This team's lifetime pass count, or null when this game counts no passes for
 * them. Null and 0 say opposite things and both consumers need the distinction: 0
 * is "we were counting and they completed none", null is "nobody was counting this
 * side", which renders as "—".
 *
 * Null means either passes are off entirely, or a single team is followed, this is
 * the other one, and not a single pass has been recorded for them. The Pass button
 * counts whoever has the disc in every game, so for the unfollowed side counting is
 * the volunteer's choice, and the only evidence of that choice is a pass on the
 * board: none and the report reads exactly as a one-team game always has (a dash,
 * no average, no passes on their possessions); one and they get every pass figure
 * a both-teams game gives them. The followed team always has a figure, 0 included.
 *
 * It lives here rather than in `teamStats` so the live stats grid, the report's
 * Passes row and "Point by point" read one rule and cannot drift — the same reason
 * `teamStatRows` is shared with the on-screen table. (`stats.ts` cannot own it:
 * `gameReducer` already imports from `stats`, and reaching back the other way for
 * the gate would make the first import cycle in `src/state`.)
 *
 * Unlike `breakChances` this is the plain lifetime counter rather than something
 * re-derived from `points`, so the point in progress is already in it and there is
 * no finished-game double count to sidestep.
 */
export function passesFor(state: GameState, team: TeamId): number | null {
  if (!passesTracked(state.config)) return null;
  const followed = state.config.trackedTeam;
  const passes = state.passesCompleted[team];
  if (followed !== null && followed !== team && passes === 0) return null;
  return passes;
}

/**
 * The possession in progress and the passes thrown in it, or null between points
 * (and for the whole of a game that counts no passes). It is what the Pass badge
 * shows, which is why the badge restarts at every turnover and carries exactly one
 * team's colour — see `GameState.passRuns`.
 */
export function currentPassRun(state: GameState): PassRun | null {
  return state.passRuns[state.passRuns.length - 1] ?? null;
}

/**
 * Every possession this team has had, the point in progress included. `GOAL`
 * consumes `state.passRuns` in the same update it appends the point to `points`,
 * so the two sources are disjoint by construction — this needs none of the
 * finished-game guard `breakChances` has to carry.
 */
function passRunsFor(state: GameState, team: TeamId): PassRun[] {
  return [...state.points.flatMap((p) => p.passRuns ?? []), ...state.passRuns].filter(
    (r) => r.team === team,
  );
}

/**
 * Passes per possession — this team's passes divided by the number of times they
 * held the disc. A point nobody turned over is a single possession, so "the
 * average over the whole point" is not a special case here, it is the same rule
 * with a denominator of one.
 *
 * Null for a team the game does not count (see `passesFor`) and for one that has
 * not held the disc yet. Also null for a game stored before runs were recorded:
 * its points carry a per-team total but not the possessions to divide it by, so
 * the total row still reads and this one honestly says nothing.
 *
 * The numerator is summed from the runs rather than taken from `passesCompleted`,
 * which the total row uses. In every game that recorded runs the two are equal by
 * construction; where they could differ — a game half-recorded by the older build
 * — the runs are the half this average can actually speak for.
 */
export function passAverageFor(state: GameState, team: TeamId): number | null {
  if (passesFor(state, team) === null) return null;
  const runs = passRunsFor(state, team);
  if (runs.length === 0) return null;
  return runs.reduce((sum, r) => sum + r.passes, 0) / runs.length;
}

/**
 * The pass counted onto the possession in progress.
 *
 * A run list that is empty, or standing on the team that does not have the disc,
 * opens a fresh run rather than dropping the tap — the case is a game revived
 * mid-point from a build that recorded no runs, where the honest thing is to start
 * counting this possession from here rather than to refuse or to credit passes to
 * a possession nobody recorded.
 */
function addPass(runs: PassRun[], team: TeamId, delta: 1 | -1): PassRun[] {
  const last = runs[runs.length - 1];
  if (!last || last.team !== team) return delta === 1 ? [...runs, { team, passes: 1 }] : runs;
  return [...runs.slice(0, -1), { team, passes: last.passes + delta }];
}

/**
 * May a pass be recorded right now? The disc has to be genuinely in play, which is
 * exactly the window a turnover needs, plus a team to credit it to (see `passTeam`).
 */
export function canPass(state: GameState): { ok: boolean; reason?: string } {
  const base = canTurnover(state);
  if (!base.ok) return base;
  if (passTeam(state) === null) return { ok: false, reason: 'passesNotTracked' };
  return { ok: true };
}

/**
 * May the last pass be taken back (long-press on Pass)? Same window as recording
 * one, plus something to take back — and specifically something belonging to the
 * team holding the disc now.
 *
 * A pass never changes possession, so the last pass of a point is the current
 * holder's, right up until a turnover: after one, the preceding pass belongs to the
 * team that just gave the disc away. This deliberately refuses there rather than
 * reaching back across the turnover. A mis-tap is corrected on the spot, before
 * anything else happens; guessing once the disc has changed hands would mean
 * silently taking a pass off a team that really threw it, which is worse than
 * saying no — the same argument as canUndoTurnover refusing on a point with none.
 */
export function canUndoPass(state: GameState): { ok: boolean; reason?: string } {
  const base = canPass(state);
  if (!base.ok) return base;
  const run = currentPassRun(state);
  if (run === null || run.team !== passTeam(state) || run.passes === 0)
    return { ok: false, reason: 'noPassToUndo' };
  return { ok: true };
}

/**
 * Whether the possession rule belongs on the scoreboard. It follows the Turn
 * button rather than tracking in general: a game recording turnovers shows it from
 * the first pull onward, with no reason to wait for a first press before telling
 * the volunteer who has the disc — but without turnovers possession can only
 * change at a goal, where the rule would just repeat the pull chip.
 */
export function possessionTracked(state: GameState): boolean {
  return turnoversTracked(state.config);
}

/**
 * May a bookkeeping-only event (travel, a call, a free-text note) be recorded
 * right now? A stoppage is the exception that has its own, wider guard — see
 * canStoppage.
 *
 * More permissive than canScore in one respect only: an SOTG pause doesn't block
 * it — a foul called as the teams line up is still a foul. But a timeout, half-time
 * or a water break is a break in play, not a pause mid-dispute, so recording waits
 * for the game to resume, same as scoring does.
 *
 * `requiresPull` narrows this further to events that only make sense once the
 * disc is actually live: a travel, any of the seven calls (off-side included —
 * nothing has happened yet for the marker to call). A free-text note is the one
 * recorded event that never passes it: it isn't about the play, so there's
 * nothing about the pull it needs to wait for.
 *
 * `allowDuringBreaks` widens it the other way, and for the same reason: a note
 * is not about the play, so a timeout or half-time is no reason to refuse it —
 * a break is exactly when a volunteer has a free hand to jot something down.
 * Only the note passes this; everything else describes play and still waits for
 * play to resume.
 */
export function canRecordEvent(
  state: GameState,
  opts?: { requiresPull?: boolean; allowDuringBreaks?: boolean },
): { ok: boolean; reason?: string } {
  if (state.phase !== 'game' || state.status === 'awaitingStart' || state.status === 'notStarted')
    return { ok: false, reason: 'gameNotStarted' };
  if (state.status === 'finished') return { ok: false, reason: 'gameFinished' };
  if (!opts?.allowDuringBreaks) {
    if (state.status === 'timeout') return { ok: false, reason: 'timeoutActive' };
    if (state.status === 'halftime') return { ok: false, reason: 'halftimeActive' };
    if (state.status === 'waterBreak') return { ok: false, reason: 'waterBreakActive' };
  }
  if (opts?.requiresPull && state.status === 'awaitingPull')
    return { ok: false, reason: 'pullNotThrown' };
  return { ok: true };
}

/**
 * Is play halted by something that has to be cleared before anything else can
 * happen — an open injury/technical stoppage, or a stopped clock (SOTG, the manual
 * pause, or a stoppage that ran past two minutes)?
 *
 * Everything that measures a stretch of play waits on this: the pull clock, a
 * running timeout, the half-time break and an open call's discussion timer all
 * freeze while it is true and resume from exactly where they were (see TICK). A
 * pause freezes them for free by leaving the status they tick under; a stoppage
 * leaves the status alone, which is why it needs saying here.
 */
export function playHalted(state: GameState): boolean {
  return state.pendingStoppage !== null || state.status === 'paused';
}

/**
 * May a stoppage — injury, technical, or an SOTG/manual pause — be raised right now?
 *
 * Deliberately not canRecordEvent: a stoppage is the one thing that interrupts
 * whatever else is running, because on the field it already has. So it is available
 * for the whole game, between points and during a timeout, half-time or an open
 * call included; only a game that hasn't started or has finished refuses it.
 *
 * The one bar is a stoppage already in progress: the buttons that resolve one
 * answer exactly one question, so the volunteer clears that one first (the action
 * row says as much rather than going quietly dead).
 */
export function canStoppage(state: GameState): { ok: boolean; reason?: string } {
  if (state.phase !== 'game' || state.status === 'notStarted' || state.status === 'awaitingStart')
    return { ok: false, reason: 'gameNotStarted' };
  if (state.status === 'finished') return { ok: false, reason: 'gameFinished' };
  if (playHalted(state)) return { ok: false, reason: 'stoppageInProgress' };
  return { ok: true };
}

/**
 * May a hydration break be called by hand right now (the water-break entry in the
 * stoppage dialog)?
 *
 * WFDF puts these breaks in the transitions, never mid-point — so unlike a stoppage,
 * which interrupts whatever is running because on the field it already has, this is
 * only offered in the gap the teams are already standing in: after a goal and before
 * the pull is thrown. That is also the only status the break can hand back to when it
 * ends (see WATER_BREAK_END), which is what keeps it from having to remember a way
 * back the way a timeout does.
 *
 * It stays open before the very first pull of a half — the teams are lining up there
 * exactly as they are between points, and the break returns them to the same place.
 */
export function canWaterBreak(state: GameState): { ok: boolean; reason?: string } {
  if (state.phase !== 'game' || state.status === 'notStarted' || state.status === 'awaitingStart')
    return { ok: false, reason: 'gameNotStarted' };
  if (state.status === 'finished') return { ok: false, reason: 'gameFinished' };
  // A stoppage (or a stopped clock) has priority over everything else: a break
  // started under one would be frozen by it anyway (see playHalted).
  if (playHalted(state)) return { ok: false, reason: 'stoppageInProgress' };
  if (state.status !== 'awaitingPull') return { ok: false, reason: 'waterBreakNotNow' };
  return { ok: true };
}

/**
 * May the line be registered right now? Open for the whole game — including
 * **before it starts**, where the first point's line is decided exactly as every
 * other one is, in the gap while the teams line up. `notStarted` and
 * `awaitingStart` are that gap for point one, and nothing between there and the
 * first pull disturbs it: `beginPlay` and `PULL_THROWN` both leave the line alone.
 *
 * The `next` form is the exception, open only while the disc is live — anywhere
 * else the gap the volunteer is standing in *is* the next point, so there is
 * nothing further ahead to pre-register.
 *
 * Deliberately not built on `canRecordEvent`, and deliberately blind to
 * `playHalted`: a substitution after an injury is the single case the `sub` flag
 * exists for, so a stoppage — the very thing that brought the sub on — must not be
 * what closes the door. A timeout and half-time stay open for the same reason,
 * since that is when a line is decided. Nothing here touches the score, the clock
 * or possession, so there is no play to get ahead of.
 */
export function canSetLine(
  state: GameState,
  opts: { next?: boolean } = {},
): { ok: boolean; reason?: string } {
  if (!lineTrackingEnabled(state.config)) return { ok: false, reason: 'lineNotTracked' };
  if (state.phase !== 'game') return { ok: false, reason: 'gameNotStarted' };
  if (state.status === 'finished') return { ok: false, reason: 'gameFinished' };
  if (opts.next && state.status !== 'live') return { ok: false, reason: 'lineNextNotNow' };
  return { ok: true };
}

/**
 * May the teams be renamed to these names? The same two rules the setup screen's
 * Start button enforces — both named, and not the same name — and nothing about the
 * game's status: the field and the names are bookkeeping, so they stay correctable
 * from kickoff until after the final whistle. `reason` is the i18n key the game
 * setup dialog shows under its Save button.
 */
export function canEditGameInfo(teams: Record<TeamId, { name: string }>): {
  ok: boolean;
  reason?: 'teamNameRequired' | 'duplicateTeamNames';
} {
  const a = teams.A.name.trim().toLowerCase();
  const b = teams.B.name.trim().toLowerCase();
  if (!a || !b) return { ok: false, reason: 'teamNameRequired' };
  if (a === b) return { ok: false, reason: 'duplicateTeamNames' };
  return { ok: true };
}

/**
 * The rows one recorded event writes, in the order it writes them. An attribution
 * edit applies to the whole group, so the log can never say a foul was Red's on
 * one line and Blue's on the next; the first type in each group opens an episode,
 * and only one episode of a kind can ever be open at a time (see PendingCall /
 * PendingStoppage), which is what makes finding a row's partners exact.
 *
 * The silent manual pause (`pauseStart`/`pauseEnd`) is absent on purpose: it is
 * never attributed to a team, so it has nothing for an edit to keep in sync.
 */
const EPISODE_GROUPS: LogType[][] = [
  ['call', 'callResolved'],
  ['stoppage', 'stoppageClockStopped', 'stoppageResolved'],
  ['sotgStart', 'sotgEnd'],
];

/** The rows that close an episode — their absence is what makes it still open. */
const EPISODE_CLOSERS: LogType[] = ['callResolved', 'stoppageResolved', 'sotgEnd'];

/**
 * Every index belonging to the same episode as `index`: the opening row, that row
 * itself and whatever else the same event wrote. Just `[index]` for the types that
 * write a single row (a goal, a turnover, a travel, a note).
 */
export function episodeIndices(log: LogEntry[], index: number): number[] {
  const group = EPISODE_GROUPS.find((g) => g.includes(log[index].type));
  if (!group) return [index];
  const [opener] = group;
  let start = index;
  while (start > 0 && log[start].type !== opener) start--;
  const indices: number[] = [];
  for (let i = start; i < log.length; i++) {
    if (i > start && log[i].type === opener) break; // the next episode of the same kind
    if (group.includes(log[i].type)) indices.push(i);
  }
  return indices;
}

/**
 * Which question the log dialog's pencil asks for an entry, or null when there is
 * nothing to fix — in which case the row shows no pencil at all.
 *
 * It mirrors this game's stats detail rather than widening it: an edit re-asks the
 * question the app asked when the event was recorded, so a game that never asked
 * which team (statsMode 'none') has nothing to edit on a call, and a team whose
 * players are not tracked has nothing to edit on its goals. It reads the detail
 * and not the track* flags, though — attaching players to a goal or a turnover
 * afterwards is a correction, and corrections stay available whatever the game was
 * set up to ask at the time. What is deliberately
 * NOT here: which team scored, whether a goal happened at all, the kind of call or
 * stoppage, and a timeout's team — the first two are what undo is for, and the
 * rest would rewrite what the event *was* rather than who it involved.
 */
export function logEditKind(state: GameState, entry: LogEntry): LogEdit['kind'] | null {
  const { config } = state;
  switch (entry.type) {
    case 'goal':
      return entry.team && playerTrackingFor(config, entry.team) ? 'goalPlayers' : null;
    case 'turnover':
      // The team is possession-derived, so only the players are editable — and only
      // when at least one of the two sides involved has a roster to pick from.
      if (!entry.team) return null;
      return playerTrackingFor(config, entry.team) || playerTrackingFor(config, other(entry.team))
        ? 'turnoverPlayers'
        : null;
    case 'stoppage':
    case 'stoppageClockStopped':
    case 'stoppageResolved':
      if (!statsTrackingEnabled(config)) return null;
      return entry.stoppageKind === 'injury' ? 'injury' : 'team';
    case 'callResolved':
      return statsTrackingEnabled(config) ? 'callResolution' : null;
    case 'call':
    case 'travel':
    case 'sotgStart':
    case 'sotgEnd':
      return statsTrackingEnabled(config) ? 'team' : null;
    case 'note':
      return 'note';
    default:
      return null;
  }
}

/**
 * Whether the editor offers a way back to no team at all. Only a technical
 * stoppage's team was ever optional (StoppageDialog's "No team" skip); a call, a
 * travel and an SOTG stoppage all had to name one to be recorded, so clearing
 * theirs would put the log in a state the app cannot produce.
 */
export function logEditAllowsNoTeam(entry: LogEntry): boolean {
  return entry.stoppageKind === 'technical';
}

/**
 * May this entry be deleted (the log dialog's bin)? Only the newest one, and only
 * the handful of types whose effect on the game can be rewound completely:
 *
 * - a turnover — exactly what a long-press on Turn already undoes (see
 *   UNDO_TURNOVER), which is the code the delete reuses;
 * - a call, resolved or not — bookkeeping either way, and the two rows go together;
 * - a travel or a note — bookkeeping with no state behind it at all.
 *
 * Everything else keeps its row. A goal is undone with a long-press on the score,
 * which is a rule with a snapshot behind it; a stoppage, a timeout or a break moves
 * the clock and the status, and rewinding those from the log is where the corner
 * cases live. Restricting deletion to the newest entry is what keeps this list
 * short: nothing has happened since, so there is nothing to reconcile.
 */
export function canDeleteLogEntry(state: GameState, entry: LogEntry): boolean {
  if (state.log[state.log.length - 1]?.id !== entry.id) return false;
  switch (entry.type) {
    case 'turnover':
      return canUndoTurnover(state).ok;
    case 'call':
    case 'callResolved':
    case 'travel':
    case 'note':
      return true;
    default:
      return false;
  }
}

/**
 * The ids of the goal rows still standing, oldest first. A goal appends one
 * PointRecord and one log row, and only the most recently scored goal can be undone
 * (canUndo) — but an undo that had something logged after it leaves the goal row in
 * place and appends a correction instead (see UNDO_GOAL), so the n-th goal row is not
 * simply the n-th point. Replaying the log the way UNDO_GOAL did it — each 'undo'
 * drops the goal row most recently added to the list — gives the rows that map
 * one-to-one onto the live points.
 */
function liveGoalIds(log: LogEntry[]): number[] {
  const live: number[] = [];
  for (const e of log) {
    if (e.type === 'goal') live.push(e.id);
    else if (e.type === 'undo') live.pop();
  }
  return live;
}

/** The point a goal log entry belongs to, or null. See `liveGoalIds`. */
function pointIndexForGoal(log: LogEntry[], id: number): number | null {
  const index = liveGoalIds(log).indexOf(id);
  return index === -1 ? null : index;
}

/**
 * The configured water-break scores that this game has now reached and not yet used
 * — read against the LEADING score, since the protocol is announced as "a break when
 * the first team reaches N". Empty whenever automatic breaks are switched off.
 *
 * Called from GOAL (does this goal trigger one?) and from WATER_BREAK_START (a break
 * called by hand consumes whatever was already due, so the automatic one doesn't fire
 * again on the next goal).
 */
function dueWaterBreaks(state: GameState): number[] {
  const { enabled, atScores } = state.config.waterBreaks;
  if (!enabled) return [];
  const leader = Math.max(state.scores.A, state.scores.B);
  return atScores.filter((n) => n > 0 && leader >= n && !state.waterBreaksTaken.includes(n));
}

export function canUndo(state: GameState, team: TeamId): { ok: boolean; reason?: string } {
  // Deliberately does not reuse canScore: a goal leaves the game in 'awaitingPull'
  // until the next pull is thrown, in 'halftime' if it reached the half score, in
  // 'waterBreak' if it reached a hydration-break score, or in 'finished' if it
  // reached the game's end — every one of those shouldn't block
  // undoing the goal that just put it there (each is only ever entered straight out
  // of a goal, so it's always that same goal). Every other non-live status still
  // blocks undo.
  if (state.phase !== 'game' || state.status === 'notStarted' || state.status === 'awaitingStart')
    return { ok: false, reason: 'gameNotStarted' };
  if (state.status === 'paused') return { ok: false, reason: 'gamePaused' };
  if (state.status === 'timeout') return { ok: false, reason: 'timeoutActive' };
  if (state.scores[team] <= 0) return { ok: false, reason: 'minScoreZero' }; // never below 0
  if (state.history.length === 0) return { ok: false, reason: 'nothingToUndo' };
  const last = state.history[state.history.length - 1];
  // Only the goal most recently scored can be undone; it must belong to `team`.
  if (state.scores[team] === last.scores[team]) return { ok: false, reason: 'notLastScorer' };
  return { ok: true };
}

/**
 * Physical field orientation — which team is currently on the LEFT endzone.
 *
 * The ends swap after every point, so the left-endzone team flips each point.
 * At half-time the whole field configuration mirrors the opening (WFDF: teams
 * swap ends and the opening receiver now pulls), so the second half starts from
 * the opposite of the opening left team and flips from there.
 *
 * This is the PHYSICAL field, not the scoreboard: the scoreboard keeps each team
 * on a fixed side for the whole game (see GameScreen), while this value tracks the
 * real ends the players are switching between.
 */
export function leftEndzoneTeam(state: GameState): TeamId {
  const opening = state.config.startingSide; // left-field team at the opening pull
  const base = state.half === 1 ? opening : other(opening);
  const pointsThisHalf = state.points.filter((p) => p.half === state.half).length;
  return pointsThisHalf % 2 === 0 ? base : other(base);
}

/** Which physical end the current/next puller pulls from. */
export function pullFromSide(state: GameState): 'left' | 'right' {
  return state.pullingTeam === leftEndzoneTeam(state) ? 'left' : 'right';
}

/**
 * The team that pulls to open the second half — the team that received the very
 * first pull of the game (WFDF: the opening receiver pulls at half). Fixed by
 * config alone, so it's the same fact whether asked the instant half-time starts,
 * mid-break, or right as HALFTIME_END applies it.
 */
export function secondHalfPuller(state: GameState): TeamId {
  return state.config.startingOffense;
}

/**
 * Whether the teams must physically swap ends to reach the mandated second-half
 * arrangement (see leftEndzoneTeam), from wherever they are now. Ends flip after
 * every point, so an odd number of first-half points already leaves them mirrored
 * from the opening — only an even count needs an actual swap. The score is fixed
 * for the whole break (half-time never starts mid-point), so this holds steady
 * from the moment reachHalf fires in GOAL through to HALFTIME_END.
 */
export function secondHalfSwapNeeded(state: GameState): boolean {
  return (state.scores.A + state.scores.B) % 2 === 0;
}

/** Which physical end the second-half puller throws from, for display during the break. */
export function secondHalfPullSide(state: GameState): 'left' | 'right' {
  const currentLeft = leftEndzoneTeam(state);
  const half2Left = secondHalfSwapNeeded(state) ? other(currentLeft) : currentLeft;
  return secondHalfPuller(state) === half2Left ? 'left' : 'right';
}

/** Whether the configured budget allows any timeouts at all. Both budgets null is the same as 0. */
export function timeoutsConfigured(timeouts: TimeoutConfig): boolean {
  if (!timeouts.enabled) return false;
  const budget = timeouts.perHalf !== null ? timeouts.perHalf : (timeouts.perGame ?? 0);
  return budget > 0;
}

export function timeoutAvailability(
  state: GameState,
  team: TeamId,
): { ok: boolean; reason?: string } {
  const { timeouts } = state.config;
  if (!timeoutsConfigured(timeouts)) return { ok: false, reason: 'timeoutNoneLeft' };
  if (state.status !== 'live' && state.status !== 'awaitingPull')
    return { ok: false, reason: 'timeoutNotNow' };
  if (state.pendingCall !== null) return { ok: false, reason: 'callPending' };
  // A stoppage has priority over everything else in play (see canStoppage), and a
  // timeout started under one would immediately be frozen by it anyway.
  if (state.pendingStoppage !== null) return { ok: false, reason: 'stoppageInProgress' };
  if (
    timeouts.disallowLastFiveMinutes &&
    winConditionsApply(state.config) &&
    state.config.timeLimitMinutes * 60 - state.gameSeconds <= 5 * 60
  )
    return { ok: false, reason: 'timeoutLastFive' };
  const used = state.timeoutsUsed[team];
  if (timeouts.perHalf !== null) {
    const usedThisHalf = state.half === 1 ? used.half1 : used.half2;
    if (usedThisHalf >= timeouts.perHalf) return { ok: false, reason: 'timeoutNoneLeft' };
  } else {
    const perGame = timeouts.perGame ?? 0;
    if (used.half1 + used.half2 >= perGame) return { ok: false, reason: 'timeoutNoneLeft' };
  }
  return { ok: true };
}

/** Order-preserving de-dupe, so a line is never able to count the same player twice. */
function dedupeIds(ids: string[]): string[] {
  return [...new Set(ids)];
}

function snapshot(state: GameState): GoalSnapshot {
  return {
    scores: { ...state.scores },
    ratio: state.ratio,
    nextRatio: state.nextRatio,
    pullingTeam: state.pullingTeam,
    offenseTeam: state.offenseTeam,
    possessionTeam: state.possessionTeam,
    pointTurnovers: state.pointTurnovers,
    passRuns: state.passRuns.map((r) => ({ ...r })),
    possessionSeconds: { ...state.possessionSeconds },
    aliveSeconds: state.aliveSeconds,
    status: state.status,
    half: state.half,
    pointStartSeconds: state.pointStartSeconds,
    cappedTarget: state.cappedTarget,
    halfCappedTarget: state.halfCappedTarget,
    halftimePlayed: state.halftimePlayed,
    waterBreaksTaken: [...state.waterBreaksTaken],
    halfAnnounced: state.halfAnnounced,
    gameAnnounced: state.gameAnnounced,
    line: [...state.line],
    pointLine: state.pointLine.map((p) => ({ ...p })),
    nextLine: state.nextLine
      ? { ...state.nextLine, playerIds: [...state.nextLine.playerIds] }
      : null,
    lineName: state.lineName,
  };
}

/**
 * Whether this game is decided by a score and a clock at all. Off (training, a pickup
 * game played until someone calls it) means no target, no time cap, no universe point
 * and no "last five minutes" for the timeouts — the game is ended from the menu. It is
 * the one gate: `effectiveTarget` reads it, so everything asking for the target (GOAL,
 * the call-outs, the cap chip) is retired with it.
 */
export function winConditionsApply(config: GameConfig): boolean {
  return config.winConditionsEnabled;
}

/**
 * Whether the game has reached its end, as the report and match history tell it: the
 * scoreline finished it, or — without win conditions, where nothing else can — the
 * volunteer ended it from the menu. Such a game is still resumable like any other left
 * game; it just isn't called unfinished, since that tap is the only end it has.
 */
export function gameHasEnded(state: GameState): boolean {
  if (state.status === 'finished') return true;
  return !winConditionsApply(state.config) && state.phase === 'report';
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

/**
 * The score that wins the game: the configured one, or what a time cap moved it to.
 * Infinite without win conditions, so no score ever reaches it, is ever one short of
 * it, or ties one below it — never stored, so it never has to survive JSON.
 */
export function effectiveTarget(state: GameState): number {
  if (!winConditionsApply(state.config)) return Infinity;
  return state.cappedTarget ?? state.config.targetScore;
}
/**
 * Whether this game still has a half-time to come: the game is on, it is configured
 * to have one at all, and it has not been played yet. With `halfTimeEnabled` off it
 * is false from the first point, which is the one switch that retires the half target,
 * the half cap, its call-outs and the break alike.
 */
export function halfTimeAhead(state: GameState): boolean {
  return (
    state.phase === 'game' &&
    state.config.halfTimeEnabled &&
    !state.halftimePlayed &&
    state.half === 1
  );
}

export function effectiveHalfTarget(state: GameState): number {
  return state.halfCappedTarget ?? state.config.halfScore;
}

/**
 * Whether the half target is still a score worth naming — i.e. half-time is ahead
 * and will actually be decided by reaching that score.
 *
 * Three ways it stops being true even though half has not been played:
 *   - the game ends first. A goal is checked against the game target BEFORE the
 *     half target (see GOAL), so a half at or above the game target never fires.
 *   - an Option A time cap has been reached, which ends the game on the next goal.
 *   - the half time limit passed with no half cap, which sends the game to half on
 *     the next goal whatever the score — the threshold no longer governs anything.
 */
export function halfTargetApplies(state: GameState): boolean {
  if (!halfTimeAhead(state)) return false;
  if (state.timeCapReached && state.config.endCap.kind === 'none') return false;
  if (state.halfTimeCapReached && state.config.halfCap.kind === 'none') return false;
  return effectiveHalfTarget(state) < effectiveTarget(state);
}

/**
 * The targets the volunteer may still put the game — or the half — on, which is what
 * the cap chip offers when it is tapped. Empty means there is nothing to choose and
 * the chip stays a plain label.
 *
 * The horn is a clock event, but which point it landed in is a human observation, and
 * the app only knows what has been tapped in. A goal scored a breath before the horn
 * and entered a breath after it (or the reverse) moves the target by exactly one, and
 * no guard can catch that — the reducer's view of the timing is the volunteer's typing
 * speed. So while a capped target is in force it stays editable, over the values it
 * could legitimately have taken:
 *   - still unresolved: the point in progress either leaves the leading score where it
 *     is or lifts it by one, so the target is `leader + plus` or one more. The lower
 *     one also covers the goal just tapped having come after the horn. The chip names
 *     only what the point in progress can resolve to (pendingCapOutcomes): from a tie
 *     that is the higher number alone, since whoever scores lifts the leading score.
 *   - resolved: the same one-goal uncertainty, now sitting around the number on screen.
 *
 * Bounded below by `leader + 1` — a target at or under the current score is not a
 * target — and above by the configured score, since a cap only ever shortens a game.
 * The half is held one further below the game target, because a half at or past it
 * never arrives (see halfTargetApplies). When those bounds leave a single value the
 * number was never in doubt, and the caller renders it as the plain chip it always was.
 *
 * Option A (`none`) has no number to offer at all. Option C is offered only once it has
 * resolved to one: before that its two outcomes are "game to N" and "the game is
 * already over", and a picker of targets cannot say the second.
 */
/**
 * Whether the cap chip has anything to put on screen: an announced target, or a
 * choice still open to resolve. Shared by the chip itself and by the call site
 * that hides the half chip once the game chip is already showing — a game cap in
 * force is the number that decides the game, and a half target next to it just
 * argues with it (see GameScreen).
 */
export function capChipVisible(state: GameState, which: 'game' | 'half'): boolean {
  const half = which === 'half';
  const options = capTargetOptions(state, which);
  const announced = half ? state.halfAnnounced : state.gameAnnounced;
  return options.length > 0 || (announced && (!half || halfTargetApplies(state)));
}

export function capTargetOptions(state: GameState, which: 'game' | 'half'): number[] {
  if (state.phase !== 'game' || state.status === 'finished') return [];
  const half = which === 'half';
  if (half) {
    if (!halfTimeAhead(state)) return [];
    // Option A ends the game on the point in progress, so no half is coming. The rest
    // of halfTargetApplies is deliberately not consulted: while a half cap is pending
    // it reads the configured half score, which is precisely the number about to be
    // lowered, so it can retire the half one goal before the cap resolves it into
    // reach. The ceiling below is the same test, applied to the numbers on offer.
    if (state.timeCapReached && state.config.endCap.kind === 'none') return [];
  }
  if (!(half ? state.halfTimeCapReached : state.timeCapReached)) return [];
  const rule = half ? state.config.halfCap : state.config.endCap;
  if (rule.kind === 'none') return [];
  const current = half ? state.halfCappedTarget : state.cappedTarget;
  if (rule.kind === 'conditional' && current === null) return [];
  const leader = Math.max(state.scores.A, state.scores.B);
  const ceiling = half
    ? Math.min(state.config.halfScore, effectiveTarget(state) - 1)
    : state.config.targetScore;
  const candidates =
    current === null
      ? [leader + rule.plus, leader + rule.plus + 1]
      : [current - 1, current, current + 1];
  return [...new Set(candidates)].filter((n) => n > leader && n <= ceiling).sort((a, b) => a - b);
}

/**
 * The capped target GOAL writes when a pending cap resolves: the leading score once
 * the point in progress has finished, plus the cap, never beyond the configured score.
 * Shared by GOAL and pendingCapOutcomes, so the chip names exactly what will happen.
 */
function resolvedCapTarget(
  scores: Record<TeamId, number>,
  config: GameConfig,
  which: 'game' | 'half',
): number {
  const rule = which === 'half' ? config.halfCap : config.endCap;
  const plus = rule.kind === 'none' ? 0 : rule.plus;
  const leader = Math.max(scores.A, scores.B);
  return Math.min(leader + plus, which === 'half' ? config.halfScore : config.targetScore);
}

/**
 * What the chip names while a cap is still pending: the targets the point in progress
 * can actually resolve to, one per team that might score it. Narrower than
 * capTargetOptions, which also allows for the horn having landed in a different point
 * than the one tapped in. From a tie there is only one: whoever scores leads by one,
 * so 3-3 puts the half at 5 either way — never 4, even though 4 stays pickable (the
 * goal that made it 3-3 may have come after the horn). Empty once resolved, or when
 * there is nothing to choose.
 */
export function pendingCapOutcomes(state: GameState, which: 'game' | 'half'): number[] {
  const options = capTargetOptions(state, which);
  const current = which === 'half' ? state.halfCappedTarget : state.cappedTarget;
  if (current !== null || options.length < 2) return [];
  const { A, B } = state.scores;
  const outcomes = [
    resolvedCapTarget({ A: A + 1, B }, state.config, which),
    resolvedCapTarget({ A, B: B + 1 }, state.config, which),
  ].filter((n) => options.includes(n));
  return [...new Set(outcomes)].sort((a, b) => a - b);
}

/**
 * Universe point: both teams tied one goal below the target (plain target, or
 * whatever a time cap has adjusted it to — effectiveTarget covers both), so the
 * next goal, by either team, ends the game.
 */
export function isUniversePoint(state: GameState): boolean {
  if (state.phase !== 'game') return false;
  return state.scores.A === state.scores.B && state.scores.A === effectiveTarget(state) - 1;
}

/** Apply the configured end-game cap when the time limit is hit. */
function applyEndCap(state: GameState): GameState {
  const rule = state.config.endCap;
  const s = log({ ...state, timeCapReached: true }, 'timeCap', undefined, `rule:${rule.kind}`);
  if (rule.kind === 'none') return { ...s, assist: 'capNoneFinishPoint' };
  // Both capped rules depend on the score once the point in progress has finished, so
  // neither target can be computed here — see GOAL. Naming a number now would name one
  // that the point still being played is about to invalidate.
  return { ...s, assist: 'capPending' };
}

function applyHalfCap(state: GameState): GameState {
  const rule = state.config.halfCap;
  const s = log(
    { ...state, halfTimeCapReached: true },
    'halfTimeCap',
    undefined,
    `rule:${rule.kind}`,
  );
  if (rule.kind === 'none') return { ...s, assist: 'halfCapNone' };
  // The capped half target is deliberately NOT computed here: it is the leading score
  // once the point in progress has finished, plus the cap, so only GOAL can resolve it
  // (the same shape as the conditional end cap). Naming a number now would name one the
  // point still being played is about to invalidate.
  return { ...s, assist: 'halfCapPending' };
}

/**
 * Stays in phase 'game', status 'finished': the score panels, record event, timeouts
 * and pause are all blocked from here (see the various can* guards), but the game
 * screen stays mounted with everything blocked so the goal that finished it can still
 * be undone (see canUndo) before the volunteer taps "Open report" (OPEN_REPORT), the
 * only way from here into phase 'report' — a door the report can now come back
 * through (BACK_TO_GAME), which lands right here again. END_GAME does not call
 * this at all any more: leaving a game in progress stops the clock rather than
 * finishing the game — see its case below.
 */
function finishGame(state: GameState): GameState {
  const s = log(state, 'gameEnd');
  return { ...s, status: 'finished', secondary: null, assist: 'gameOver' };
}

/** Epoch ms for a configured kickoff time (today, local), or null if none is set. */
function startingTimeMs(config: GameConfig): number | null {
  if (!config.startingTime.enabled) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(config.startingTime.time);
  if (!match) return null;
  const d = new Date();
  d.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return d.getTime();
}

/**
 * Stops the clock, the one thing every pause has in common: an SOTG stoppage, the
 * manual pause button, or leaving the game for the report (END_GAME). The caller
 * owns the guard — `canStoppage` for the two that a volunteer taps directly.
 */
function pauseGame(state: GameState, opts: { silent?: boolean; team?: TeamId } = {}): GameState {
  const s = log(state, opts.silent ? 'pauseStart' : 'sotgStart', opts.team);
  return {
    ...s,
    status: 'paused',
    statusBeforePause: state.status,
    pauseSilent: !!opts.silent,
    pauseTeam: opts.team ?? null,
    pauseElapsedSeconds: 0,
    assist: opts.silent ? 'pauseStart' : 'sotg',
  };
}

/**
 * Leaving the game for the report writes a 'gameEnd' (see END_GAME), which is what
 * gives the report its finish time and its duration. Coming back and resuming says
 * the game did not end there, so the entry goes with the pause it belonged to —
 * provided it is still the last thing logged, exactly the clean-removal rule
 * UNDO_GOAL follows. Once something else has been recorded since (a note taken back
 * on the dashboard, which a pause does not block), it stays: the log then reads as
 * what actually happened rather than being rewritten underneath the entry after it.
 */
function dropLeaveEntry(state: GameState): GameState {
  return state.log[state.log.length - 1]?.type === 'gameEnd'
    ? { ...state, log: state.log.slice(0, -1) }
    : state;
}

/**
 * Opens the pull: whether that happens via a manual "Start game" tap (BEGIN_PLAY,
 * from 'notStarted' or early from 'awaitingStart'), or automatically once a
 * scheduled kickoff arrives (TICK).
 */
function beginPlay(state: GameState): GameState {
  const s = log({ ...state, startingAtMs: null }, 'gameStart');
  return {
    ...s,
    status: 'awaitingPull',
    secondary: { kind: 'pull', seconds: 0, total: 75 },
    assist: 'firstPull',
  };
}

/**
 * One second of game logic — every per-second counter, and everything that fires
 * when one of them crosses a threshold. TICK decides how many of these to run.
 */
function tickOnce(state: GameState): GameState {
  let s = state;
  // One-minute-to-start whistle for a scheduled kickoff (scenario 1a). Skipped
  // when the kickoff was already under a minute away at START_GAME (startWarned
  // seeded true there), so a near-immediate start never warns.
  if (
    s.status === 'awaitingStart' &&
    s.startingAtMs !== null &&
    !s.startWarned &&
    nowMs() >= s.startingAtMs - 60_000 &&
    nowMs() < s.startingAtMs
  ) {
    s = { ...s, startWarned: true, assist: 'startWarning' };
  }
  // Scheduled kickoff reached: open the pull exactly as START_GAME would have
  // if no starting time had been configured.
  if (s.status === 'awaitingStart' && s.startingAtMs !== null && nowMs() >= s.startingAtMs) {
    s = beginPlay(s);
  }
  // Game clock only stops for a pause (status 'paused') — manual, SOTG, or
  // auto-triggered by a prolonged stoppage below; halftime, timeouts and water
  // breaks don't stop it. 'finished' doesn't stop it either: the screen shows it
  // frozen (see
  // GameScreen) but it keeps advancing underneath so that undoing the goal that
  // finished the game (see canUndo) resumes from the time that would have
  // elapsed, not from a clock that lost however long the review took.
  const clockRuns =
    s.status === 'live' ||
    s.status === 'awaitingPull' ||
    s.status === 'timeout' ||
    s.status === 'halftime' ||
    s.status === 'waterBreak' ||
    s.status === 'finished';
  if (clockRuns) {
    s = { ...s, gameSeconds: s.gameSeconds + 1 };
    // Caps only ever matter to a game still being decided — once finished, the
    // time limit has nothing left to cap.
    if (s.status !== 'finished') {
      // Half-time cap
      if (
        !s.halfTimeCapReached &&
        halfTimeAhead(s) &&
        s.gameSeconds >= s.config.halfTimeLimitMinutes * 60
      ) {
        s = applyHalfCap(s);
      }
      // End-game time cap
      if (
        !s.timeCapReached &&
        winConditionsApply(s.config) &&
        s.gameSeconds >= s.config.timeLimitMinutes * 60
      ) {
        s = applyEndCap(s);
      }
    }
  }
  // How long the clock has been stopped, logged by sotgEnd/pauseEnd when play
  // resumes. Read off the status this tick started with, so the pause that the
  // prolonged-stoppage rule below opens starts counting from its own 0.
  if (s.status === 'paused') {
    s = { ...s, pauseElapsedSeconds: s.pauseElapsedSeconds + 1 };
  }
  // Pending stoppage bookkeeping: elapsedSeconds keeps counting every tick for
  // recording purposes even once the clock below has stopped. Left unresolved
  // for PROLONGED_STOPPAGE_SECONDS, the game clock auto-stops exactly like an
  // SOTG pause, so a lingering injury/technical stoppage doesn't quietly eat
  // into game time — "Resume game" then also resolves the stoppage (see
  // STOPPAGE_RESOLVED). Gated on `clockRuns` (the status the clock actually had
  // this tick, before any of the above touches it) so this never fires twice —
  // once already paused (manually, or by this same rule), there's nothing left
  // to stop.
  if (s.pendingStoppage !== null) {
    const pending = {
      ...s.pendingStoppage,
      elapsedSeconds: s.pendingStoppage.elapsedSeconds + 1,
    };
    s = { ...s, pendingStoppage: pending };
    if (
      !pending.clockStopped &&
      clockRuns &&
      pending.elapsedSeconds >= PROLONGED_STOPPAGE_SECONDS
    ) {
      s = log(s, 'stoppageClockStopped', pending.team, undefined, {
        stoppageKind: pending.kind,
      });
      s = {
        ...s,
        status: 'paused',
        statusBeforePause: s.status,
        pauseElapsedSeconds: 0,
        pendingStoppage: { ...pending, clockStopped: true },
        assist: 'stoppageClockStopped',
      };
    }
  }
  // Everything below measures a stretch of play, so all of it waits while play is
  // halted — an open stoppage, or a stopped clock. A pause would freeze the
  // secondary timer for free (it leaves the status each one ticks under), but a
  // stoppage leaves the status alone, so both go through the one check and both
  // pick up from exactly where they were.
  const halted = playHalted(s);
  // How long the disc has been live in the point in progress: the same stretch
  // durationSeconds measures, less every stretch in which play was stopped — a
  // timeout or half-time (neither is `live`), a stoppage or a pause (`halted`),
  // an open call. It is what the report averages hold and break times over, so
  // those describe playing time rather than elapsed time.
  //
  // Deliberately not gated on turnoversTracked the way the per-team split below
  // is: this attributes to nobody, so it needs no possessionTeam, and the
  // averages it feeds are shown whatever the game tracks. Where both are
  // recorded they agree by construction — possessionTeam is never null while
  // the status is 'live' — which is what keeps the ledger and the averages from
  // disagreeing about the same point.
  if (s.status === 'live' && !halted && s.pendingCall === null) {
    s = { ...s, aliveSeconds: s.aliveSeconds + 1 };
  }
  // Per-team possession time for the point in progress. Credited only while
  // the disc is genuinely live: same `halted` freeze as every other stretch
  // of play, plus an open call — the disc is dead mid-dispute, so those
  // seconds belong to neither team (which is what keeps the pair summing to
  // at most the point's duration). Skipped entirely where turnovers are not
  // recorded, since possession never changes hands there and the whole point
  // would be credited to the receiving team.
  if (
    s.status === 'live' &&
    !halted &&
    s.pendingCall === null &&
    s.possessionTeam !== null &&
    turnoversTracked(s.config)
  ) {
    const holder = s.possessionTeam;
    s = {
      ...s,
      possessionSeconds: {
        ...s.possessionSeconds,
        [holder]: s.possessionSeconds[holder] + 1,
      },
    };
  }
  // Pending call bookkeeping: elapsedSeconds is how long the discussion has run,
  // driving both the 45/60 s "still unresolved" whistle and the duration logged
  // by CALL_RESOLVED. Independent of the game clock — a timeout doesn't stall a
  // dispute — but not of a stoppage, which interrupts the discussion itself.
  if (s.pendingCall !== null && !halted) {
    s = {
      ...s,
      pendingCall: { ...s.pendingCall, elapsedSeconds: s.pendingCall.elapsedSeconds + 1 },
    };
  }
  // Secondary timer — the pull countdown, a timeout, the half-time break, a
  // water break.
  if (s.secondary && !halted) {
    const sec = s.secondary;
    if (sec.kind === 'pull' && s.status === 'awaitingPull') {
      s = { ...s, secondary: { ...sec, seconds: sec.seconds + 1 } };
    } else if (sec.kind === 'waterBreak' && s.status === 'waterBreak') {
      // Counts up and keeps going past the configured duration: the break ends
      // when the volunteer says it does, not when the clock says so. Crossing
      // the duration is announced once — that is the whole event, and the
      // display turns amber off the same comparison.
      const next = sec.seconds + 1;
      s = { ...s, secondary: { ...sec, seconds: next } };
      if (sec.total !== null && sec.seconds < sec.total && next >= sec.total) {
        s = { ...s, assist: 'waterBreakDue' };
      }
    } else if (
      (sec.kind === 'timeout' && s.status === 'timeout') ||
      (sec.kind === 'halftime' && s.status === 'halftime')
    ) {
      const next = Math.max(0, sec.seconds - 1);
      s = { ...s, secondary: { ...sec, seconds: next } };
    }
  }
  return endExpiredBreak(s);
}

/**
 * A timeout or half-time whose countdown has run out ends itself, through the same
 * action the volunteer's button dispatches — so the guards come with it: a stoppage
 * still has to be answered first, and a pause leaves the status the check reads, so
 * the break ends on the first second after play resumes.
 *
 * This lives in the tick rather than in an effect that watches for 0, because a
 * catch-up runs many seconds in one update: an effect would only see the end of it,
 * leaving the countdown sitting at 0 for the rest of the gap while the pull clock
 * that should have followed it never started.
 */
function endExpiredBreak(s: GameState): GameState {
  const sec = s.secondary;
  if (sec?.seconds !== 0) return s;
  if (sec.kind === 'timeout' && s.status === 'timeout') {
    return gameReducer(s, { type: 'TIMEOUT_END' });
  }
  if (sec.kind === 'halftime' && s.status === 'halftime') {
    return gameReducer(s, { type: 'HALFTIME_END' });
  }
  return s;
}

export function gameReducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'START_GAME': {
      const init: GameState = { ...createInitialState(action.config), phase: 'game' };
      const startingAtMs = startingTimeMs(action.config);
      // A kickoff time set for the future holds the game at 'awaitingStart' rather
      // than opening the pull right away; TICK below promotes it once the wall
      // clock actually reaches it (or BEGIN_PLAY promotes it early, on a manual tap).
      if (startingAtMs !== null && startingAtMs > Date.now()) {
        // A kickoff already under a minute away is too soon for the one-minute-to-start
        // whistle (scenario 1a) to be meaningful — seed startWarned so it never fires.
        const startWarned = startingAtMs - Date.now() <= 60_000;
        return {
          ...init,
          status: 'awaitingStart',
          startingAtMs,
          startWarned,
          assist: 'awaitingGameStart',
        };
      }
      // No scheduled kickoff, or one already in the past (the config screen should
      // prevent this, but the wall clock keeps moving while it's open): the game
      // never opens the pull on its own — it waits for the volunteer to tap
      // "Start game" (BEGIN_PLAY below).
      return { ...init, status: 'notStarted', assist: 'awaitingGameStart' };
    }

    case 'BEGIN_PLAY': {
      if (state.status !== 'notStarted' && state.status !== 'awaitingStart') return state;
      return beginPlay(state);
    }

    case 'PULL_THROWN': {
      if (state.status !== 'awaitingPull') return state;
      // The pull clock is frozen while a stoppage is open (see playHalted), and the
      // disc can't be pulled into an injury either — resolve it, then pull.
      if (state.pendingStoppage !== null) return state;
      let s = state;
      // The pull clock counts up past its 75s total rather than stopping there (see
      // TICK), so a late pull is simply seconds > total at the moment it's thrown.
      // Logged only over the limit — a pull inside 75s is unremarkable and stays
      // silent, exactly as it does today.
      if (
        s.secondary?.kind === 'pull' &&
        s.secondary.total !== null &&
        s.secondary.seconds > s.secondary.total
      ) {
        s = log(s, 'latePull', s.pullingTeam, undefined, {
          resolutionSeconds: s.secondary.seconds,
        });
      }
      return {
        ...s,
        status: 'live',
        pointStartSeconds: s.gameSeconds,
        // The receiving team catches the pull, so the point opens with them on offense.
        possessionTeam: s.offenseTeam,
        pointTurnovers: 0,
        // The point opens on the receiving team holding it: one possession, which a
        // point nobody turns over never leaves (see PassRun).
        passRuns: passesTracked(s.config) ? [{ team: s.offenseTeam, passes: 0 }] : [],
        possessionSeconds: { A: 0, B: 0 },
        aliveSeconds: 0,
        secondary: null,
        ratio: s.nextRatio ?? s.ratio,
        nextRatio: null,
        assist: 'discInPlay',
      };
    }

    case 'GOAL': {
      if (!canScore(state).ok) return state;
      const team = action.team;
      let s: GameState = { ...state, history: [...state.history, snapshot(state)] };
      const newScore = s.scores[team] + 1;
      s = { ...s, scores: { ...s.scores, [team]: newScore } };

      // Undefined rather than 0 when the point has no recorded start: the log
      // prints nothing for it, instead of claiming the point lasted no time.
      const pointSeconds =
        s.pointStartSeconds !== null ? s.gameSeconds - s.pointStartSeconds : undefined;
      const duration = pointSeconds ?? 0;
      const isBreak = team !== s.offenseTeam;
      s = {
        ...s,
        points: [
          ...s.points,
          {
            scoredBy: team,
            offense: s.offenseTeam,
            isBreak,
            durationSeconds: duration,
            // The same stretch measured with the stopped play taken out — see
            // PointRecord.aliveSeconds. Recorded in every game, unlike the two
            // fields below, because the averages it feeds are shown in every game.
            aliveSeconds: s.aliveSeconds,
            half: s.half,
            turnovers: s.pointTurnovers,
            // Absent unless this game counts passes, for the same reason
            // possessionSeconds below is: an empty list on a point that never
            // counted them reads as a point in which nobody held the disc.
            ...(passesTracked(s.config) ? { passRuns: s.passRuns.map((r) => ({ ...r })) } : {}),
            // The same gate TICK credits these seconds under: without turnovers the
            // disc never changes hands, so the pair is left absent rather than
            // recorded as a zeroed pair that the report would have to second-guess.
            ...(turnoversTracked(s.config)
              ? { possessionSeconds: { ...s.possessionSeconds } }
              : {}),
            // Absent rather than empty when nothing was registered, exactly like
            // possessionSeconds above and for the same reason: the report has to be
            // able to say how many points went unrecorded, which an empty list
            // cannot be told apart from a point nobody played. This sits before
            // every finishGame() return below, so a game-winning point keeps its
            // line too.
            ...(lineTrackingEnabled(s.config) && s.pointLine.length > 0
              ? {
                  line: s.pointLine.map((p) => ({ ...p })),
                  ...(s.lineName ? { lineName: s.lineName } : {}),
                }
              : {}),
          },
        ],
        // Consumed here, where it is written, rather than in the "set up the next
        // point" block far below: that block sits after every finishGame() return,
        // so a game-winning goal would leave the finished point's runs standing in
        // state as well as on the point, and passAverageFor — which reads both —
        // would count that last possession twice. It is the same trap
        // pointTurnovers falls into, which is why breakChances has to check for
        // 'finished' by hand; this sidesteps it rather than guarding against it.
        passRuns: [],
      };
      s = log(s, 'goal', team, undefined, {
        pointSeconds,
        score: { ...s.scores },
        isBreak,
      });

      // End cap by time (Options B and C): the target is the leading score now that the
      // point in progress has finished, plus the cap, never beyond the configured target.
      // Resolved here rather than when the horn sounded so that point counts — 9-9 at the
      // horn finishing 9-10 puts the game at 11, not 10. Option C differs only in getting
      // a chance to end the game outright first, when the margin already settles it.
      const cap = s.config.endCap;
      let capResolved = false;
      if (s.timeCapReached && cap.kind !== 'none' && s.cappedTarget === null) {
        if (cap.kind === 'conditional' && Math.abs(s.scores.A - s.scores.B) > cap.minDiff) {
          return finishGame(s);
        }
        s = { ...s, cappedTarget: resolvedCapTarget(s.scores, s.config, 'game') };
        capResolved = true;
      }
      // End-cap Option A: time reached, finish this point, game over.
      if (s.timeCapReached && cap.kind === 'none') return finishGame(s);

      // Win by target (possibly capped)
      if (newScore >= effectiveTarget(s)) return finishGame(s);

      // Half cap (by time): the capped half target is the leading score now that the
      // point in progress has finished, plus the cap, never beyond the configured half
      // score. Resolved here rather than when the horn sounded so that point counts —
      // 4-5 at the horn finishing 4-6 puts the half at 7, not 6.
      const halfCapRule = s.config.halfCap;
      let halfCapResolved = false;
      if (
        s.halfTimeCapReached &&
        halfCapRule.kind === 'cap' &&
        s.halfCappedTarget === null &&
        halfTimeAhead(s)
      ) {
        s = { ...s, halfCappedTarget: resolvedCapTarget(s.scores, s.config, 'half') };
        halfCapResolved = true;
      }

      // Half-time never fires mid-point: it can only ever be reached here, when a
      // point finishes (a goal is scored). A point runs from one goal to the next, so
      // whether the half was "called" mid-point or in the gap right after a goal, the
      // point in progress is always played out before half applies. Then:
      //   - no half cap: the half applies as soon as this point is done, OR
      //   - half cap: play continues until the capped half target is reached.
      // Reaching the half by score (no time cap) is the same path with cap unset.
      const reachHalf =
        halfTimeAhead(s) &&
        (newScore >= effectiveHalfTarget(s) ||
          (s.halfTimeCapReached && s.config.halfCap.kind === 'none'));

      // First time a team is one goal short of half, name where the half actually is
      // rather than how far away it is. "One point from half" was misleading: at 7-0
      // with half at 8, the next point is just as likely to be 7-1. The target is a
      // fact whoever scores next, and it reads the same whether it came from the plain
      // halfScore or from a cap (effectiveHalfTarget covers both).
      //
      // Said once per game: both teams can reach one short of the target, and a cap
      // resolving already announced the number itself.
      const announceHalf =
        !reachHalf &&
        halfTimeAhead(s) &&
        !s.halfAnnounced &&
        !halfCapResolved &&
        newScore === effectiveHalfTarget(s) - 1;

      // The same, one goal short of the game target. Deliberately NOT suppressed on a
      // universe point: that shout is the more urgent one and wins the bar below, but
      // the target has still become known, which is what puts the chip on screen.
      const announceGame = !s.gameAnnounced && !capResolved && newScore === effectiveTarget(s) - 1;

      // Hydration breaks (see dueWaterBreaks): resolved after the half, because
      // half-time is the longer break and the two must never run back to back — a
      // score that triggers both takes half-time and marks the water break as used
      // (the `dueScores` below are consumed either way).
      const dueScores = dueWaterBreaks(s);
      const waterBreakDue = !reachHalf && dueScores.length > 0;

      const universePoint = !reachHalf && !waterBreakDue && isUniversePoint(s);

      // Prepare next point: scorer pulls, other team receives.
      // Rule B is end-zone-decided, so there is nothing for the scorekeeper to compute.
      const nextRatio =
        s.config.division === 'mixed' && s.config.mixedRule === 'A'
          ? ruleARatio(s.config.startingRatio, s.points.length)
          : null;

      // A resolved half cap announces the new half target itself, so it stands in
      // for the one-time "half at N" call-out.
      const goalAssist = reachHalf
        ? 'goHalftime'
        : waterBreakDue
          ? 'goWaterBreak'
          : universePoint
            ? 'universePoint'
            : capResolved
              ? 'capReached'
              : halfCapResolved
                ? 'halfCapReached'
                : announceGame
                  ? 'gameAt'
                  : announceHalf
                    ? 'halfAt'
                    : 'goalScored';
      s = {
        ...s,
        status: reachHalf ? s.status : 'awaitingPull',
        pullingTeam: team,
        offenseTeam: other(team),
        possessionTeam: null, // disc is dead until the next pull is caught
        pointTurnovers: 0,
        possessionSeconds: { A: 0, B: 0 },
        aliveSeconds: 0,
        pointStartSeconds: null,
        nextRatio,
        // Nothing carries over. In Ultimate the line changes nearly every point, so
        // leaving the last one in force would silently credit the wrong seven; a line
        // registered ahead of time (SET_NEXT_LINE) is the only thing that survives a
        // goal, and it is consumed here.
        line: s.nextLine ? [...s.nextLine.playerIds] : [],
        pointLine: s.nextLine ? s.nextLine.playerIds.map((playerId) => ({ playerId })) : [],
        lineName: s.nextLine ? s.nextLine.name : null,
        nextLine: null,
        secondary: reachHalf ? null : { kind: 'pull', seconds: 0, total: 75 },
        assist: goalAssist,
        halfAnnounced: s.halfAnnounced || announceHalf || halfCapResolved,
        gameAnnounced: s.gameAnnounced || announceGame || capResolved,
        // Consumed whichever break actually happens: half-time swallows a water
        // break due on the same goal, and a score can only ever come due once.
        waterBreaksTaken: dueScores.length
          ? [...s.waterBreaksTaken, ...dueScores]
          : s.waterBreaksTaken,
      };
      if (waterBreakDue) {
        s = log(s, 'waterBreakStart');
        s = {
          ...s,
          status: 'waterBreak',
          // Counts UP and stops at nothing: reaching `total` only turns the clock
          // amber and hands the volunteer the words — the teams come back when they
          // come back, and WATER_BREAK_END is the only way out (see canWaterBreak).
          secondary: {
            kind: 'waterBreak',
            seconds: 0,
            total: s.config.waterBreaks.durationSeconds,
          },
        };
      }
      if (reachHalf) {
        s = log(s, 'halftimeStart');
        s = {
          ...s,
          status: 'halftime',
          halftimePlayed: true,
          secondary: {
            kind: 'halftime',
            seconds: s.config.halfTimeBreakSeconds,
            total: s.config.halfTimeBreakSeconds,
          },
        };
      }
      return s;
    }

    case 'UNDO_GOAL': {
      if (!canUndo(state, action.team).ok) return state;
      const prev = state.history[state.history.length - 1];
      // A goal that reaches the half appends a 'halftimeStart' entry, one that reaches
      // a hydration-break score appends a 'waterBreakStart', and one that finishes the
      // game appends a 'gameEnd' — all three are automatic side effects of the goal,
      // not something the scorekeeper separately recorded, so none of them counts as
      // "something logged in between" and each is dropped along with the goal. A goal
      // can trigger at most one of the three.
      const trailingAuto = state.log[state.log.length - 1]?.type;
      const trailingAutoEntry =
        trailingAuto === 'halftimeStart' ||
        trailingAuto === 'waterBreakStart' ||
        trailingAuto === 'gameEnd';
      const goalLogIdx = trailingAutoEntry ? state.log.length - 2 : state.log.length - 1;
      const goalLog = state.log[goalLogIdx];
      // If nothing else has been recorded since the goal itself, this undo is just the
      // scorekeeper correcting a mis-tap — drop the goal entry (and the halftimeStart
      // it triggered, if any) rather than leaving both and a correction note in the
      // log. Once something else has been logged in between, fall back to a visible
      // correction entry instead.
      const s =
        goalLog !== undefined && goalLog.type === 'goal' && goalLog.team === action.team
          ? { ...state, history: state.history.slice(0, -1), log: state.log.slice(0, goalLogIdx) }
          : log(
              { ...state, history: state.history.slice(0, -1) },
              'undo',
              action.team,
              `${prev.scores.A}-${prev.scores.B}`,
            );
      return {
        ...s,
        scores: { ...prev.scores },
        ratio: prev.ratio,
        nextRatio: prev.nextRatio,
        pullingTeam: prev.pullingTeam,
        offenseTeam: prev.offenseTeam,
        possessionTeam: prev.possessionTeam,
        pointTurnovers: prev.pointTurnovers,
        passRuns: prev.passRuns.map((r) => ({ ...r })),
        possessionSeconds: { ...prev.possessionSeconds },
        aliveSeconds: prev.aliveSeconds,
        half: prev.half,
        // A goal appends exactly one point, so dropping the last entry rewinds it.
        points: state.points.slice(0, -1),
        cappedTarget: prev.cappedTarget,
        halfCappedTarget: prev.halfCappedTarget,
        halftimePlayed: prev.halftimePlayed,
        waterBreaksTaken: prev.waterBreaksTaken,
        halfAnnounced: prev.halfAnnounced,
        gameAnnounced: prev.gameAnnounced,
        status: prev.status,
        pointStartSeconds: prev.pointStartSeconds,
        // The line comes back with the point it was played by. The sliced PointRecord
        // above took its own copy away, so there is nothing to reconcile.
        line: [...prev.line],
        pointLine: prev.pointLine.map((p) => ({ ...p })),
        nextLine: prev.nextLine
          ? { ...prev.nextLine, playerIds: [...prev.nextLine.playerIds] }
          : null,
        lineName: prev.lineName,
        secondary: null,
        assist: 'undoDone',
      };
    }

    case 'REVEAL_NEXT_RATIO':
      return state.nextRatio ? { ...state, assist: 'nextRatio' } : state;

    // Manual re-show of the gender signal, triggered by tapping the ratio chip.
    // Bumps ratioSignalId so the signal card re-keys and re-arms even when assist
    // is already 'nextRatio' (e.g. it already auto-showed and dismissed itself).
    case 'SHOW_RATIO_SIGNAL':
      if (!state.ratio && !state.nextRatio) return state;
      return { ...state, assist: 'nextRatio', ratioSignalId: state.ratioSignalId + 1 };

    case 'TIMEOUT_START': {
      if (!timeoutAvailability(state, action.team).ok) return state;
      const used = { ...state.timeoutsUsed };
      const u = { ...used[action.team] };
      if (state.half === 1) u.half1 += 1;
      else u.half2 += 1;
      used[action.team] = u;
      const s = log(state, 'timeout', action.team);
      // A timeout taken after the pull (disc live) follows the WFDF restart sequence:
      // it runs the configured duration PLUS 15 s, blowing the graduated warnings on
      // the way (see currentWhistle), before the disc goes live again. Taken before
      // the pull, it just runs the plain duration; the pull clock then restarts at 0.
      const afterPull = state.status === 'live';
      const duration = state.config.timeouts.durationSeconds;
      const total = afterPull ? duration + 15 : duration;
      return {
        ...s,
        status: 'timeout',
        statusBeforeTimeout: state.status,
        timeoutTeam: action.team,
        timeoutsUsed: used,
        secondary: { kind: 'timeout', seconds: total, total, afterPull },
        assist: 'timeoutRunning',
      };
    }

    case 'TIMEOUT_END': {
      if (state.status !== 'timeout') return state;
      // A stoppage freezes the timeout clock and has to be resolved first — see
      // playHalted; ending the timeout under one would skip past it.
      if (state.pendingStoppage !== null) return state;
      const s = log(state, 'timeoutEnd', state.timeoutTeam ?? undefined);
      // After-pull: the disc goes straight back into play (3-whistle restart).
      // Before-pull: back to awaiting the pull, and the pull clock RESTARTS at 0 so
      // the standard 45/60/75 pre-pull sequence runs fresh (1-whistle "time in").
      const beforePull = state.statusBeforeTimeout === 'awaitingPull';
      return {
        ...s,
        status: beforePull ? 'awaitingPull' : 'live',
        statusBeforeTimeout: null,
        timeoutTeam: null,
        secondary: beforePull ? { kind: 'pull', seconds: 0, total: 75 } : null,
        assist: beforePull ? 'timeoutOver' : 'timeoutRestart',
      };
    }

    case 'STOPPAGE': {
      // Available for the whole game, whatever else is running — see canStoppage,
      // which also enforces the one-open-stoppage-at-a-time rule. Logged without
      // touching the game clock at first (it only auto-stops if the stoppage runs
      // long, see TICK), but every other clock freezes from here (see playHalted).
      // An injury optionally records every player hurt, from either team; a
      // technical stoppage is never attributed to a player, only (optionally) a
      // single team.
      if (!canStoppage(state).ok) return state;
      // Team stats mode's hybrid injury step (and Game stats mode's team-only
      // step) can name a team with no specific player at all — injuryAttribution
      // folds that into the same team/label derivation as named players, rather
      // than a separate code path. A technical stoppage names a team and nothing
      // else: nobody caused it.
      const injured =
        action.kind === 'injury'
          ? injuryAttribution(state, action.team, action.players)
          : { team: action.team, label: undefined };
      const team = injured.team;
      const s = log(state, 'stoppage', team, injured.label, {
        stoppageKind: action.kind,
        stoppagePlayers: action.kind === 'injury' ? action.players : undefined,
      });
      return {
        ...s,
        pendingStoppage: {
          kind: action.kind,
          team,
          players: action.kind === 'injury' ? action.players : undefined,
          elapsedSeconds: 0,
          clockStopped: false,
        },
        assist: action.kind === 'injury' ? 'stoppageInjury' : 'stoppageTechnical',
      };
    }

    case 'STOPPAGE_RESOLVED': {
      const pending = state.pendingStoppage;
      if (pending === null) return state;
      // elapsedSeconds is ticked forward every TICK regardless of whether the game
      // clock itself is running (see TICK), so this is accurate whether or not the
      // stoppage ran long enough to auto-stop the clock below.
      // dropLeaveEntry for the same reason SOTG_TOGGLE has it: a game left for the
      // report while a stoppage had already stopped the clock is resumed from here.
      const back = dropLeaveEntry(state);
      // Only leaving the game pauses silently over an open stoppage (END_GAME), and
      // that pause wrote its own 'pauseStart', so it gets its 'pauseEnd' here.
      const resumed =
        pending.clockStopped && back.pauseSilent
          ? log(back, 'pauseEnd', undefined, undefined, {
              resolutionSeconds: back.pauseElapsedSeconds,
            })
          : back;
      const s = log(resumed, 'stoppageResolved', pending.team, undefined, {
        stoppageKind: pending.kind,
        resolutionSeconds: pending.elapsedSeconds,
      });
      // A stoppage left open long enough auto-stops the clock exactly like an SOTG
      // pause (see TICK) — resolving it is then also what un-pauses the game, since
      // the dedicated "Resume game" button replaces the small "Play can resume" one
      // in that state. A stoppage resolved before that point never touched status.
      if (pending.clockStopped) {
        return {
          ...s,
          pendingStoppage: null,
          status: s.statusBeforePause ?? 'live',
          statusBeforePause: null,
          pauseSilent: false,
          assist: 'resumed',
        };
      }
      // Same call-out as coming back from an SOTG pause: the marker signals and
      // play is live again.
      return { ...s, pendingStoppage: null, assist: 'resumed' };
    }

    case 'TURNOVER': {
      // Possession changes hands, but `offenseTeam` does NOT: it is fixed for the
      // whole point so that hold-vs-break stays correct however many turns happen.
      const attacking = state.possessionTeam;
      if (!canTurnover(state).ok || attacking === null) return state;
      const s = log(state, 'turnover', attacking, undefined, {
        turnoverId: action.turnoverId,
        defenseId: action.defenseId,
      });
      return {
        ...s,
        possessionTeam: other(attacking),
        pointTurnovers: s.pointTurnovers + 1,
        turnoversCommitted: {
          ...s.turnoversCommitted,
          [attacking]: s.turnoversCommitted[attacking] + 1,
        },
        // The disc changing hands opens a possession — which is what restarts the
        // Pass badge and gives the per-possession average its denominator.
        passRuns: passesTracked(s.config)
          ? [...s.passRuns, { team: other(attacking), passes: 0 }]
          : s.passRuns,
        assist: 'turnover',
      };
    }

    case 'UNDO_TURNOVER': {
      // Only ever the turnovers of the point being played (canUndoTurnover), so
      // giving the disc back is just flipping possession the other way: a point
      // starts with the receiving team and every turnover since has been undone in
      // reverse order to get here.
      if (!canUndoTurnover(state).ok || state.possessionTeam === null) return state;
      const back = other(state.possessionTeam);
      // Same split as UNDO_GOAL: if the turnover is still the last thing in the log,
      // this is the scorekeeper correcting a mis-tap, so the entry goes rather than
      // leaving both it and a correction behind. Once something else has been
      // recorded since — a call, a note — the turnover is part of the history that
      // followed it, and the correction is logged visibly instead.
      const last = state.log[state.log.length - 1];
      const s =
        last !== undefined && last.type === 'turnover'
          ? { ...state, log: state.log.slice(0, -1) }
          : log(state, 'undoTurnover', back);
      // The possession the turnover opened goes with it, and so does anything
      // recorded into it: those passes were credited to a team that, it turns out,
      // never had the disc. Almost always none — the undo is a mis-tap corrected on
      // the spot — but taking them off `passesCompleted` as well is what keeps the
      // lifetime total equal to the sum of the runs, which the average relies on.
      const dropped = s.passRuns.length > 1 ? s.passRuns[s.passRuns.length - 1] : null;
      return {
        ...s,
        possessionTeam: back,
        pointTurnovers: s.pointTurnovers - 1,
        turnoversCommitted: { ...s.turnoversCommitted, [back]: s.turnoversCommitted[back] - 1 },
        passRuns: dropped ? s.passRuns.slice(0, -1) : s.passRuns,
        passesCompleted:
          dropped && dropped.passes > 0
            ? {
                ...s.passesCompleted,
                [dropped.team]: s.passesCompleted[dropped.team] - dropped.passes,
              }
            : s.passesCompleted,
        assist: 'turnoverUndone',
      };
    }

    case 'PASS': {
      // The quietest action in the reducer: two counters and nothing else. No log
      // entry (passes arrive by the dozen and would bury the log), no call-out and
      // no signal — so `assist` is deliberately left alone rather than set to a
      // key absent from SAY the way 'turnover' is. Possession does not move: the
      // pass completed, which is precisely why it is not a turnover.
      const team = passTeam(state);
      if (!canPass(state).ok || team === null) return state;
      return {
        ...state,
        passRuns: addPass(state.passRuns, team, 1),
        passesCompleted: { ...state.passesCompleted, [team]: state.passesCompleted[team] + 1 },
      };
    }

    case 'UNDO_PASS': {
      // Symmetric with PASS and, unlike UNDO_TURNOVER, with no log entry to either
      // withdraw or correct — there was never one to begin with.
      const team = passTeam(state);
      if (!canUndoPass(state).ok || team === null) return state;
      return {
        ...state,
        passRuns: addPass(state.passRuns, team, -1),
        passesCompleted: { ...state.passesCompleted, [team]: state.passesCompleted[team] - 1 },
      };
    }

    case 'TRAVEL': {
      // Only the calling team is attributed, not a player: a travel is called on the
      // thrower by the marker, and chasing down which player it was is more than a
      // volunteer can follow. Unlike the seven CALL_MADE kinds, there's no dispute to
      // resolve, so it registers in one step with no pendingCall.
      if (!canRecordEvent(state, { requiresPull: true }).ok) return state;
      return { ...log(state, 'travel', action.team), assist: 'travel' };
    }

    case 'CALL_MADE': {
      if (!canRecordEvent(state, { requiresPull: true }).ok) return state;
      // One open call at a time — the resolution buttons answer exactly one question,
      // and a second call would have no way to say which of the two it settled.
      if (state.pendingCall !== null) return state;
      const s = log(state, 'call', action.team, undefined, { callKind: action.kind });
      return {
        ...s,
        pendingCall: { kind: action.kind, team: action.team, elapsedSeconds: 0 },
        assist: `call_${action.kind}`,
      };
    }

    case 'CALL_RESOLVED': {
      const pending = state.pendingCall;
      if (pending === null) return state;
      // A stoppage or a stopped clock has frozen the discussion, and takes the
      // resolution row off the screen with it (see CallResolutionRow) — the call
      // stays open and is answered once play resumes.
      if (playHalted(state)) return state;
      // elapsedSeconds counts only the time the discussion actually had: TICK stops
      // advancing it while play is halted, so a stoppage or an SOTG pause taken
      // mid-dispute is not counted against the teams.
      const s = log(state, 'callResolved', pending.team, undefined, {
        callKind: pending.kind,
        resolution: action.resolution,
        resolutionSeconds: pending.elapsedSeconds,
      });
      // An accepted stall-out or disc-down is a turnover under the rules — the
      // thrower held the disc past the count, or the pass hit the ground — so it is
      // marked as one automatically rather than asking the volunteer to also tap
      // Turn. Only where turnovers are recorded at all: without them there is no
      // Turn button, no pointTurnovers counter and no possession rule on screen for
      // it to move. It logs as an ordinary 'turnover' entry (see TURNOVER above), so
      // it is editable and undoable the same way — including by long-pressing Turn,
      // since it lands as the newest log entry.
      if (
        action.resolution === 'accepted' &&
        (pending.kind === 'stallOut' || pending.kind === 'discDown') &&
        turnoversTracked(s.config) &&
        s.possessionTeam !== null
      ) {
        const attacking = s.possessionTeam;
        const t = log(s, 'turnover', attacking);
        return {
          ...t,
          pendingCall: null,
          possessionTeam: other(attacking),
          pointTurnovers: t.pointTurnovers + 1,
          turnoversCommitted: {
            ...t.turnoversCommitted,
            [attacking]: t.turnoversCommitted[attacking] + 1,
          },
          // The disc changing hands opens a possession, exactly as an ordinary Turn
          // does (see TURNOVER). Without this run the new possession has no
          // denominator for the per-possession average, and undoing this turnover
          // would drop whichever run came last — a real one, with passes in it —
          // instead of the empty one this turnover should have opened.
          passRuns: passesTracked(t.config)
            ? [...t.passRuns, { team: other(attacking), passes: 0 }]
            : t.passRuns,
          assist: `resolution_${action.resolution}`,
        };
      }
      return { ...s, pendingCall: null, assist: `resolution_${action.resolution}` };
    }

    case 'NOTE': {
      // A note is the one recorded event a break in play doesn't block — see
      // canRecordEvent. It is written from the log dialog, which stays reachable
      // throughout, so refusing here would silently swallow what was just typed.
      if (!canRecordEvent(state, { allowDuringBreaks: true }).ok) return state;
      const text = action.text.trim();
      if (!text) return state;
      // A note is written down and nothing more: no signal, no call-out. `assist` still
      // has to change, because the bar and the signal card key off it plus the log
      // counter — leaving it alone would re-trigger whatever was last announced.
      return { ...log(state, 'note', undefined, text), assist: 'note' };
    }

    case 'SOTG_TOGGLE': {
      if (state.status === 'paused' && state.statusBeforePause !== null) {
        // How long play was actually halted, the same thing a resolved call or
        // stoppage records: counted by TICK rather than measured off the wall
        // clock, so it is unaffected by the app being reloaded mid-pause.
        const s = log(
          dropLeaveEntry(state),
          state.pauseSilent ? 'pauseEnd' : 'sotgEnd',
          state.pauseTeam ?? undefined,
          undefined,
          { resolutionSeconds: state.pauseElapsedSeconds },
        );
        return {
          ...s,
          status: s.statusBeforePause ?? 'live',
          statusBeforePause: null,
          pauseSilent: false,
          pauseTeam: null,
          assist: 'resumed',
        };
      }
      // Stopping the clock is available for the whole game, same window as any other
      // stoppage — during a timeout, half-time or an open call included, each of
      // which freezes and resumes where it was (see playHalted). statusBeforePause
      // is what carries the way back, kept apart from statusBeforeTimeout precisely
      // so a pause taken during a timeout doesn't overwrite the timeout's own.
      if (!canStoppage(state).ok) return state;
      return pauseGame(state, { silent: action.silent, team: action.team });
    }

    case 'HALFTIME_END': {
      if (state.status !== 'halftime') return state;
      // Same as TIMEOUT_END: the break clock is frozen under a stoppage, so the
      // second half can't start until that stoppage is resolved.
      if (state.pendingStoppage !== null) return state;
      const s = log(state, 'halftimeEnd');
      // Second half mirrors the opening: the team that received the first pull now
      // pulls, and the ends are the opposite of how half 1 started.
      const puller = secondHalfPuller(s);
      const swapNeeded = secondHalfSwapNeeded(s);
      return {
        ...s,
        status: 'awaitingPull',
        half: 2,
        pullingTeam: puller,
        offenseTeam: other(puller),
        possessionTeam: null,
        secondary: { kind: 'pull', seconds: 0, total: 75 },
        assist: swapNeeded ? 'secondHalfPull' : 'secondHalfNoSwap',
      };
    }

    case 'WATER_BREAK_START': {
      // Manual, from the stoppage dialog. Only between points — see canWaterBreak.
      if (!canWaterBreak(state).ok) return state;
      // Anything the automatic protocol already had due is spent by this break:
      // without that, calling one by hand at 4-3 would be followed by the app
      // calling its own at the very next goal.
      const dueScores = dueWaterBreaks(state);
      const s = log(state, 'waterBreakStart');
      return {
        ...s,
        status: 'waterBreak',
        waterBreaksTaken: dueScores.length
          ? [...s.waterBreaksTaken, ...dueScores]
          : s.waterBreaksTaken,
        secondary: { kind: 'waterBreak', seconds: 0, total: s.config.waterBreaks.durationSeconds },
        assist: 'goWaterBreak',
      };
    }

    case 'WATER_BREAK_END': {
      if (state.status !== 'waterBreak') return state;
      // Same as TIMEOUT_END/HALFTIME_END: the break clock is frozen under a stoppage,
      // so play can't be sent back to the line until that stoppage is resolved.
      if (state.pendingStoppage !== null) return state;
      const s = log(state, 'waterBreakEnd');
      // A break only ever starts between points and hands back to the same place,
      // with the pull clock restarted at 0 so the standard 45/60/75 sequence runs
      // fresh — exactly what a before-pull timeout does when it ends.
      return {
        ...s,
        status: 'awaitingPull',
        secondary: { kind: 'pull', seconds: 0, total: 75 },
        assist: 'waterBreakOver',
      };
    }

    case 'SET_CAP_TARGET': {
      // The offered values are the whole guard: capTargetOptions already knows which
      // cap is live, what the rule allows and what the score has ruled out.
      if (!capTargetOptions(state, action.which).includes(action.target)) return state;
      const half = action.which === 'half';
      const current = half ? state.halfCappedTarget : state.cappedTarget;
      if (current === action.target) return state;
      // Writing the target IS the resolution: GOAL only resolves a cap while its
      // target is still null, so a hand-named number is what the next goal reads
      // rather than something it overwrites.
      let s: GameState = half
        ? { ...state, halfCappedTarget: action.target, halfAnnounced: true }
        : { ...state, cappedTarget: action.target, gameAnnounced: true };
      s = log(s, 'capTargetSet', undefined, `${action.which}:${action.target}`);
      // Silent, like every other correction to the bookkeeping (see EDIT_LOG_ENTRY):
      // the cap was announced and whistled when it landed, and this is the volunteer
      // fixing which point it landed in — not a second cap for the players to hear
      // about. `capTargetSet` is in none of SAY, SIGNAL or currentWhistle's cap list,
      // so nothing is queued and the ambient line stays on screen. It still has to be
      // *set*: the occurrence key carries nextLogId, which this entry has just moved,
      // so leaving the previous assist in place would re-announce it instead.
      return { ...s, assist: 'capTargetSet' };
    }

    case 'TICK': {
      if (state.phase !== 'game') return state;
      // The one-second form, which is what the reducer tests fold.
      if (action.now === undefined) return tickOnce(state);
      // The heartbeat's form: game time follows the wall clock, not the number of
      // times a timer happened to fire. A browser delays or skips intervals whenever
      // the tab is hidden or the phone is locked, and counting callbacks lost every
      // one of those seconds for good — the caps then fell late by however long the
      // volunteer had spent in another app. So each tick replays one second of game
      // logic per whole second since the anchor: every counter keeps its own rules
      // (a pause, a stoppage, an open call), and every threshold crossed in the gap
      // still fires, in order and at the right game second.
      const anchor = state.clockAnchorMs;
      // The first heartbeat of a game only sets the anchor. So does a device clock
      // set back behind it: there is no negative time to replay, and waiting for the
      // clock to catch up with the old anchor would freeze the game until it did.
      if (anchor === null || action.now < anchor) return { ...state, clockAnchorMs: action.now };
      const due = Math.floor((action.now - anchor) / 1000);
      if (due === 0) return state;
      // All of a long gap counts — the game went on while the phone was away — up to
      // a limit only a wildly wrong device clock should ever reach.
      const seconds = Math.min(due, MAX_CATCH_UP_SECONDS);
      let s = state;
      try {
        for (let i = 1; i <= seconds; i++) {
          replayNowMs = anchor + i * 1000;
          s = tickOnce(s);
        }
      } finally {
        replayNowMs = null;
      }
      // The anchor moves by whole seconds, so the fraction left over carries into the
      // next tick instead of being dropped — otherwise a heartbeat firing at 1.2 s
      // intervals would lose a second every five.
      return { ...s, clockAnchorMs: seconds === due ? anchor + seconds * 1000 : action.now };
    }

    case 'END_GAME': {
      // Leaving the game for the report is no longer the end of it: the report
      // comes back (BACK_TO_GAME), so this stops the clock the way the pause
      // button does rather than calling finishGame — a game interrupted at
      // half-time and picked up again is a real afternoon, and 'finished' is what
      // the scoreline itself decides. The 'gameEnd' entry is still written, since
      // it is what gives the report its finish time and duration, and is dropped
      // again if play resumes (see dropLeaveEntry). It still announces the game
      // over: the volunteer confirmed this as the end, and nothing about resuming
      // later is worth withholding the horn now.
      if (state.phase !== 'game') return state;
      // A game the scoreline already finished has no clock left to stop, and
      // logging a second 'gameEnd' over its own would be claiming it ended twice.
      if (state.status === 'finished') return { ...state, phase: 'report' };
      // canStoppage refuses while one is already open — including the pause a
      // prolonged stoppage brought on, which has stopped the clock already.
      // A stoppage still open but short of that has stopped nothing yet, so it is
      // paused here too, and `clockStopped` ties the two together: "Resume game"
      // then un-pauses and resolves it in one tap, as after the two-minute rule.
      // `pauseSilent` is what tells the two apart (see STOPPAGE_RESOLVED and the
      // assistance bar), so nothing claims the stoppage ran past two minutes.
      const open = state.pendingStoppage;
      const s =
        open !== null && !open.clockStopped
          ? {
              ...pauseGame(state, { silent: true }),
              pendingStoppage: { ...open, clockStopped: true },
            }
          : canStoppage(state).ok
            ? pauseGame(state, { silent: true })
            : state;
      // Leaving a game that was already left — back to the dashboard for a look and
      // straight out again, the clock still stopped from the first time — is one
      // departure, and dropLeaveEntry only ever takes the last entry back.
      const left = s.log[s.log.length - 1]?.type === 'gameEnd' ? s : log(s, 'gameEnd');
      return { ...left, phase: 'report', assist: 'gameOver' };
    }

    case 'OPEN_REPORT':
      if (state.status !== 'finished') return state;
      return { ...state, phase: 'report' };

    case 'BACK_TO_GAME':
      // The report is a layer over the game rather than the end of the line: the
      // state it was opened on is untouched, so this is the whole of coming back.
      // What the dashboard offers there is whatever its status already says —
      // "Open report" for a game the scoreline finished, "Resume game" for one
      // END_GAME paused on the way out.
      if (state.phase !== 'report') return state;
      return { ...state, phase: 'game' };

    case 'BACK_TO_CONFIG':
      return createInitialState(state.config);

    // A correction, not an event: nothing is logged and nothing is snapshotted, so
    // undoing a goal never undoes a rename. Everything that shows a team name or
    // colour reads it from config when it is drawn, so the log and the report follow.
    case 'EDIT_GAME_INFO': {
      if (state.phase !== 'game' || !canEditGameInfo(action.teams).ok) return state;
      const trim = (team: GameConfig['teams'][TeamId]) => ({
        ...team,
        name: teamNameCase(team.name.trim()),
      });
      let next: GameState = {
        ...state,
        config: {
          ...state.config,
          fieldNumber: action.fieldNumber,
          teams: { A: trim(action.teams.A), B: trim(action.teams.B) },
        },
      };
      // Picking a saved team swaps the roster, the way REMOVE_PLAYER takes a player
      // off: the outgoing players move to `removedPlayers`, so whatever the log and
      // the points already name them for keeps its name, and the line in progress is
      // cleared rather than left holding players who are no longer on the roster.
      for (const team of ['A', 'B'] as TeamId[]) {
        const load = action.load?.[team];
        if (!load) continue;
        const tracked = lineTrackedFor(next.config, team);
        next = {
          ...next,
          removedPlayers: {
            ...next.removedPlayers,
            [team]: [...next.removedPlayers[team], ...next.config.players[team]],
          },
          config: {
            ...next.config,
            players: {
              ...next.config.players,
              // Ids are minted per game, as the setup screen does when loading one.
              [team]: load.players.map((p) => ({ ...p, id: uid() })),
            },
            // The predefined lines come with the roster they are made of — only for
            // the followed team, since config holds that one team's list.
            ...(next.config.trackedTeam === team
              ? { lines: { ...next.config.lines, saved: load.lines } }
              : {}),
          },
          ...(tracked ? { line: [], pointLine: [], nextLine: null } : {}),
        };
      }
      return next;
    }

    case 'ADD_PLAYER': {
      if (state.phase !== 'game') return state;
      const number = action.number.trim();
      const name = action.name.trim();
      if (!number && !name) return state;
      const player = { id: uid(), number, name };
      return {
        ...state,
        config: {
          ...state.config,
          players: {
            ...state.config.players,
            [action.team]: [...state.config.players[action.team], player],
          },
        },
      };
    }

    case 'REMOVE_PLAYER': {
      if (state.phase !== 'game') return state;
      // Removing someone takes them off the field too, otherwise the composition
      // counters would keep counting a player who is no longer on the roster and the
      // size check would read one too many. Log entries and closed PointRecords keep
      // their id on purpose — what happened happened — and the player moves to
      // `removedPlayers`, so the log and the report still have a name for it.
      const removed = findPlayer(state.config.players[action.team], action.id);
      if (!removed) return state;
      const tracked = lineTrackedFor(state.config, action.team);
      return {
        ...state,
        removedPlayers: {
          ...state.removedPlayers,
          [action.team]: [...state.removedPlayers[action.team], removed],
        },
        config: {
          ...state.config,
          players: {
            ...state.config.players,
            [action.team]: state.config.players[action.team].filter((p) => p.id !== action.id),
          },
        },
        ...(tracked
          ? {
              line: state.line.filter((id) => id !== action.id),
              pointLine: state.pointLine.filter((p) => p.playerId !== action.id),
              nextLine: state.nextLine
                ? {
                    ...state.nextLine,
                    playerIds: state.nextLine.playerIds.filter((id) => id !== action.id),
                  }
                : null,
            }
          : {}),
      };
    }

    case 'SET_PLAYER_GENDER': {
      if (state.phase !== 'game') return state;
      return {
        ...state,
        config: {
          ...state.config,
          players: {
            ...state.config.players,
            [action.team]: state.config.players[action.team].map((p) =>
              p.id === action.id ? { ...p, gender: action.gender ?? undefined } : p,
            ),
          },
        },
      };
    }

    // Who is on the field for the point in progress. Merged into `pointLine` rather
    // than replacing it: a player taken off still played the point, which is the
    // question the PointRecord answers.
    case 'SET_LINE': {
      if (!canSetLine(state).ok) return state;
      const ids = dedupeIds(action.playerIds);
      const lineName = action.lineName ?? null;
      // Mid-point once the point is under way — the pull has been thrown, so
      // pointStartSeconds is set — AND somebody was already recorded for it. This is
      // deliberately not `status === 'live'` alone: an injury sub happens with the clock
      // stopped, under a timeout, a stoppage or a pause, and that player still played
      // part of the point. Between points (no pull thrown yet) nobody has taken the
      // field, so the registration simply *is* the line and replaces whatever was
      // pencilled in — a player removed there never played and must not be recorded as
      // having done so. A first registration made late (the volunteer catching up)
      // lands here too, which is why it is not seven substitutions.
      const underway = state.status === 'live' || state.pointStartSeconds !== null;
      if (!underway || state.pointLine.length === 0) {
        return {
          ...state,
          line: ids,
          lineName,
          pointLine: ids.map((playerId) => ({ playerId })),
        };
      }
      // Mid-point: merge, flagging both halves of the swap. Whoever came off stays in
      // the record — they played part of the point — but is marked `off` so the player
      // pickers stop offering them (see `onFieldIds`). Somebody coming back on has the
      // flag cleared again.
      const seen = new Set(state.pointLine.map((p) => p.playerId));
      const pointLine: LinePlayer[] = [
        ...state.pointLine.map((p) => ({
          playerId: p.playerId,
          ...(p.sub ? { sub: p.sub } : {}),
          ...(ids.includes(p.playerId) ? {} : { off: true as const }),
        })),
        ...ids.filter((id) => !seen.has(id)).map((playerId) => ({ playerId, sub: true as const })),
      ];
      return { ...state, line: ids, lineName, pointLine };
    }

    case 'SET_NEXT_LINE': {
      if (!canSetLine(state, { next: true }).ok) return state;
      return {
        ...state,
        nextLine: { playerIds: dedupeIds(action.playerIds), name: action.lineName ?? null },
      };
    }

    case 'CLEAR_NEXT_LINE':
      return state.nextLine === null ? state : { ...state, nextLine: null };

    case 'SET_SAVED_LINES':
      if (!lineTrackingEnabled(state.config)) return state;
      return {
        ...state,
        config: { ...state.config, lines: { ...state.config.lines, saved: action.lines } },
      };

    case 'SET_GOAL_PLAYERS': {
      if (state.points.length === 0) return state;
      const idx = state.points.length - 1;
      const lastPoint = state.points[idx];
      if (lastPoint.scoredBy !== action.team) return state;

      // A Callahan is the answer to "who assisted?", not a fact alongside it, so
      // it clears the assist rather than coexisting with a stale one.
      const attribution = {
        scorerId: action.scorerId ?? undefined,
        assistId: action.callahan ? undefined : (action.assistId ?? undefined),
        callahan: action.callahan || undefined,
      };

      const points = [...state.points];
      points[idx] = { ...lastPoint, ...attribution };

      // The goal row belonging to this point. The n-th goal *row* is not the n-th
      // point (an undo leaves its row in place and appends a correction), so the live
      // rows are replayed and the one at this point's position is the row to attribute
      // — the old backward scan for `team === action.team` could land on a row an undo
      // had already taken back, leaving the real goal unattributed.
      const goalId = liveGoalIds(state.log)[idx];
      let log = state.log;
      if (goalId !== undefined) {
        const goalIndex = log.findIndex((e) => e.id === goalId);
        if (goalIndex !== -1) {
          log = [...log];
          log[goalIndex] = { ...log[goalIndex], ...attribution };
        }
      }

      return { ...state, points, log };
    }

    case 'EDIT_LOG_ENTRY': {
      const index = state.log.findIndex((e) => e.id === action.id);
      if (index === -1) return state;
      const entry = state.log[index];
      const edit = action.edit;
      // The row has to actually offer this question. The dialog only ever opens the
      // matching one, so this is about a stale dispatch (an entry deleted underneath
      // it) not being able to write a row the app itself could never record.
      if (logEditKind(state, entry) !== edit.kind) return state;
      const log = [...state.log];

      if (edit.kind === 'goalPlayers') {
        // Same rule as SET_GOAL_PLAYERS: a Callahan clears the assist.
        const attribution = {
          scorerId: edit.scorerId,
          assistId: edit.callahan ? undefined : edit.assistId,
          callahan: edit.callahan || undefined,
        };
        log[index] = { ...entry, ...attribution };
        // The point carries the same attribution (see SET_GOAL_PLAYERS), so it moves
        // with the row rather than being left behind disagreeing with it.
        const pointIndex = pointIndexForGoal(state.log, entry.id);
        const points =
          pointIndex === null
            ? state.points
            : state.points.map((p, i) => (i === pointIndex ? { ...p, ...attribution } : p));
        return { ...state, log, points };
      }

      if (edit.kind === 'turnoverPlayers') {
        log[index] = { ...entry, turnoverId: edit.turnoverId, defenseId: edit.defenseId };
        return { ...state, log };
      }

      if (edit.kind === 'note') {
        const text = edit.text.trim();
        // Same rule as NOTE itself: an empty note is not a note. Clearing the text is
        // "delete this entry", which is the other button on the row.
        if (!text) return state;
        log[index] = { ...entry, detail: text };
        return { ...state, log };
      }

      // Everything left is an attribution every row of the event shares.
      const episode = episodeIndices(state.log, index);
      const injury =
        edit.kind === 'injury' ? injuryAttribution(state, edit.team, edit.players) : null;
      const injuredPlayers = edit.kind === 'injury' ? edit.players : undefined;
      const team = injury ? injury.team : edit.team;
      for (const i of episode) {
        log[i] = { ...log[i], team };
        // Only the opening row of an injury names the players — the rows that follow
        // it are about the clock, not about who was hurt.
        if (injury && log[i].type === 'stoppage') {
          log[i] = { ...log[i], detail: injury.label, stoppagePlayers: injuredPlayers };
        }
      }
      if (edit.kind === 'callResolution') {
        log[index] = { ...log[index], resolution: edit.resolution };
      }

      // An episode with no closing row is the one still in progress, so the live
      // state that will write that closing row has to move with the edit — otherwise
      // resolving the call would put the old team back.
      const open = !episode.some((i) => EPISODE_CLOSERS.includes(state.log[i].type));
      if (!open) return { ...state, log };
      if (entry.type === 'call' && state.pendingCall !== null) {
        return { ...state, log, pendingCall: { ...state.pendingCall, team } };
      }
      if (entry.stoppageKind !== undefined && state.pendingStoppage !== null) {
        return {
          ...state,
          log,
          pendingStoppage: {
            ...state.pendingStoppage,
            team,
            players: injury ? injuredPlayers : state.pendingStoppage.players,
          },
        };
      }
      if (entry.type === 'sotgStart' && state.status === 'paused') {
        return { ...state, log, pauseTeam: team ?? null };
      }
      return { ...state, log };
    }

    case 'DELETE_LOG_ENTRY': {
      const entry = state.log[state.log.length - 1];
      if (entry === undefined || entry.id !== action.id) return state;
      if (!canDeleteLogEntry(state, entry)) return state;
      // A turnover is exactly what a long-press on Turn takes back, and its entry
      // being the newest is the very case UNDO_TURNOVER already handles by dropping
      // the row rather than logging a correction — so this is that action, not a
      // second way to rewind possession.
      if (entry.type === 'turnover') return gameReducer(state, { type: 'UNDO_TURNOVER' });
      // A resolution goes with the call it answered: half a call left in the log
      // reads as a dispute that never ended. Everything else here is a single row.
      const drop = new Set(episodeIndices(state.log, state.log.length - 1));
      return {
        ...state,
        log: state.log.filter((_, i) => !drop.has(i)),
        // Deleting a call nobody has answered yet takes the open question with it.
        pendingCall: entry.type === 'call' ? null : state.pendingCall,
        // nextLogId is deliberately left alone: ids stay unique for the lifetime of
        // the game, so a deleted row's id can never be handed to a later event (the
        // assistance queue keys its messages off it — see useAssistQueue).
      };
    }

    default:
      return state;
  }
}
