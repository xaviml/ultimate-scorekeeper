export type TeamId = 'A' | 'B';
export type Division = 'open' | 'women' | 'mixed';
export type MixedRule = 'A' | 'B';
export type Gender = 'male' | 'female';

/**
 * How much detail this game attributes — *who gets named*, and nothing else.
 * What is actually recorded (turnovers, who scored, lines) is a separate set of
 * opt-in flags on `GameConfig`, so a game can name players without wanting the
 * Turn button, or record turnovers without ever naming anyone.
 *
 * - `none` — the basic app: score, clock, ratio. Nothing is attributed, so a
 *   call/travel/technical/SOTG stoppage logs with no team attached and there is
 *   no roster and no Turn button.
 * - `teams` — everything is attributed to a team: a call/travel/stoppage asks
 *   which one, and turnovers (with `trackTurnovers`) are counted per team. No
 *   roster, so nothing is ever attributed to a specific player.
 * - `players` — a roster and player-level attribution (goal/assist, a turnover's
 *   role, injury), for the team named by `trackedTeam` or for both when it is
 *   null. The team a game does not follow behaves exactly like `teams` —
 *   team-only, never a player picker.
 *
 * The values are plural on purpose: they replaced an older four-value set
 * (`none`/`game`/`team`/`player`) whose `team`/`player` meant something narrower,
 * so a stored config is unambiguously identifiable as legacy (see
 * `migrateStoredConfig`).
 */
export type StatsMode = 'none' | 'teams' | 'players';

export type EndCapRule =
  | { kind: 'none' } // Option A: finish the current point, no cap
  | { kind: 'cap'; plus: 1 | 2 } // Option B (default)
  | { kind: 'conditional'; plus: 1 | 2; minDiff: 1 | 2 | 3 }; // Option C

export type HalfCapRule = { kind: 'none' } | { kind: 'cap'; plus: 1 };

export interface TimeoutConfig {
  enabled: boolean; // when false, timeouts are unavailable regardless of the budgets below
  // Exactly one of these carries the budget; the other is null (the config UI
  // enforces this). perHalf wins if both are somehow set; both null = no timeouts.
  perHalf: number | null;
  perGame: number | null;
  durationSeconds: number; // break duration
  disallowLastFiveMinutes: boolean;
}

/**
 * Hot-weather hydration breaks (WFDF Appendix B4.3): extra stops *between points*
 * that the tournament officials add when the heat is a health risk, and which
 * deliberately do NOT come out of either team's timeouts.
 *
 * `enabled` only governs the automatic ones — the breaks the officials announce
 * before the game ("a break when the first team reaches 4, and again at 12"),
 * which the reducer fires off `atScores` so the volunteer never has to remember
 * them. A break called on the spot is always available from the stoppage dialog,
 * whatever this says (see canWaterBreak).
 */
export interface WaterBreakConfig {
  enabled: boolean; // automatic breaks at `atScores`; manual ones work regardless
  /** Scores that trigger a break, read against the *leading* score — "when the first team reaches N". Each fires at most once. */
  atScores: number[];
  durationSeconds: number; // break duration, in seconds like every other break
}

/**
 * Optional scheduled kickoff. When enabled, START_GAME does not open the pull
 * immediately — it waits (status 'awaitingStart') until `time` (today, "HH:MM",
 * local) actually arrives, or until the volunteer taps "Start game" early
 * (BEGIN_PLAY). Per-game, like the coin toss results: never saved in a template.
 */
export interface StartingTimeConfig {
  enabled: boolean;
  time: string; // "HH:MM", 24h, local time, today
}

export interface TeamConfig {
  name: string;
  color: string;
}

export interface PlayerInfo {
  id: string;
  number: string;
  name: string;
  /**
   * MMP/FMP marking, read only by line tracking's gender check (see lines.ts).
   * Optional and unset by default: a roster typed off a sideline list has no
   * genders in it, and an unmarked player still has to be pickable — the check
   * counts what it knows and says how many it doesn't, rather than refusing.
   */
  gender?: Gender;
}

/**
 * A line a team plays repeatedly, named once and reused all tournament.
 *
 * Players are stored as `playerKey` strings (number|name, see lines.ts) and
 * not as ids, because loading a saved team re-mints every player id
 * (ConfigScreen's `selectSavedTeam`) — ids only live as long as one game, so a
 * saved line resolves against the current roster instead (see `resolveSavedLine`).
 */
export interface SavedLine {
  id: string;
  name: string;
  playerKeys: string[];
}

/** A team remembered in localStorage across games, keyed by name (see the app's rosterStorage.ts). */
export interface SavedTeam {
  name: string;
  color: string;
  players: PlayerInfo[];
  /** Predefined lines, absent for teams saved before line tracking existed. */
  lines?: SavedLine[];
}

/** How a registered line's gender split is checked — see `expectedSplit`. */
export type LineGenderCheck = 'none' | 'gameRatio' | 'fixed';

/**
 * On-field line tracking: which players actually took each point.
 *
 * Deliberately separate from `mixedRule`/`startingRatio`. A game can be played to
 * a ratio the app announces and still not keep it every point — outside
 * professional play that is the norm — so the ratio the lines are *checked*
 * against is its own setting, `'none'` included.
 *
 * There is no team here: line tracking only exists where a single roster is
 * followed (`statsMode === 'players'` with a `trackedTeam`), so the team is
 * already named. Ask `lineTrackingEnabled` (lines.ts) rather than reading
 * `enabled` directly — it is the gate every consumer shares, and it is what
 * retires the feature when the game stops following one team, without having to
 * reach in and clear these settings.
 */
export interface LineConfig {
  enabled: boolean;
  genderCheck: LineGenderCheck;
  /** With `genderCheck: 'fixed'`: how many FMP the line should carry (4-3, 6-1, ...). */
  fixedFemale: number;
  /** The tracked team's predefined lines, snapshotted from the saved team at START_GAME. */
  saved: SavedLine[];
}

export interface GameConfig {
  division: Division;
  fieldNumber: string;
  teams: Record<TeamId, TeamConfig>;
  mixedRule: MixedRule;
  // Coin toss results
  startingOffense: TeamId; // team receiving the first pull
  startingSide: TeamId; // team that starts on the "left" side of the scoreboard
  startingRatio: Gender; // starting gender ratio (mixed only)
  /**
   * Whether the game is decided at all. On by default; off is a training session or
   * a pickup game that plays until someone calls it — no target score, no time cap,
   * no universe point — and the only way out is the menu's End game. The score, time
   * and cap settings below are kept but ignored, so turning it back on restores them.
   * Half-time is independent of it. Ask `winConditionsApply` rather than reading it.
   */
  winConditionsEnabled: boolean;
  targetScore: number; // game target
  /**
   * Whether the game has a half-time at all. On by default; a pickup game or a
   * training session often plays straight through. When false the half settings
   * below are kept but ignored — no half target, no half cap, no break, no end swap —
   * so turning it back on restores what was there.
   */
  halfTimeEnabled: boolean;
  halfScore: number; // half target
  timeLimitMinutes: number; // game time limit
  halfTimeLimitMinutes: number; // half time limit
  halfTimeBreakSeconds: number;
  endCap: EndCapRule;
  halfCap: HalfCapRule;
  /**
   * Players on the field per team per point. A property of the field format rather
   * than of tracking — which is why it lives out here with the other rules and
   * travels in a template, while `lines` (what this game chooses to record) does not.
   * Only line tracking reads it, but the format is true whether or not anyone is
   * recording lines.
   */
  lineSize: number;
  timeouts: TimeoutConfig;
  waterBreaks: WaterBreakConfig;
  startingTime: StartingTimeConfig;
  /** How much this game attributes — see `StatsMode`. */
  statsMode: StatsMode;
  /**
   * Which roster is followed in `players` mode: one team, or null for both. Always
   * null in the other modes, which have no roster at all. Ask `playerTrackingFor`
   * or `rosterTeams` rather than reading this with `statsMode` by hand.
   */
  trackedTeam: TeamId | null;
  /**
   * Whether this game records turnovers at all — the Turn button, the possession
   * rule, per-point possession time and every turnover-derived figure in the
   * report. Off by default: the tournament scorekeeper wanting goals and assists
   * has no use for the most frequent button on the row, and a game that never
   * taps it would otherwise show a possession ledger of flat columns.
   * See `turnoversTracked`.
   */
  trackTurnovers: boolean;
  /**
   * Whether a goal stops to ask who scored and who assisted. On by default
   * wherever there is a roster — it is the reason to have typed one — but a coach
   * tracking only lines and turns can turn the dialog off. See `goalPlayersTracked`.
   */
  trackGoalPlayers: boolean;
  /**
   * Whether tapping Turn asks who lost the disc and who forced it, or just
   * registers the turnover and gets out of the way. Off by default: a turnover is
   * the most frequent thing on the row, and stopping for two player pickers is
   * more than most volunteers can keep up with — the count, the possession rule
   * and the team stats all work without it. Only meaningful with a roster to ask
   * against and turnovers being recorded at all (see `turnoverPlayersTracked`).
   */
  trackTurnoverPlayers: boolean;
  /**
   * Whether this game counts completed passes — the Pass button and the per-team
   * Passes figure derived from it. Off by default, and nested under turnovers:
   * a pass is credited to whoever is holding the disc, and `possessionTeam` only
   * ever moves when turnovers are recorded, so without them every pass in a point
   * would land on the receiving team. See `passesTracked`.
   *
   * Deliberately never a player question. A pass has two people in it and naming
   * both at the rate passes actually happen is not something a volunteer can do
   * at pace, so this stays a tap even in `players` mode — unlike
   * `trackTurnoverPlayers`, which has a matching nested switch.
   */
  trackPasses: boolean;
  /** See `LineConfig`. Off by default: without it everything behaves as it always has. */
  lines: LineConfig;
  players: Record<TeamId, PlayerInfo[]>;
}

/**
 * Rule settings a template can carry — everything except the per-game choices
 * templates must not touch: teams, coin toss results, players, and the statistics
 * settings (statsMode/trackedTeam, the track* flags and lines).
 *
 * `lines` is excluded with the rest of the statistics settings because it hangs off
 * `statsMode`/`trackedTeam` and carries a per-game roster snapshot in `saved`.
 * `lineSize` is deliberately NOT in there with it: how many players take the field is
 * a fact about grass against beach, so it belongs to the format and rides the
 * template like every other rule.
 */
/**
 * `stats` is optional: the built-in Grass and Beach templates carry none, and
 * neither does a custom template saved before templates remembered statistics —
 * applying either leaves the statistics section exactly as it was.
 */
export type TemplateSettings = Omit<
  GameConfig,
  | 'teams'
  | 'startingOffense'
  | 'startingSide'
  | 'startingRatio'
  | 'statsMode'
  | 'trackedTeam'
  | 'trackTurnovers'
  | 'trackGoalPlayers'
  | 'trackTurnoverPlayers'
  | 'trackPasses'
  | 'lines'
  | 'players'
  | 'startingTime'
> & { stats?: TemplateStats };

/**
 * What a saved template remembers about statistics: how much detail and which
 * features are on — never which team is followed (`trackedTeam` is "team 1" or
 * "team 2" on the form, not a real team, so it would follow whoever happens to be
 * in that slot next time) and never a team's predefined lines.
 */
export interface TemplateStats {
  statsMode: StatsMode;
  trackTurnovers: boolean;
  trackGoalPlayers: boolean;
  trackTurnoverPlayers: boolean;
  trackPasses: boolean;
  linesEnabled: boolean;
}

/** A named bundle of rule settings, saved from the config screen (see templates.ts). */
export interface SavedTemplate {
  name: string;
  settings: TemplateSettings;
}

export type GameStatus =
  | 'notStarted' // config done, no kickoff scheduled: waiting for "Start game" (BEGIN_PLAY)
  | 'awaitingStart' // scheduled kickoff configured, real-world clock hasn't reached it yet (or "Start game" hasn't been tapped early)
  | 'awaitingPull' // between points: score frozen until the pull is thrown
  | 'live' // disc in play
  | 'paused' // clock manually stopped — an SOTG stoppage, or a generic pause via the clock button
  | 'timeout' // team timeout running
  | 'halftime'
  | 'waterBreak' // hydration break between points — never ends on its own, see WATER_BREAK_END
  | 'finished';

/**
 * A call a player makes on the field. Purely observational for the scorekeeper:
 * recording one never touches the score, the clock or possession — it only writes
 * to the log and cues a hand signal.
 *
 * `generic` is the catch-all button (labelled just "Call") for anything the list
 * doesn't name; it signals "play stopped" rather than a specific infraction.
 */
export type CallKind = 'foul' | 'stallOut' | 'pick' | 'discDown' | 'out' | 'offside' | 'generic';

export type CallResolution = 'accepted' | 'contested' | 'retracted';

/**
 * A stoppage covers anything that halts play without a call to dispute: `injury`
 * can be attributed to a player, `technical` (equipment, outside interference, ...)
 * can only be attributed to a team.
 */
export type StoppageKind = 'injury' | 'technical';

/** One person named in an injury stoppage — a collision can hurt players on both sides at once, so the team travels with the id. */
export interface StoppagePlayer {
  team: TeamId;
  playerId: string;
}

export type LogType =
  | 'gameStart'
  | 'goal'
  | 'undo'
  | 'latePull'
  | 'timeout'
  | 'timeoutEnd'
  | 'stoppage'
  | 'stoppageResolved'
  | 'stoppageClockStopped'
  | 'turnover'
  | 'undoTurnover'
  | 'travel'
  | 'call'
  | 'callResolved'
  | 'note'
  | 'sotgStart'
  | 'sotgEnd'
  | 'pauseStart'
  | 'pauseEnd'
  | 'halftimeStart'
  | 'halftimeEnd'
  | 'waterBreakStart'
  | 'waterBreakEnd'
  | 'timeCap'
  | 'halfTimeCap'
  /** The capped target named by hand from the cap chip (see SET_CAP_TARGET). */
  | 'capTargetSet'
  | 'gameEnd';

export interface LogEntry {
  id: number;
  /**
   * When it happened, as epoch ms. Never stored as text: the time of day depends on
   * the phone's time zone and language, so it is formatted where it is shown.
   */
  atMs: number;
  gameSeconds: number; // elapsed game clock at the moment of the event
  type: LogType;
  team?: TeamId;
  detail?: string;
  scorerId?: string; // goal entries only, once assigned via SET_GOAL_PLAYERS
  assistId?: string;
  /**
   * Goal entries only: the goal had no assist by definition — a Callahan, caught
   * in the endzone off the opposition's throw. It is what tells an unrecorded
   * assist apart from one that never existed, so the report's "unassigned" line
   * doesn't count it (see `playerStatLines`). Mutually exclusive with `assistId`.
   */
  callahan?: boolean;
  /**
   * Goal entries only: how long the point took, from pull thrown to goal — the
   * same number as the point's `PointRecord.durationSeconds`, kept here so the
   * log can print it without matching entries up to points. Undefined when the
   * point had no recorded start, so the log says nothing rather than "0s".
   */
  pointSeconds?: number;
  /**
   * Goal entries only: the score once this goal counted, for the log's Score
   * column. Kept on the entry rather than recounted from the log, because a goal
   * undone after something else was logged stays in the log beside its
   * correction, and a running count would be off by it from there on. Games
   * logged before this existed carry it in `detail` as "2-1" instead — see
   * `goalScore`.
   */
  score?: Record<TeamId, number>;
  /** Goal entries only: scored by the team that pulled — shown as "Goal (break)". */
  isBreak?: boolean;
  /** Turnover entries only: the attacker who lost the disc (team = attacking team). */
  turnoverId?: string;
  /** Turnover entries only: the defender who forced it, from the other team. */
  defenseId?: string;
  /** `call` and `callResolved` entries: which infraction was called (team = caller). */
  callKind?: CallKind;
  /** `callResolved` entries only. */
  resolution?: CallResolution;
  /**
   * How long the thing that stopped play took, in seconds: `callResolved` and
   * `stoppageResolved` carry the discussion/stoppage timer, `sotgEnd`/`pauseEnd`
   * carry how long the clock was stopped (`pauseElapsedSeconds`), and `latePull`
   * carries how long the pull clock ran before the disc was actually thrown.
   */
  resolutionSeconds?: number;
  /** `stoppage` and `stoppageResolved` entries only. */
  stoppageKind?: StoppageKind;
  /**
   * `stoppage` entries for an injury: the players named, kept structured next to
   * the `detail` label they render as — `detail` is what the log and the report
   * print, this is what the log editor prefills from and re-derives it from.
   */
  stoppagePlayers?: StoppagePlayer[];
}

/**
 * One change the log editor can make to an entry (EDIT_LOG_ENTRY) — the same
 * questions the app asked when it recorded the event, asked again. Every one of
 * them is attribution: an edit never touches the score, the clock or possession,
 * which is what keeps the log editable without re-opening every game rule.
 *
 * `undefined` clears an answer, exactly as it does in the recording actions.
 */
export type LogEdit =
  | { kind: 'goalPlayers'; scorerId?: string; assistId?: string; callahan?: boolean }
  | { kind: 'turnoverPlayers'; turnoverId?: string; defenseId?: string }
  /** The team of a travel, a call, a technical stoppage or an SOTG/manual pause. */
  | { kind: 'team'; team?: TeamId }
  /** A resolved call: who called it and how it ended, the two questions that row answers. */
  | { kind: 'callResolution'; team?: TeamId; resolution: CallResolution }
  | { kind: 'injury'; team?: TeamId; players?: StoppagePlayer[] }
  | { kind: 'note'; text: string };

/**
 * A call that has been made but not yet resolved. While one is open the game
 * screen shows the three resolution buttons above the clocks, and no second call
 * can be started — the volunteer has one thing to answer.
 */
export interface PendingCall {
  kind: CallKind;
  /** Undefined when the call was logged in `statsMode: 'none'` — see StatsMode. */
  team?: TeamId;
  /**
   * How long the discussion has been going. Ticked every TICK except while play is
   * halted (`playHalted`: an open stoppage, or a stopped clock) — a stoppage or an
   * SOTG pause interrupts the discussion, so the time it eats is not the players'.
   * This is both what the secondary clock shows and what CALL_RESOLVED logs.
   */
  elapsedSeconds: number;
}

/**
 * A stoppage that has been logged but not yet resolved. While one is open the
 * game screen shows the "Play can resume" button above the clocks, and no second
 * stoppage can be logged — same one-open-question shape as PendingCall.
 *
 * It can be raised at any point of a game in progress, and everything else waits
 * for it: the pull clock, a running timeout, the half-time break and an open
 * call's discussion timer all freeze until it resolves and then pick up exactly
 * where they left off (see `playHalted` in the reducer).
 *
 * Left unresolved for two minutes, the game clock auto-stops (see TICK in the
 * reducer), same as an SOTG pause — at that point the "Resume game" action row
 * button takes over from the small "Play can resume" button, and resuming also
 * resolves the stoppage.
 */
export interface PendingStoppage {
  kind: StoppageKind;
  /**
   * Set for `technical` (the team responsible). For `injury` it is derived: the
   * sole team across every name in `players` plus the generic, no-player team
   * `STOPPAGE.team` can also carry for injury (the `game`-mode team-only picker,
   * or the untracked side of `team` mode's hybrid picker) — undefined once more
   * than one of those is involved at once.
   */
  team?: TeamId;
  /** `injury` only — every named player, each with their own team since an injury can involve people from both sides at once. A technical stoppage is never attributed to a player. */
  players?: StoppagePlayer[];
  /**
   * Seconds since the stoppage was logged, incremented every TICK regardless of
   * whether the game clock itself is running — so the resolution duration keeps
   * counting even after `clockStopped` freezes `gameSeconds`.
   */
  elapsedSeconds: number;
  /**
   * True once the game clock is stopped over this stoppage: after two minutes
   * unresolved, or because the game was left for the report (END_GAME).
   */
  clockStopped: boolean;
}

/**
 * A player who took the field for a point. `sub: true` marks someone who came on
 * once the point was already running — a swap after an injury, which is the case
 * the flag exists for; `off: true` marks the other half of that swap, someone who
 * left the field before the point ended.
 *
 * Both are about *when*, never about *whether*: a player who came off still played
 * the point and still counts in every stat. The flag exists so the player pickers can
 * stop offering someone who is no longer out there — an injured player who has been
 * replaced cannot go on to score the point.
 */
export interface LinePlayer {
  playerId: string;
  sub?: true;
  off?: true;
}

/** A line pre-registered for the next point while this one is still being played (SET_NEXT_LINE). */
export interface PendingLine {
  playerIds: string[];
  /** The predefined line this came from, when one was loaded rather than hand-picked. */
  name: string | null;
}

/**
 * One unbroken possession inside a point, and the passes completed during it.
 *
 * A point is a list of these: one for the team that received the pull, and a new
 * one at every turnover — so a point nobody turned over is a single run. That is
 * what makes "passes per possession" one rule rather than a rule plus a special
 * case for the clean point, and it is why the runs are stored rather than a
 * per-team total: the total is a sum away, but the individual possessions cannot
 * be recovered from one.
 *
 * A team the game does not follow still gets its runs, at 0 passes unless the
 * volunteer chose to tap theirs too — they are a true record of who held the disc,
 * and `passesFor` returning null (no pass ever recorded for that team) is what
 * stops those zeroes being read as a figure about them.
 */
export interface PassRun {
  team: TeamId;
  passes: number;
}

export interface PointRecord {
  scoredBy: TeamId;
  offense: TeamId; // team that received the pull for this point
  isBreak: boolean; // defense scored
  durationSeconds: number; // from pull thrown to goal
  half: 1 | 2;
  scorerId?: string;
  assistId?: string;
  /** No assist by definition — see `LogEntry.callahan`, which this mirrors. */
  callahan?: boolean;
  /** Turnovers by either team during this point — 0 makes a hold "clean", 1 makes a break "clean" (see teamStats in stats.ts). */
  turnovers: number;
  /**
   * This point's possessions in order, each with the passes thrown in it — see
   * `PassRun`. Absent when the game counts no passes, for the same reason
   * `possessionSeconds` below is: an empty list on a point that never counted them
   * is indistinguishable from a point in which nobody held the disc.
   *
   * It is what the report's per-possession average is computed over. It replaced a
   * per-team total (`passes`) that nothing ever read — a stored game from that
   * build still carries the old key, which is why such a game shows a lifetime
   * total but no average: the possessions it averages over were never recorded.
   */
  passRuns?: PassRun[];
  /**
   * Seconds each team held the disc during this point. Sums to at most
   * `durationSeconds` — halted play (calls, timeouts, stoppages) is credited to
   * neither team, mirroring how the point clock behaves. Absent for points
   * recorded before this was tracked, and in statsMode 'none'.
   */
  possessionSeconds?: Record<TeamId, number>;
  /**
   * Seconds the disc was actually live during this point — `durationSeconds` less
   * every stretch in which play was stopped: a timeout, an open call, a stoppage,
   * a pause. Nothing reads it at the moment: it fed the report's average hold and
   * break times, which were taken out, and is still recorded so a stored game keeps
   * the playing time of each point should a figure need it again.
   *
   * Where `possessionSeconds` is also recorded the two agree by construction — the
   * disc is live for exactly the ticks one team or the other is credited with, so
   * this equals their sum. Unlike that field it is recorded in every game: it
   * needs no `possessionTeam` to attribute to.
   *
   * Absent for points recorded before it was tracked.
   */
  aliveSeconds?: number;
  /**
   * Everyone who took the field for the tracked team this point, subs flagged.
   * Absent — rather than empty — when nothing was registered, which is what lets
   * the report say how many points went unrecorded instead of claiming nobody
   * played them. The team is not stored: line tracking follows `trackedTeam`,
   * which is fixed for the game.
   */
  line?: LinePlayer[];
  /** The predefined line that was in force, when one was loaded by name. */
  lineName?: string;
}

/**
 * Snapshot pushed before each goal so undo restores everything, ratio included.
 *
 * `points` is deliberately NOT stored: a goal appends exactly one PointRecord, so
 * undo reconstructs the list by dropping the last entry. Storing it here instead
 * would serialize a full copy of the point list per snapshot, making the persisted
 * payload grow quadratically over a game.
 */
export interface GoalSnapshot {
  scores: Record<TeamId, number>;
  ratio: Gender | null;
  nextRatio: Gender | null;
  pullingTeam: TeamId;
  offenseTeam: TeamId;
  possessionTeam: TeamId | null;
  pointTurnovers: number;
  passRuns: PassRun[];
  possessionSeconds: Record<TeamId, number>;
  aliveSeconds: number;
  status: GameStatus;
  half: 1 | 2;
  pointStartSeconds: number | null;
  cappedTarget: number | null;
  halfCappedTarget: number | null;
  halftimePlayed: boolean;
  halfAnnounced: boolean;
  gameAnnounced: boolean;
  waterBreaksTaken: number[];
  line: string[];
  pointLine: LinePlayer[];
  nextLine: PendingLine | null;
  lineName: string | null;
}

export interface GameState {
  /**
   * Identity of this game, minted once by `createInitialState` and carried for the
   * whole of it (an undo, a reload, a trip through the report all keep it). It is
   * what lets the archive of past games recognise the game it already stored and
   * overwrite that record rather than filing a second copy of the same afternoon —
   * see the app's `gameHistory.ts`. BACK_TO_CONFIG builds a fresh state, so the next
   * game is a different game by construction.
   */
  id: string;
  phase: 'config' | 'game' | 'report';
  config: GameConfig;
  status: GameStatus;
  /**
   * Status to come back to when the clock restarts, set while `status` is 'paused'
   * (SOTG, the manual pause button, or a stoppage that ran past two minutes).
   * Kept separate from `statusBeforeTimeout` because a pause can now happen
   * *during* a timeout or half-time, and each has to remember its own way back.
   */
  statusBeforePause: GameStatus | null;
  /** Status to come back to when a timeout ends — 'awaitingPull' or 'live' (see TIMEOUT_END). */
  statusBeforeTimeout: GameStatus | null;
  /** True while the open pause was started silently (the clock button, not the SOTG record-event entry) — decides the wording used when it closes. */
  pauseSilent: boolean;
  /** Team that called the open SOTG pause, when `statsTrackingEnabled` asked — carried from `sotgStart` to `sotgEnd` the same way `pendingStoppage.team` survives to `stoppageResolved`. Null for a silent pause or when tracking is off. */
  pauseTeam: TeamId | null;
  /**
   * How long the clock has been stopped, ticked every TICK while `status` is
   * 'paused' and reset each time a pause begins. Same shape and purpose as
   * `pendingCall.elapsedSeconds` and `pendingStoppage.elapsedSeconds`: it is what
   * `sotgEnd`/`pauseEnd` log as `resolutionSeconds`, so the log says how long play
   * was actually halted. A counter rather than a wall-clock difference so it stays
   * deterministic in tests, like the other two.
   */
  pauseElapsedSeconds: number;
  half: 1 | 2;
  scores: Record<TeamId, number>;
  /** Gender ratio for the point currently being played (mixed only). */
  ratio: Gender | null;
  /** Ratio for the NEXT point; revealed a few seconds after a goal. */
  nextRatio: Gender | null;
  pullingTeam: TeamId; // team throwing the next/current pull
  offenseTeam: TeamId; // team receiving (offense) for the current point
  /**
   * Team holding the disc right now, flipped by every turnover. Distinct from
   * `offenseTeam`, which is fixed for the whole point (it decides hold vs break)
   * — this one tracks live possession and is null whenever the disc is dead.
   */
  possessionTeam: TeamId | null;
  /**
   * Turnovers recorded in the point currently being played, reset by every pull and
   * every goal. Only there to tell an undo of a turnover (long-press on Turn) from a
   * long-press on a point where nothing has been turned over yet — flipping
   * possession then would hand the disc away from the team that received the pull.
   */
  pointTurnovers: number;
  /**
   * The possessions of the point being played, in order — the last entry is the
   * one in progress. Opened by every pull as a single run for the receiving team,
   * extended by every turnover, and written into `PointRecord.passRuns` at GOAL,
   * which consumes it in the same update it appends the point in.
   *
   * Three things fall out of it being a list of possessions rather than the flat
   * per-team pair it replaced. The Pass badge shows the *last* run's count, so it
   * starts again at every turnover and belongs to exactly one team — the one whose
   * colour it carries. `canUndoPass` refuses across a turnover for free, the new
   * run having no passes of its own to take back. And the report's per-possession
   * average has a denominator to count.
   *
   * Empty between points, and for the whole of a game that counts no passes.
   */
  passRuns: PassRun[];
  /**
   * Completed passes by each team over the whole game, net of any undo — the
   * lifetime figure the stats grid and the report's Passes row read. Never reset
   * per point, and, like `turnoversCommitted`, deliberately absent from
   * GoalSnapshot: UNDO_GOAL rewinds the goal, not the passes already thrown
   * earlier in the point it puts you back into.
   *
   * A team this game does not follow is rendered as "—" rather than as a real
   * zero for as long as this stays at 0 for them — see `passesFor`.
   */
  passesCompleted: Record<TeamId, number>;
  /**
   * Seconds each team has held the disc during the point in progress, accumulated
   * in TICK from `possessionTeam`. Reset to 0 at PULL_THROWN alongside
   * `pointTurnovers`, written into the PointRecord at GOAL, and restored by
   * UNDO_GOAL from the GoalSnapshot — exactly like `pointTurnovers`.
   *
   * Only meaningful when `turnoversTracked(config)`: without the Turn button
   * `possessionTeam` never changes hands, and this would credit the entire point
   * to the receiving team.
   */
  possessionSeconds: Record<TeamId, number>;
  /**
   * Seconds the disc has been live during the point in progress, accumulated in
   * TICK. Reset at PULL_THROWN, written into the PointRecord at GOAL and restored
   * by UNDO_GOAL from the GoalSnapshot, exactly like `possessionSeconds` — but
   * counted in every game, not only where turnovers are tracked, since it
   * attributes to nobody. See `PointRecord.aliveSeconds`.
   */
  aliveSeconds: number;
  /**
   * Turnovers committed by each team over the whole game, net of any undo — a
   * long-press on Turn decrements whichever team gets the disc back, exactly
   * mirroring `pointTurnovers`. Unlike that counter this never resets per point:
   * it's what the report's lifetime Turnovers stat reads. Break chances are a
   * separate computation (see `teamStats` in stats.ts) — it needs no entry in
   * GoalSnapshot — UNDO_GOAL only rewinds the goal itself, not the turnovers
   * already played out earlier in the same, still-in-progress point.
   */
  turnoversCommitted: Record<TeamId, number>;
  gameSeconds: number; // elapsed game clock
  /**
   * Epoch ms of real time every per-second counter has been accounted up to — the
   * wall-clock instant the last applied second ended. A `TICK` carrying `now` runs
   * one second of game logic for each whole second between this and `now`, so the
   * clocks follow real time however irregularly the heartbeat fires (a backgrounded
   * tab, a locked phone, a reload). Set by START_GAME; null before it.
   */
  clockAnchorMs: number | null;
  /** Epoch ms of the scheduled kickoff, while status is 'awaitingStart'; null otherwise. */
  startingAtMs: number | null;
  pointStartSeconds: number | null; // gameSeconds when the current pull was thrown
  secondary: {
    /**
     * 'pull' and 'waterBreak' count UP (0 → total), 'timeout' and 'halftime' count
     * DOWN to 0. The two that count down auto-resume when they hit 0 (GameContext);
     * a water break never does — reaching `total` only turns the clock amber and
     * says so, and the volunteer ends it when the teams are actually back.
     */
    kind: 'pull' | 'timeout' | 'halftime' | 'waterBreak';
    seconds: number;
    total: number | null;
    /**
     * Timeout only: true when the timeout was called after the pull (disc live), so
     * the WFDF restart sequence applies — it counts down `duration + 15` and blows
     * 1/2/3 at 15/0-remaining before the disc goes live again. A before-pull timeout
     * (false/undefined) just runs the plain duration, then the pull clock restarts.
     */
    afterPull?: boolean;
  } | null;
  /**
   * True once the one-minute-to-scheduled-start whistle has fired (or was skipped
   * because the kickoff was already under a minute away at START_GAME), so it is
   * blown at most once.
   */
  startWarned: boolean;
  timeoutsUsed: Record<TeamId, { half1: number; half2: number }>;
  timeoutTeam: TeamId | null;
  cappedTarget: number | null; // target score after end-game cap applied
  halfCappedTarget: number | null;
  timeCapReached: boolean;
  halfTimeCapReached: boolean;
  halftimePlayed: boolean;
  /**
   * The one-time "half at N" call-out has already been made. Both teams can reach
   * one short of the half target, so without this it would be shouted twice. It is
   * also what puts the half target on screen: the chip appears when it is announced.
   */
  halfAnnounced: boolean;
  /** The same, for the game target — see `halfAnnounced`. */
  gameAnnounced: boolean;
  /**
   * Configured water-break scores (see WaterBreakConfig.atScores) that have already
   * been used up, so each fires at most once. A manual break consumes every score
   * the game has already reached too — otherwise the automatic one would fire again
   * on the very next goal, right after the teams came back from drinking.
   *
   * Restored by UNDO_GOAL from the GoalSnapshot, like every other goal-driven field.
   */
  waterBreaksTaken: number[];
  /** Open call awaiting an accepted/contested/retracted answer, or null. */
  pendingCall: PendingCall | null;
  /** Open stoppage awaiting resolution, or null. */
  pendingStoppage: PendingStoppage | null;
  points: PointRecord[];
  log: LogEntry[];
  history: GoalSnapshot[]; // undo stack for goals
  nextLogId: number;
  /** Transient hint key for the Assistance Message Bar. */
  assist: string;
  /** Bumped by SHOW_RATIO_SIGNAL so re-tapping the ratio chip re-keys the signal card even while assist is still 'nextRatio'. */
  ratioSignalId: number;
  /**
   * The tracked team's players on the field right now (see LineConfig). Empty
   * until a line is registered, and it never carries across a point: in Ultimate
   * the line changes nearly every point, so a stale one would silently credit the
   * wrong players. GOAL fills it from `nextLine` or leaves it empty.
   */
  line: string[];
  /**
   * Everyone who has appeared in the point in progress, subs flagged — the
   * accumulating record `line` is only the current snapshot of. A player taken off
   * stays here, because "was on the field for this point" is the question a
   * PointRecord answers. Written into the point at GOAL.
   */
  pointLine: LinePlayer[];
  /** The next point's line, registered while this one is still being played. Consumed by GOAL. */
  nextLine: PendingLine | null;
  /** The predefined line `line` came from, when it was loaded by name rather than hand-picked. */
  lineName: string | null;
  /**
   * Players taken off the roster mid-game (REMOVE_PLAYER), kept so that what they
   * already did still carries a name: the log and the report look an id up here when
   * the roster no longer has it (see `findGamePlayer`). No picker ever reads it —
   * removing someone is exactly "stop offering them" — and it does not ride
   * GoalSnapshot, since undoing a goal is not undoing a roster edit.
   */
  removedPlayers: Record<TeamId, PlayerInfo[]>;
}

export type Action =
  /**
   * `startingAtMs` is the scheduled kickoff, absent when there is none. The caller
   * works it out from `config.startingTime`, because an "HH:MM" only means an instant
   * on the phone it was typed on.
   */
  | { type: 'START_GAME'; config: GameConfig; startingAtMs?: number }
  /** Manual "Start game" tap: opens the pull from 'notStarted', or early from 'awaitingStart' before the scheduled kickoff arrives. */
  | { type: 'BEGIN_PLAY' }
  | { type: 'PULL_THROWN' }
  | { type: 'GOAL'; team: TeamId }
  | { type: 'UNDO_GOAL'; team: TeamId }
  | { type: 'REVEAL_NEXT_RATIO' }
  | { type: 'SHOW_RATIO_SIGNAL' }
  | { type: 'TIMEOUT_START'; team: TeamId }
  | { type: 'TIMEOUT_END' }
  | {
      type: 'STOPPAGE';
      kind: StoppageKind;
      /**
       * `technical`: the team responsible. `injury`: a generic, no-player
       * attribution — the `game`-mode team-only picker, or the untracked
       * side of `team` mode's hybrid picker (see PendingStoppage.team).
       */
      team?: TeamId;
      /** `injury` only — every named player hurt, each with their own team. */
      players?: StoppagePlayer[];
    }
  | { type: 'STOPPAGE_RESOLVED' }
  | { type: 'TURNOVER'; turnoverId?: string; defenseId?: string }
  /** Long-press on Turn: hands the disc back to the team that lost it (see UNDO_TURNOVER). */
  | { type: 'UNDO_TURNOVER' }
  /**
   * One completed pass by whoever is holding the disc. Bookkeeping only in the
   * strictest sense the app has: it writes no log entry, fires no call-out and no
   * signal, and touches neither possession nor the clock — two counters and the
   * badge, nothing else.
   */
  | { type: 'PASS' }
  /** Long-press on Pass: takes the last one back (see UNDO_PASS). */
  | { type: 'UNDO_PASS' }
  | { type: 'TRAVEL'; team?: TeamId }
  | { type: 'CALL_MADE'; kind: CallKind; team?: TeamId }
  | { type: 'CALL_RESOLVED'; resolution: CallResolution }
  | { type: 'NOTE'; text: string }
  /**
   * `silent` pauses the clock without the SOTG call-out/signal — the generic pause
   * button covers reasons (technical, weather, prolonged stoppage) that aren't
   * spirit-related. `team` attributes which team called it, asked for only when
   * `statsTrackingEnabled(config)`; the caller (StoppageDialog) never sends it for
   * a silent pause.
   */
  | { type: 'SOTG_TOGGLE'; silent?: boolean; team?: TeamId }
  | { type: 'HALFTIME_END' }
  /** Manual hydration break, from the stoppage dialog — only between points (see canWaterBreak). */
  | { type: 'WATER_BREAK_START' }
  | { type: 'WATER_BREAK_END' }
  /**
   * Name the capped target by hand, from the cap chip — the volunteer answering the
   * one thing the app cannot see for itself, which side of the horn a goal fell on
   * (see capTargetOptions). Refused for anything that isn't currently on offer.
   */
  | { type: 'SET_CAP_TARGET'; which: 'game' | 'half'; target: number }
  /**
   * The heartbeat. With `now` (what GameContext sends) it catches the game up to that
   * wall-clock instant, one second of game logic per whole second since
   * `clockAnchorMs`. Without it, exactly one second — the form the reducer tests fold.
   */
  | { type: 'TICK'; now?: number }
  /**
   * Leaving a game in progress for the report, from the header menu. It stops the
   * clock rather than finishing the game — the report can come back (BACK_TO_GAME)
   * and play can resume from where it was.
   */
  | { type: 'END_GAME' }
  /** "Open report" tap once the game has finished: the only way from 'finished' to phase 'report'. */
  | { type: 'OPEN_REPORT' }
  /** Back out of the report onto the game it was opened on, however it got there. */
  | { type: 'BACK_TO_GAME' }
  | { type: 'BACK_TO_CONFIG' }
  /**
   * Correct the field and the teams' names and colours from the game setup dialog.
   * A team in `load` was picked from the saved teams: its roster replaces the one
   * in play (see `canEditGameInfo` and the reducer for what that costs). The caller
   * gives those players ids of this game's own, never the stored ones.
   */
  | {
      type: 'EDIT_GAME_INFO';
      fieldNumber: string;
      teams: Record<TeamId, TeamConfig>;
      load?: Partial<Record<TeamId, { players: PlayerInfo[]; lines: SavedLine[] }>>;
    }
  /** `id` is minted by the caller (`uid`): the reducer never makes anything up. */
  | { type: 'ADD_PLAYER'; team: TeamId; id: string; number: string; name: string }
  | { type: 'REMOVE_PLAYER'; team: TeamId; id: string }
  /** Mark a roster player MMP/FMP, from the roster editor's gender toggle. */
  | { type: 'SET_PLAYER_GENDER'; team: TeamId; id: string; gender: Gender | null }
  /**
   * Register who is on the field for the point in progress — between points, or as
   * a mid-point substitution (see `canSetLine`). Merges into `pointLine` rather
   * than replacing it: a player taken off still played the point.
   */
  | { type: 'SET_LINE'; playerIds: string[]; lineName?: string | null }
  /** Pre-register the next point's line while this one is being played. Consumed by GOAL. */
  | { type: 'SET_NEXT_LINE'; playerIds: string[]; lineName?: string | null }
  | { type: 'CLEAR_NEXT_LINE' }
  /**
   * Replace the tracked team's predefined lines, when one is named or deleted during
   * a game. The localStorage store (rosterStorage) is written alongside this — the
   * config copy is what the dialog offers, the store is what the next game inherits.
   */
  | { type: 'SET_SAVED_LINES'; lines: SavedLine[] }
  | {
      type: 'SET_GOAL_PLAYERS';
      team: TeamId;
      scorerId: string | null;
      assistId: string | null;
      /** A Callahan has no assist, so this clears `assistId` rather than sitting beside it. */
      callahan?: boolean;
    }
  /**
   * Fix an attribution already in the log, from the log dialog's pencil — any
   * entry, however old (see LogEdit and `logEditKind`). Silent and in place: the
   * row changes, nothing is appended, and no call-out or signal fires, because a
   * correction to the bookkeeping is not an event on the field.
   */
  | { type: 'EDIT_LOG_ENTRY'; id: number; edit: LogEdit }
  /**
   * Remove the newest log entry, from the log dialog's bin — only for the handful
   * of types whose state can be rewound completely (see `canDeleteLogEntry`).
   */
  | { type: 'DELETE_LOG_ENTRY'; id: number };
