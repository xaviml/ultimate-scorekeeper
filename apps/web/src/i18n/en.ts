export const en = {
  appTitle: 'Ultimate Scorekeeper',

  // Config screen
  templateSelectLabel: 'Template',
  templatePredefinedGroup: 'Predefined',
  templateCustomGroup: 'Your templates',
  templateGrassName: 'Grass',
  templateBeachName: 'Beach',
  saveAsTemplateBtn: 'Save template',
  saveTemplateTitle: 'Save template',
  saveTemplateHint:
    'Saves these rules and the statistics settings for reuse — not the teams, coin toss results, players or which team is followed.',
  saveTemplateNamePlaceholder: 'e.g. Summer League',
  saveTemplateNameLabel: 'Template name',
  saveTemplateModeNew: 'New template',
  saveTemplateModeUpdate: 'Update existing',
  saveTemplateReplaces: 'A template called "{name}" already exists — saving will replace it.',
  saveTemplateUpdateBtn: 'Update',
  saveTemplateReplaceBtn: 'Replace',
  btnDeleteTemplate: 'Delete template',
  confirmDeleteTemplateTitle: 'Delete saved template?',
  confirmDeleteTemplate: 'Delete "{name}"? This cannot be undone.',
  fieldTime: 'Time',
  fieldBreak: 'Break',
  fieldDuration: 'Duration',
  unitMin: 'min',
  unitSec: 's',
  stepDown: 'Decrease {label}',
  stepUp: 'Increase {label}',
  endCapNoneShort: 'None',
  endCapCondShort: 'Conditional',
  matchTitle: 'Match',
  startFix: 'Check {section} to start',
  sumPoints: '{n} pts',
  sumCapNone: 'no CAP',
  sumCapCond: 'CAP +{n} if ahead by >{x}',
  sumAt: 'at {n}',
  sumBreak: '{d} break',
  sumNoBreak: 'no break',
  sumOff: 'Off',
  sumNoLimit: 'No limit',
  sumAutoOff: 'Automatic off',
  setupTitle: 'Game setup',
  division: 'Division',
  divisionOpen: 'Open',
  divisionWomen: "Women's",
  divisionMixed: 'Mixed',
  fieldNumber: 'Field',
  teamA: 'Team 1',
  teamB: 'Team 2',
  teamName: 'Team name',
  teamColor: 'Colour',
  addAsNewTeam: 'Add "{name}" as a new team',
  deleteTeamAria: 'Delete saved team {name}',
  clearTeamNameAria: 'Clear {name}',
  confirmDeleteTeamTitle: 'Delete saved team?',
  confirmDeleteTeam:
    'Delete "{name}" and its saved roster from this device? This cannot be undone.',
  btnDeleteTeam: 'Delete team',
  genderRatioTitle: 'Gender ratio',
  ratioAbbaLabel: 'Announce the gender ratio (ABBA)',
  ratioAbbaOnHint:
    'The app calls the ratio for every point, alternating every two points, and shows it on the game screen.',
  ratioAbbaOffHint: "The teams agree on the ratio each point; the app doesn't announce it.",
  coinToss: 'Coin toss results',
  coinTossHelp: 'Flip a disc with the captains, then record the result:',
  startingOffense: 'Team receiving the first pull (offense)',
  startingSide: 'Team starting on the left side',
  startingRatio: 'Starting gender ratio',
  ratioMale: 'Men',
  ratioFemale: 'Women',
  ratioPosition1: '{gender}, first of two',
  ratioPosition2: '{gender}, second of two',
  startingTimeEnabled: 'Game has a scheduled starting time',
  startingTimeLabel: 'Starting time',
  startingTimeInPast: 'Starting time must be later than the current time',
  startsIn: 'Starts in {d}',
  winConditions: 'Win conditions',
  winConditionsEnabled: 'Play to a score or time limit',
  targetScore: 'Score',
  halfScore: 'Score',
  timeLimit: 'Time (minutes)',
  halfTimeLimit: 'TIME (Minutes)',
  endCapLabel: 'CAP',
  endCapNone: 'No CAP — finish the current point',
  endCapPlus: 'CAP +{n}',
  endCapCond:
    'Conditional CAP +{n} (only if the score difference after the current point is > {x})',
  capDiff: 'Required difference',
  halfTimeTitle: 'Half-time',
  halfTimeEnabled: 'Play a half-time',
  halfCapPlus: 'CAP +1',
  timeoutsTitle: 'Timeouts',
  timeoutsEnabled: 'Allow timeouts',
  timeoutsCount: 'Per team',
  timeoutsScope: 'Allowance',
  timeoutsScopeHalf: 'Per half',
  timeoutsScopeGame: 'Per game',
  timeoutLastFive: 'Allow timeouts in the last 5 minutes of the game',
  setupNoTimeoutsLastFive: 'No timeouts in the last 5 minutes of the game.',
  waterBreakTitle: 'Water breaks',
  waterBreakHelp:
    "Hot-weather hydration breaks (WFDF Appendix B4.3): extra stops between points, decided by the tournament officials. They never come out of either team's timeouts. You can also call one by hand during the game, from the raised-hand button.",
  waterBreakEnabled: 'Call water breaks automatically',
  waterBreakScores: 'When the first team reaches',
  startGame: 'Start game',
  teamsRequired: 'Name both teams to start',
  duplicateTeamNames: 'Team names must be different',
  halfScoreInvalid: 'Half-time score must be lower than the target score',
  language: 'Language',
  // The archive of finished games, reached from the setup screen's menu. It is
  // "Match history" rather than "History" because it lists the matches themselves,
  // not what happened inside one (that is the report's "Point by point").
  pastGamesTitle: 'Match history',
  pastGamesEmpty:
    'No games saved yet. A game is saved here once it ends — its final point scored, or ended from the menu.',
  pastGameUnfinished: 'Unfinished',
  pastGameTournament: 'Tournament',
  pastGameShared: 'Shared',
  pastGameWaiting: 'Waiting to be sent',
  pastGameNotSent: 'Not sent',
  deleteGameAria: 'Delete {match} from past games',
  confirmDeleteGameTitle: 'Delete this game?',
  confirmDeleteGame: 'Delete "{match}" from this device? This cannot be undone.',
  confirmDeleteGameTournament: 'It is only removed from this phone, not from the tournament.',
  confirmDeleteGameWaiting: 'What is waiting to be sent is kept until it is.',
  confirmDeleteGameNotSent: 'Some of it was never sent: copy it first if the organizers need it.',
  btnDeleteGame: 'Delete game',
  keptGameContinue: 'Continue',
  keptGameDelete: 'Delete',
  btnBack: 'Back',
  aboutBtn: 'About the app',
  aboutTitle: 'About',
  aboutStoryBold: 'Ultimate Scorekeeper',
  aboutStory: " is designed for scorekeepers who don't necessarily know the sport.",
  aboutStory2:
    ' A persistent assistance bar tells the scorekeeper exactly what to say and which hand signal to use at every stage of the game, so no prior Ultimate experience is needed to run a match.',
  aboutCreditsLabel: 'Credits',
  aboutDesignedByPrefix: 'Designed, developed and maintained by Xavi #29 from ',
  aboutDesignedBySuffix: '.',
  aboutBasedOnPrefix: 'Based on an Android application, ',
  aboutBasedOnMiddle: ', by Kýkhë #00 ',
  aboutBasedOnSuffix: '.',
  aboutQuestion: 'Questions or suggestions? Open an issue on GitHub:',
  aboutVersion: 'Version {version}',

  // Install banner — shown above the config/report screens only, never during
  // an in-progress game (that screen has no vertical room to spare).
  installBannerTitle: 'Install Scorekeeper',
  installBannerBody: 'Add it to your home screen for one-tap access and a full-screen view.',
  installBannerIosBody: 'Tap the Share icon, then "Add to Home Screen".',
  installBannerOpenTitle: 'Scorekeeper is installed',
  installBannerOpenBody: 'Open it from your home screen for the best experience.',
  btnInstall: 'Install',
  dismissBanner: 'Dismiss',

  // Statistics
  statsTitle: 'Statistics',
  statsEnabled: 'Record statistics',
  statsModeLabel: 'Track',
  statsModeTeams: 'Team',
  statsModeTeamsHint:
    'Adds the question "which team?" to every call, travel and stoppage. No roster needed, and nobody is ever named.',
  statsModePlayers: 'Player',
  statsModePlayersHint:
    "Goals, assists, turnovers and injuries can name a player from the roster. Each team's roster is in Teams, above.",
  trackedTeamLabel: 'Players of',
  trackedTeamBoth: 'Both teams',
  trackTurnoversLabel: 'Turnovers',
  trackTurnoversHint:
    'Puts the Turn button on the game screen, and with it the possession bar, the live stats and the turnover figures in the report.',
  trackGoalPlayersLabel: 'Ask who scored',
  trackGoalPlayersHint:
    'Off, a goal is just a goal. On, it asks for the scorer and the assist — you can always fill them in later from the log.',
  trackTurnoverPlayersLabel: 'Ask who turned it over',
  trackTurnoverPlayersHint:
    'Off, Turn just registers the turnover. On, it asks who lost the disc and who forced it — accurate, but a lot of taps in a fast point.',
  trackPassesLabel: 'Passes',
  trackPassesHint:
    'Adds a Pass button next to Turn: one tap per completed pass, hold to take the last one back. It never asks who threw it. The badge counts the possession in progress and is painted in that team\u2019s colour, so it starts again at every turnover. Following one team, the other team\u2019s passes are optional: the report only shows them once you record one.',

  // Line tracking. Only offered where a single roster is followed —
  // see lineTrackingEnabled. MMP/FMP are the WFDF terms and stay English in every
  // dictionary, like the lbl* micro-labels: they are what the abbreviations are.
  linesTitle: 'Lines',
  linesEnabledLabel: 'Track who plays each point',
  linesEnabledHint:
    'Register the line that takes the field for each point, so the report can say who played most, and how their points went. Off, nothing changes.',
  lineSizeLabel: 'Players on the field',
  lineGenderCheckLabel: 'Check the gender split',
  lineGenderCheckNone: "Don't check",
  lineGenderCheckNoneHint:
    "Lines are recorded without looking at the split. Pick this when the game keeps a ratio you can't always field.",
  lineGenderCheckRatio: "Follow the game's ratio",
  lineGenderCheckRatioHint:
    'The split expected of each line follows the ratio the game is played to — {female} FMP and {male} MMP at {size}, swapping with the ratio.',
  lineGenderCheckFixed: 'Fixed split',
  lineGenderCheckFixedHint: 'The same split every point, whatever the game ratio says.',
  lineFixedFemaleLabel: 'FMP on the field',
  lineFixedSplit: '{female} FMP / {male} MMP',
  lineSavedTitle: 'Predefined lines',
  lineOnlyOnField: 'Only the players registered on this point are listed.',
  lineOnlyOnFieldGoal: 'Only the players registered on that point are listed.',
  injurySubTitle: 'Who is coming on?',
  injurySubChangeTitle: 'Who is changing?',
  injurySubHint: '{players} is coming off. Pick whoever replaces them, or skip if nobody does.',
  injurySubNoBench: 'Everyone on the roster is already on the field.',
  injurySubNoMatch:
    "Nobody with a matching MMP/FMP marking is off the field, and a substitution has to keep the line's split.",
  injurySubStaysOn: 'There is nobody to bring on for {players}, so they play on.',
  btnOk: 'OK',
  injurySubOtherHint:
    'The other team is injured, so you may change {count} player. Pick who goes off and who comes on, or skip.',
  injurySubNoChange: 'No change is possible right now.',
  injurySubOffLabel: 'Coming off',
  injurySubOnLabel: 'Coming on',
  injurySubCount: '{off} off · {on} on',
  injurySubSplit: '(off {offFmp} FMP / {offMmp} MMP · on {onFmp} FMP / {onMmp} MMP)',
  injurySubIssueCount: 'A substitution is one for one — that leaves the line a different size.',
  injurySubIssueAllowance: 'This injury allows {count} change.',
  injurySubIssueRatio: 'The markings coming on do not match the ones going off.',
  injurySubSkip: 'No substitution',
  lineAddTitle: 'New line',
  lineEditTitle: 'Edit line',
  lineAddBtn: 'Add a line',
  lineEditSaved: 'Edit {name}',
  lineNameTaken: 'There is already a line with that name.',
  lineMissingPlayers: '{count} no longer on the roster',
  lineSavedEmptySetup:
    'None yet. Name the lines this team plays and they will be one tap away during the game, and here again next time.',
  lineSavedForTeam: 'Saved with {team}',
  genderMmp: 'MMP',
  genderUnmarked: 'No marking',
  genderFmp: 'FMP',
  genderUnset: 'Not set',
  genderToggle: '{name} — gender: {value}',

  // The line dialog, reached from the Roster button and from the between-points prompt.
  lineDialogTitle: 'Line — {team}',
  lineColPoints: 'Pts',
  lineColPointsFull: 'Points played',
  lineColLast: 'Last',
  lineColLastFull:
    'The last 6 points: a bar is a point played (taller is longer), a dot is a point sat out',
  lineColHold: 'Hold',
  lineColHoldFull: 'Offence points held, out of offence points played',
  lineColBreak: 'Brk',
  lineColBreakFull: 'Breaks scored, out of defence points played',
  lineColTurns: 'TO',
  lineColTurnsFull: 'Turnovers this player lost the disc on',
  lineColDefenses: 'D',
  lineColDefensesFull: 'Turnovers this player forced',
  lineSortRest: 'Rested',
  playerSortRest: 'most rested first',
  lineSavedRecord: '{won} of {played} points won',
  lineModeCurrent: 'This point',
  lineModeNext: 'Next point',
  lineCountOf: '{count} of {size}',
  lineCountPlain: '{count} in the line',
  lineUnmarked: '{count} unmarked',
  lineIssueSize: 'That is {count} on the field, not {size}.',
  lineIssueRatio: 'That breaks the split this point asks for ({female} FMP / {male} MMP).',
  lineNoRoster: 'Add players to the roster first — the line is picked from it.',
  linePromptBtn: 'Register line',
  lineNextPending: 'Next point: {count} registered',
  btnLineSaveAnyway: 'Save anyway',
  btnLineConfirmAnyway: 'Tap again to save',
  btnSaveLine: 'Save this line',
  lineSaveNamePrompt: 'Name this line',
  lineSaveNamePlaceholder: 'O1, D1, Zone…',
  lineSavedConfirm: 'Saved as {name}',
  lineDeleteSaved: 'Delete {name}',
  lineLoadSaved: 'Load {name}',

  // Players / rosters
  playersTitle: 'Roster',
  collapseSection: 'Collapse {title}',
  expandSection: 'Expand {title}',
  rosterEmpty: 'No players yet',
  rosterCount: '{n} players',
  rosterCountOne: '1 player',
  rosterSplit: '{female} FMP / {male} MMP',
  rosterUnusedHint:
    "This game won't ask about these players — that needs statistics by player for {team}. The roster is kept with the team either way.",
  rosterUnsavedHint:
    "{team} isn't saved yet. Its roster is kept once the game starts, or save the team now.",
  rosterSaveTeam: 'Save {team}',
  rosterMissingNudge:
    "Recommended: add {team}'s roster in Teams before kickoff. Players can also be added during the game.",
  rosterHelp:
    "You can add players once the game is underway — there's no need to fill in the full roster before kickoff.",
  playerNumber: '#',
  playerName: 'Name',
  addPlayer: 'Add',
  removePlayer: 'Remove',
  confirmRemovePlayerTitle: 'Remove player?',
  confirmRemovePlayer: 'Remove {name} from {team}?',
  confirmRemovePlayerInGame:
    'Anything already recorded for them in this game keeps their name in the log and the report.',
  btnRemovePlayer: 'Remove',
  duplicatePlayer: 'This player is already on the roster',
  close: 'Close',
  noPlayersYet: 'No players added yet.',
  rosterImportBtn: 'Import',
  rosterImportTitle: 'Import roster — {team}',
  rosterImportHint:
    'Paste the roster below, or pick a plain text file in the same format. One player per line: a number and a name, a name on its own, or just a number. Add MMP or FMP at the end of a line to mark that player.',
  rosterImportTextareaLabel: 'Players to import',
  rosterImportPlaceholder: '12 John Doe MMP\n23 FMP\nJohn Doe',
  rosterImportFileBtn: 'Choose file',
  rosterImportFileHint: 'Plain text (.txt) only',
  rosterImportFileError: "That file couldn't be read.",
  rosterImportFileType: 'Only plain text (.txt) files can be imported, in the format above.',
  rosterImportFound: '{count} players found',
  rosterImportNone: 'Nothing recognised yet.',
  rosterImportNoName: 'No name',
  rosterImportSkipped: "{count} lines couldn't be read and were left out",
  rosterImportDuplicates: '{count} already on the roster',
  rosterImportReplace: 'Replace the current roster ({count})',
  rosterImportApply: 'Import {count}',
  assistDialogTitle: 'Who scored for {team}?',
  callahan: 'Callahan',
  goalPromptBtn: 'Scorer {score}',
  goalStepAssist: 'Who threw it?',
  goalStepScorer: 'Who caught it?',
  goalDontKnow: "Don't know",
  goalChangeAssist: 'Change',
  goalSummaryAssist: 'Assist: {name}',
  goalSummaryNoAssist: 'Assist: unknown',
  playerSortAria: 'Sort players by {order}',
  playerSortName: 'name',
  playerSortNumber: 'number',
  stoppageDialogTitle: 'What stopped play?',
  stoppageDialogHint:
    'Injury and technical stoppages keep the game clock running at first. SOTG stops it. Either way, the pull, timeout and call clocks wait until play resumes.',
  stoppageKind_injury: 'Injury',
  stoppageKind_technical: 'Technical',
  injuryDialogTitle: 'Who got injured?',
  injuryDialogHint:
    'Optional — pick everyone hurt, from either team, or skip and just log the injury.',
  injuryOtherTeamToggle: 'Also mark {team} as injured (no player)',
  injuryTeamStoppageTitle: 'Injury — which team?',
  injuryTeamStoppageHint: 'Optional — you can skip the team too.',
  technicalStoppageTitle: 'Technical stoppage — who called it?',
  technicalStoppageHint:
    'Equipment, outside interference, and the like. Optional — you can skip the team too.',
  btnNoTeam: 'No team',
  sotgStoppageTitle: 'SOTG stoppage — who called it?',
  sotgStoppageHint: 'Required to apply the stoppage — cancel to not stop the clock after all.',
  turnoverDialogTitle: 'Turnover',
  turnoverDialogHint: 'Optional — you can skip and just log the turnover.',
  whoTurnedOver: '{team} — who lost the disc? (drop, bad pass, stall)',
  whoDefended: '{team} — who forced it? (block, good defense)',
  btnSave: 'Save',
  assistedBy: 'assist: {name}',
  assistLabel: 'Assist',
  turnoverBy: 'turn: {name}',
  defenseBy: 'D: {name}',

  // Dashboard
  field: 'Field {n}',
  half1: '1st half',
  half2: '2nd half',
  gameClock: 'Game clock',
  timeBeforeGame: 'Time before game',
  pullTimer: 'Pull timer',
  pointClock: 'Point clock',
  btnClockView: 'Switch between the point clock and possession time',
  timeoutTimer: 'Timeout',
  halftimeTimer: 'Half-time',
  waterBreakTimer: 'Water break',
  pauseLabel: 'Paused',
  pullThrown: 'Pull thrown',
  openReport: 'Open report',
  btnPauseGame: 'Pause game',
  btnResumeGame: 'Resume game',
  confirmPauseGame:
    'Only stop the game for a SOTG stoppage, a tournament technical stoppage, a prolonged stoppage, or inclement weather. The clock will stop until you resume.',
  confirmPauseGameTitle: 'Pause game?',
  btnPauseGameConfirm: 'Pause game',
  btnStoppage: 'Stoppage',
  btnTurnover: 'Turn',
  // Accessible name/tooltip for the Turn button, which does two things: tap to
  // record a turnover, hold to take the last one back — the same tap/hold pair the
  // score panels use.
  btnTurnoverHold: 'Turnover — hold to undo',
  // Accessible name/tooltip for the Pass button, which mirrors Turn's tap/hold
  // pair: tap to count a completed pass, hold to take the last one back.
  btnPass: 'Completed pass — hold to undo',
  // Accessible name for the raised-hand button, which is the one action-row
  // control with no visible micro-label: "Stop" read as a command rather than a
  // question, and neither "Stoppage" nor "SOTG" covers what the other opens.
  btnStoppageSotg: 'Stoppage or SOTG',
  btnSotg: 'SOTG',
  btnEndHalftime: 'End half-time',
  btnEndWaterBreak: 'End water break',
  btnWaterBreak: 'Water break',
  waterBreakHint:
    'A hydration break between points. It costs neither team a timeout, and it lasts until you end it.',
  btnSettings: 'Settings',
  btnLog: 'Log',

  // Action-row micro-labels: rendered uppercase under the glyph in portrait and
  // beside it in landscape, so they have to stay short enough for a 60px button
  // (~7 characters at 9px). Deliberately English in every dictionary — Ultimate
  // vocabulary is English on Spanish and Catalan fields too, and it keeps the
  // widths identical across languages.
  lblStoppage: 'Stoppage',
  lblTurn: 'Turn',
  lblPass: 'Pass',
  lblCall: 'Call',
  lblLog: 'Log',

  // The live-stats pager in the reserved action-row slot (see StatsSlot). The
  // slot* labels render at 9px in a 366px row, so they have to stay terse in
  // every language — shorten the term rather than letting it wrap.
  slotStatsLabel: 'Live statistics',
  slotHolds: 'Holds',
  slotBreaks: 'Breaks',
  slotBreakCh: 'Brk ch.',
  slotTurns: 'Turns',
  slotPasses: 'Passes',
  slotThisPoint: 'This point · {n} turns',
  slotAvgHold: 'avg {time}',
  slotPagePossession: 'Possession by point',
  slotPageTeam: 'Team figures',
  slotPagePace: 'Pace of this point',
  slotPrev: 'Previous statistic',
  slotNext: 'Next statistic',

  btnEndGame: 'End game',
  btnEndTimeout: 'End timeout',

  // The header menu. It holds the one way off this screen (which of the three it
  // is depends on the game's status) plus the two things that are only readable
  // from here: the setup the game is being played under, and the walkthrough,
  // which until now was reachable only before kickoff.
  menuTitle: 'Menu',
  menuNewGame: 'Start new game',
  menuGameSetup: 'Game setup',
  teamNameRequired: 'Both teams need a name',
  btnSaveChanges: 'Save changes',
  setupTeamLoadNote:
    'Saving loads the {team} roster. The current players keep their names on everything already recorded.',
  setupTeamNewNote: '"{team}" will be saved as a new team.',
  menuGuide: "Beginner's guide",
  // The report on the game so far, readable mid-game — see ReportScreen's `live`.
  menuReport: 'Report so far',
  // The two rows the Roster action button used to hold behind a chooser, before
  // the Pass button took its place on the row. Line only appears with line
  // tracking on, and never without Roster above it.
  menuRoster: 'Roster',
  menuLine: 'Line',
  btnBackToGame: 'Back to the game',
  reportPageTitle: 'Report',

  // Read-only view of state.config. Most labels are shared with the setup form —
  // only the values it has to write out as sentences live here.
  setupScheduled: 'Scheduled',
  setupStarted: 'Started',
  // The setup form's own labels carry "(seconds)" because its inputs are typed in
  // seconds. Here the value writes its own unit (1' 15''), so the label doesn't.
  setupBreak: 'Break',
  setupDuration: 'Duration',
  setupNoCap: 'No CAP',
  setupNoTimeouts: 'No timeouts in this game.',
  setupNoHalf: 'No half-time in this game.',
  setupNoWin: 'No score limit or time cap — end the game from the menu when you are done.',
  setupSidesNote: 'The teams swap ends after every point, and again at half-time.',
  setupCapInForce: 'A cap has already been applied — the game is now to {n}.',
  confirmEndGame: 'End the game now and open the report?',
  confirmEndGameTitle: 'End game?',
  confirmLeaveGame: 'You will go back to game setup. The current score and clock will be lost.',
  confirmLeaveGameTitle: 'Leave the game?',
  btnLeaveGameConfirm: 'Leave',
  crashTitle: 'Something went wrong',
  crashMessage: "The app ran into a problem and this page can't be shown. Reload to try again.",
  crashGameKept:
    'Your game is saved. Reloading takes you back to it: check that the last thing you recorded is there.',
  crashAgain: 'If this page keeps coming back, open the app without this game.',
  btnReload: 'Reload',
  btnOpenWithoutGame: 'Open without this game',
  btnGoToSetup: 'Go to game setup',
  crashLeaveTournament:
    'You will go back to game setup. The game stays on this phone, with whatever is still to be sent. If it has not finished, open its scorekeeper link to go on with it.',
  crashLeaveFiled: 'You will go back to game setup. The game stays in match history.',
  btnCancel: 'Cancel',
  btnConfirm: 'End game',
  btnDone: 'Done',
  timeoutsLeft: '{n} timeouts left',
  currentRatio: 'Ratio: {gender}',
  pullChip: 'Pull: {team} ({side})',
  // Short, glanceable cap indicators. The `Range` wording is the horn's own moment:
  // the point in progress will settle the target on one of two numbers, and naming
  // both beats telling the volunteer to wait for one the game may already have
  // decided (see capTargetOptions).
  halfCapChip: 'Half at {n}',
  gameCapChip: 'Game at {n}',
  halfCapChipRange: 'Half at {a} or {b}',
  gameCapChipRange: 'Game at {a} or {b}',
  // The game chip's own wording once isUniversePoint is true — it replaces "Game at
  // {n}" outright rather than stacking a second badge with the same number. No Range
  // counterpart: universe point can't coincide with an unresolved cap range (see the
  // comment on CapChip in GameScreen.tsx).
  universePointChip: 'Universe point at {n}',
  capTargetTitleHalf: 'Where does the half end?',
  capTargetTitleGame: 'Where does the game end?',
  capTargetHint:
    'The point being played when the horn sounded decides this. Set it yourself if the goal was scored before the horn.',
  capTargetOption: 'At {n}',
  sideLeft: 'Left',
  sideRight: 'Right',

  // Calls — the dialog behind the shout-bubble button. Everything in it is one
  // answer to one question ("what was called?"), which is why travel belongs here
  // and turnovers, stoppages and notes do not.
  callDialogTitle: 'What was called?',
  callDialogHint: 'Recording a call does not change the score or the clock.',
  btnTravel: 'Travel',
  btnNote: 'Event',
  callKind_foul: 'Foul',
  callKind_stallOut: 'Stall out',
  callKind_pick: 'Pick',
  callKind_discDown: 'Disc down',
  callKind_out: 'Out',
  callKind_offside: 'Off-side',
  callKind_generic: 'Call',
  callTeamTitle: '{kind} — who called it?',
  callTeamHint: 'Then answer how it ended with the buttons that appear above the clocks.',
  travelTeamTitle: 'Travel — who called it?',
  travelTeamHint: 'Recorded as soon as you pick a team — no follow-up needed.',
  callResolution_accepted: 'Accepted',
  callResolution_contested: 'Contested',
  callResolution_retracted: 'Retracted',
  callResolvedIn: 'resolved in {n}s',
  callBlockedPending: 'Resolve the call in progress first.',
  callBlockedPull: 'Calls need the pull thrown first.',
  stoppagePending: '{kind} — play has not resumed yet.',
  btnStoppageResolved: 'Play can resume',
  noteTitle: 'Event',
  noteHint: 'Anything worth remembering — a huge layout, a dragon flying over the field...',
  notePlaceholder: 'What happened?',

  // Hand-signal dialog (floats over the score panels) — the official WFDF signal to make
  handSignal: 'Hand signal',
  signal_goal: 'Goal',
  signal_timeout: 'Time-out',
  signal_stoppageInjury: 'Injury stoppage',
  signal_stoppageTechnical: 'Technical stoppage',
  signal_sotg: 'Spirit stoppage',
  signal_ratioMale: 'Ratio: Men',
  signal_ratioFemale: 'Ratio: Women',
  // One caption per blast count — the badge on the picture says how many, and the
  // caption doubles as the image's alt text, so it has to say it too.
  signal_whistle1: 'Single whistle',
  signal_whistle2: 'Double whistle',
  signal_whistle3: 'Triple whistle',
  signal_universePoint: 'Universe point',
  signal_travel: 'Travel',
  signal_foul: 'Foul',
  // WFDF has no dedicated stall-out pictogram; the timing signal is the closest fit.
  signal_stallOut: 'Stall out',
  signal_pick: 'Pick',
  signal_discDown: 'Disc down',
  signal_out: 'Out',
  signal_offside: 'Off-side',
  signal_call: 'Play stopped',
  signal_accepted: 'Uncontested',
  signal_contested: 'Contested',
  signal_retracted: 'Retracted',

  // Call-outs (green) — the exact words to shout, shown briefly with the signal
  say_startSoon: '"One minute to start!"',
  say_gameOn: '"Game on!"',
  say_secondHalf: '"Second half — game on!"',
  say_score: '"{a} {as}, {b} {bs}!"',
  say_halfAt: '"{a} {as}, {b} {bs} — half at {halfN}!"',
  say_gameAt: '"{a} {as}, {b} {bs} — game at {n}!"',
  say_ratio: '"{gender}"',
  say_scoreCorrection: '"Score correction — {a} {as}, {b} {bs}!"',
  say_discIn: '"Disc in!"',
  say_timeout: '"Timeout, {team}!"',
  say_timeIn: '"Time in — pull clock restarts!"',
  say_playRestart: '"Play on — disc live!"',
  say_injury: '"Injury — stop play!"',
  say_technicalStoppage: '"Technical stoppage!"',
  say_spirit: '"Spirit stoppage!"',
  say_halftime: '"Half-time! {halfTeam} pulls from the {halfSide}!"',
  say_waterBreak: '"{a} {as}, {b} {bs} — water break!"',
  say_waterBreakDue: '"Water break over — both teams back to the line!"',
  say_waterBreakOver: '"Time in — pull clock restarts!"',
  say_timeCap: '"Time cap — game to {n}!"',
  say_timeCapFinish: '"Time! Finish this point — the game ends after it!"',
  say_timeCapPending: '"Time cap — finish this point!"',
  say_halfCap: '"Half cap — half at {halfN}!"',
  say_halfCapNone: '"Half-time after this point!"',
  say_halfCapPending: '"Half cap — finish this point!"',
  say_gameOver: '"Game over — {a} {as}, {b} {bs}!"',
  say_universePoint: '"{a} {as}, {b} {bs} — Universe point!"',
  say_travel: '"Travel!"',
  say_callFoul: '"Foul — {team}!"',
  say_callStallOut: '"Stall out — {team}!"',
  say_callPick: '"Pick — {team}!"',
  say_callDiscDown: '"Disc down — {team}!"',
  say_callOut: '"Out — {team}!"',
  say_callOffside: '"Off-side — {team}!"',
  say_callGeneric: '"Call by {team} — play stopped!"',
  // Same call-outs, minus the attribution, for a call logged without a team
  // (Track game activity off) — "Foul!" reads far better than "Foul — No team!".
  say_callFoulNoTeam: '"Foul!"',
  say_callStallOutNoTeam: '"Stall out!"',
  say_callPickNoTeam: '"Pick!"',
  say_callDiscDownNoTeam: '"Disc down!"',
  say_callOutNoTeam: '"Out!"',
  say_callOffsideNoTeam: '"Off-side!"',
  say_callGenericNoTeam: '"Call — play stopped!"',
  say_resolutionAccepted: '"Uncontested — play on!"',
  say_resolutionContested: '"Contested — disc back to the thrower!"',
  say_resolutionRetracted: '"Retracted — play on!"',

  // Status line (amber) — what is happening now and what to do about it
  now_setup: 'Press "Start game" when the teams are ready to open the pull.',
  now_awaitingStart:
    'Waiting for the scheduled kickoff. Play unlocks automatically once it arrives, or press "Start game" to begin early.',
  now_awaitingPull: 'Teams are lining up. Press "Pull thrown" the moment the disc is thrown.',
  now_discInPlay: "Disc in play. Tap a team's panel when they score in the opposite end zone.",
  // Same two lines with the tail that says the target is editable — shown for as long
  // as a capped target is still in doubt, which is the only window the tap does
  // anything in (see capTargetOptions).
  now_awaitingPullCap:
    'Teams are lining up. Press "Pull thrown" the moment the disc is thrown. Tap the target above if the goal beat the horn.',
  now_discInPlayCap:
    "Disc in play. Tap a team's panel when they score in the opposite end zone. Tap the target above if the goal beat the horn.",
  // Same again, with the reminder to keep making the gender-ratio signal while a
  // mixed ratio is in play — the picture stays on screen for this (see SignalCard),
  // but the volunteer is the one who has to keep making it with their hands.
  now_awaitingPullRatio:
    'Teams are lining up. Press "Pull thrown" the moment the disc is thrown. Hold the signal until you\'re sure the lines are set correctly.',
  now_awaitingPullCapRatio:
    'Teams are lining up. Press "Pull thrown" when the disc is thrown. Tap the target above if the goal beat the horn. Keep signalling until the lines are set.',
  now_timeout: 'Timeout running. It ends on its own, or press "End timeout".',
  now_toReady30: 'Timeout ending — 30 seconds until the offence must be set. One whistle at 30.',
  now_toReady15: '15 seconds until the offence must be set. Two whistles when the time is up.',
  now_toReady0: 'Offence should be set — three whistles and the disc goes live.',
  now_halftime:
    'Half-time break — {halfTeam} pulls from the {halfSide} to start the second half. Resumes automatically when the clock runs out, or press "End half-time" if both teams are ready sooner.',
  now_halftimeWarn:
    'One minute until the second half — {halfTeam} pulls from the {halfSide}. One whistle — teams should be getting ready.',
  now_waterBreak:
    'Water break — the game clock keeps running. Press "End water break" once both teams are back at the line; the app tells you when the time is up.',
  now_waterBreakDue:
    'The water break time is up — send both teams back to the line and press "End water break".',
  now_stoppagePending:
    '{kind} stoppage. The pull, timeout and call clocks are on hold — press "Play can resume" above the clock the moment play can go on.',
  now_callPending:
    '{kind} called by {team}. Play is stopped and the score is locked — tap "Accepted", "Contested" or "Retracted" above the clock once the players have decided.',
  now_callPendingNoTeam:
    '{kind} called. Play is stopped and the score is locked — tap "Accepted", "Contested" or "Retracted" above the clock once the players have decided.',
  now_callWaitCaptains:
    '{kind} called by {team} — 15 seconds in. Captains should step in to help resolve it.',
  now_callWaitCaptainsNoTeam:
    '{kind} called — 15 seconds in. Captains should step in to help resolve it.',
  now_callWait:
    'Still unresolved after 45 seconds — three whistles now, and three more at 60. Play should be treated as contested. Resolve it above the clock as soon as the players have decided.',
  now_callWaitLong:
    'Still unresolved after 60 seconds — six whistles so far. Repeat the call if play has not restarted. Resolve it above the clock as soon as the players have decided.',
  now_paused: 'Spirit stoppage. Clock paused — press "Resume game" to continue.',
  now_pauseManual: 'Game paused. Clock stopped — press "Resume game" to continue.',
  now_stoppageClockStopped:
    'Game stopped: the stoppage has lasted more than 2 minutes. Press "Resume game" once play can resume.',
  now_finished: 'Game finished.',
  now_pull45: 'Single whistle — 45 seconds. Teams should be getting ready.',
  now_pull60: 'Double whistle — 60 seconds. Teams must signal readiness.',
  now_pull75: 'Triple whistle — 75 seconds. The pull MUST be thrown now.',
  now_universePoint: 'Universe point — {a} {as}, {b} {bs}. The next goal wins the game!',

  assist_blocked_gameNotStarted: 'The game has not started yet.',
  assist_blocked_pullNotThrown: 'Press "Pull thrown" first — the disc is not in play.',
  assist_blocked_gamePaused: 'Score locked while the game is paused.',
  assist_blocked_timeoutActive: 'Not available during a timeout.',
  assist_blocked_halftimeActive: 'Not available during half-time.',
  assist_blocked_waterBreakActive: 'Not available during a water break.',
  assist_blocked_waterBreakNotNow:
    'A water break can only be called between points — after a goal, before the pull is thrown.',
  assist_blocked_minScoreZero: 'The score cannot go below 0.',
  assist_blocked_notLastScorer: 'Only the most recent goal can be undone (long-press that team).',
  assist_blocked_gameFinished: 'The game is finished.',
  assist_blocked_nothingToUndo: 'There is no goal to undo yet.',
  assist_blocked_callPending: 'Resolve the pending call first.',
  assist_blocked_stoppageInProgress:
    'A stoppage is already in progress — resolve that one before calling another.',
  assist_blocked_timeoutLastFive: 'Timeouts are not allowed in the last 5 minutes.',
  assist_blocked_timeoutNoneLeft: 'No timeouts left for this team.',
  assist_blocked_timeoutNotNow: 'Timeouts can only be called during play.',
  assist_blocked_noTurnoverToUndo: 'No turnover to undo in this point.',
  assist_blocked_noPassToUndo: 'No pass to undo in this point.',
  assist_blocked_lineNotTracked: 'Line tracking is off for this game.',
  assist_blocked_lineNextNotNow:
    'The next line can only be registered while a point is being played.',

  // Report
  reportStarted: 'Started: {time}',
  reportFinished: 'Finished: {time}',
  reportDuration: 'Duration: {duration}',
  timeInPlace: '{time}, {place} time',
  finalScore: 'Final score',
  statHolds: 'Holds',
  statClean: 'Clean',
  statTurnovers: 'Turnovers',
  // The one team row that can be a number on one side and "—" on the other: a
  // game following a single team shows the other side "—" until one of theirs is recorded.
  statPasses: 'Passes',
  // Directly under the total. "per possession" rather than "per turn" because
  // possession is this app's word for a stretch of holding the disc — Turn is the
  // button that ends one — and a point nobody turned over is one possession, which
  // is what makes this a single rule rather than a rule with a special case.
  statPassesPerPossession: 'Per possession',
  statBreaks: 'Breaks',
  statTimeouts: 'Timeouts',
  statPossessionsScored: 'Possessions scored',
  reportTeamsTitle: 'Teams',
  playerStatsTeamLabel: 'Team',
  playerStatsViewLabel: 'Figures',
  playerStatsTitle: 'Player stats',
  filterAllTeams: 'All',
  colPlayer: 'Player',
  colGoals: 'Goals',
  colAssists: 'Assists',
  colTotal: 'Total',
  unassignedPlayers: 'Not recorded',
  // The player table's three views, offered as pills only when line tracking is on
  // (with it off there is one view's worth of data). Column headers have to fit a
  // phone-width table, so they are abbreviations with the full wording on `title`.
  viewScoring: 'Scoring',
  viewPlaying: 'Playing',
  viewPossession: 'Possession',
  colPointsPlayed: 'Pts',
  colPointsPlayedFull: 'Points played',
  colOPoints: 'O',
  colOPointsFull: 'Points on offence',
  colDPoints: 'D',
  colDPointsFull: 'Points on defence',
  colWon: 'Won',
  colWonFull: 'Points won while on the field',
  colLost: 'Lost',
  colLostFull: 'Points lost while on the field',
  colHolds: 'Holds',
  colBreaks: 'Breaks',
  colTurns: 'Turns',
  colTurnsFull: 'Turnovers this player lost the disc on',
  colDefenses: 'D',
  colDefensesFull: 'Turnovers this player forced — blocks, and marks that ran the stall out',
  reportFooterCredit: 'This game was tracked with:',
  // "Point by point" in the report — see state/pointsModel.ts.
  pointsTitle: 'Point by point',
  pointsColLine: 'Line',
  pointsColOHeld: 'O held',
  pointsColDBroken: 'D broken',
  pointHold: 'Hold',
  pointBreak: 'Break',
  pointNotFinished: 'Not finished',
  pointInPlay: '{d} in play',
  pointTurns: '{n} turns',
  pointTurnsOne: '1 turn',
  pointNoTurns: 'No turns',
  pointPasses: '{n} passes',
  pointPassesOne: '1 pass',
  pointTeamPasses: '{passes} by {team}',
  pointLineName: 'Line {name}',
  pointPull: 'Pull to {team}',
  pointOpen: 'in possession',
  pointFlagSotg: 'SOTG',
  // Opens every log entry as it was recorded, with its own copy button (see
  // FullLogDialog) — point by point tells the game, this is the record.
  pointsOpenAll: 'Open all points',
  pointsFoldAll: 'Fold all points',
  btnFullLog: 'Logs',
  fullLogTitle: 'Logs',
  colClock: 'Clock',
  colScore: 'Score',
  colEvent: 'Event',
  colTeam: 'Team',
  colDetail: 'Detail',
  // The log's actions column: a pencil on every row whose attribution can still be
  // fixed, a bin on the newest row when it is one that can be taken back.
  colActions: 'Actions',
  btnEditEntry: 'Fix this entry',
  btnDeleteEntry: 'Delete this entry',
  logEditHint: 'This only corrects the log — the score, the clock and possession stay as they are.',
  logEditCallTitle: '{kind} — fix the call',
  whoCalled: 'Who called it',
  howResolved: 'How it ended',
  // Duration of a stopped clock, on the row that says play resumed.
  logLasted: 'lasted {n}s',
  // Duration of a pull that ran past the 75s limit — see latePull.
  logPullTook: 'Thrown after {n}s',
  // How long the point took, on the goal that ended it. {d} is already formatted
  // ("25s", "1m 30s") — see formatSeconds.
  logPointLasted: 'in {d}',
  copyReport: 'Copy',
  copied: 'Copied!',
  copyFailed: 'Copy failed — try again',
  copyReportText: 'Copy text',
  sharedCannotShow:
    "This game can't be shown on this version of the app. Close and reopen the app to update it, then open the link again.",
  shareGame: 'Share',
  shareCopyLink: 'Copy link',
  sharePreparing: 'Preparing…',
  shareTapAgain: 'Ready — tap to share',
  shareCopyTapAgain: 'Ready — tap to copy',
  shareFailed: "Couldn't share — try again",
  sharedLoading: 'Opening the game…',
  sharedNotFoundTitle: 'Game not found',
  sharedNotFound:
    "This link doesn't lead to a game. It may be mistyped, or the game was deleted or has expired.",
  sharedUnreachable: "Couldn't load the game. Check your connection and try again.",
  sharedNewerVersion:
    'This game was shared from a newer version of the app. Close and reopen the app to update it, then open the link again.',
  btnRetry: 'Try again',
  newGame: 'New game',
  event_gameStart: 'Game start',
  event_goal: 'Goal',
  // Appended to the event name of a goal scored by the team that pulled. English in
  // every dictionary on purpose, like the action row's `lbl*` keys: "break" is the
  // word used on Spanish and Catalan fields too. Do not translate it.
  logBreak: '(break)',
  event_undo: 'Score correction (undo)',
  event_latePull: 'Late pull (>75s)',
  event_timeout: 'Timeout',
  event_timeoutEnd: 'Timeout ended',
  event_stoppage: 'Stoppage',
  event_stoppageResolved: 'Stoppage resolved',
  event_stoppageClockStopped: 'Game clock stopped (stoppage over 2 min)',
  event_turnover: 'Turnover',
  event_undoTurnover: 'Possession correction (undo)',
  event_travel: 'Travel',
  event_call: 'Call made',
  event_callResolved: 'Call resolved',
  event_note: 'Event',
  event_sotgStart: 'SOTG stoppage (clock paused)',
  event_sotgEnd: 'SOTG stoppage ended',
  event_pauseStart: 'Game paused (clock stopped)',
  event_pauseEnd: 'Game resumed',
  event_halftimeStart: 'Half-time',
  event_halftimeEnd: 'Second half started',
  event_waterBreakStart: 'Water break',
  event_waterBreakEnd: 'Water break ended',
  event_timeCap: 'Time cap reached',
  event_halfTimeCap: 'Half-time cap reached',
  event_capTargetSet: 'Target set by hand',
  event_gameEnd: 'Game end',

  // Guide — a full page (not a dialog), reached from the header menu. Written for
  // a volunteer who has never seen an Ultimate game, in the order they will
  // actually use the app.
  //
  // Named for its reader rather than its contents ("Beginner's guide", against the
  // "Advanced guide" below): the two sit next to each other in one menu, and which
  // one you want is a fact about you, not about which of them describes the app.
  guideTitle: "Beginner's guide",
  guideSubtitle: 'A walkthrough for first-time scorekeepers',
  guideBackShort: 'Back',
  guideIntro:
    'You do not need to know Ultimate Frisbee to keep score with this app. Work through these steps in order — during the game the app tells you what is happening, what to do next and the exact words to shout.',
  guideScreenshotNote:
    'The screenshots are in English. The app itself uses the language you pick above.',

  guideSportTitle: 'The sport in one minute',
  guideSportBody:
    'Two teams of seven pass a disc to each other. A team scores one point when one of its players catches the disc inside the end zone it is attacking. Nobody may run while holding the disc, and if it hits the ground or is intercepted the other team takes over on the spot.',
  guideSportPull:
    'Every point starts with a pull: the defending team throws the disc down the field, like a kick-off. After each goal the teams swap ends and the team that just scored pulls to the other one.',
  guideSportRole:
    'There are no referees — the players call their own fouls and sort them out between themselves. You are not refereeing either. You keep the score and the clocks, and you announce the handful of things both teams need to hear: the pull countdown, the score, the gender ratio, half-time, the caps and the end of the game.',

  guideStep1Title: 'Set up the game',
  guideStep1Body:
    'The first screen describes the game you are about to keep. Most of it is filled in for you — usually you only have to type the two team names.',
  guideStep1Template: 'Template',
  guideStep1TemplateBody:
    'Grass and Beach preset every rule below with the usual values for that surface, and leave the statistics settings as they are. If your tournament plays something else, change the fields and press "Save template" beside the section title to reuse them next time — a template you save also remembers what this game records.',
  guideStep1Division: 'Division',
  guideStep1DivisionBody:
    "Open, Women's or Mixed. Mixed adds the gender ratio, which you will have to announce every point (step 7).",
  guideStep1Teams: 'Team names and colours',
  guideStep1TeamsBody:
    'Type each name, or pick a team you saved earlier. Choose a colour close to the shirts each team is wearing: the score panels are painted in those colours all game, so you never have to remember which side is which.',
  guideStep1Players: 'Statistics',
  guideStep1PlayersBody:
    'Two questions. First, switch Statistics on if you want more than the score — off, the app keeps the score, the clocks and the ratio, and logs calls, travels and technical stoppages with no team. On, pick the detail: "Team" attributes everything to a team, no roster needed; "Player" attributes goals, assists, turnovers and injuries to a named player once the roster is added in the Match card, for one team or for both. Second, the switches under it: what this game actually records. Turnovers puts the Turn button on the game screen; the rest ask who scored, who lost the disc, and who played each point. Turn them on for the ones you can keep up with, and leave the rest off.',
  guideStep1Time: 'Scheduled starting time',
  guideStep1TimeBody:
    'Optional. Tick it and the app counts down to the kickoff and unlocks play on its own when it arrives.',

  guideStep2Title: 'Record the coin toss',
  guideStep2Body:
    'Before the game the two captains flip a disc. The winner picks either to receive the pull or which end to defend, and the loser gets the other choice. Ask them what they decided and record it here — the app needs it to know who pulls, which way each team attacks and how the scoreboard is laid out.',
  guideStep2Offense: 'Team receiving the first pull',
  guideStep2OffenseBody:
    'The team that catches or picks up the pull. They attack first; the other team pulls.',
  guideStep2Side: 'Team starting on the left',
  guideStep2SideBody:
    'Left as you see the field from where you are sitting. That team stays on the left of the scoreboard for the whole game, even though the teams themselves swap ends every point.',
  guideStep2Ratio: 'Starting gender ratio',
  guideStep2RatioBody:
    'Mixed games only: whether the first point is played with more women or more men on the field.',

  guideStep3Title: 'Check how the game ends',
  guideStep3Body:
    'A game ends when a team reaches the target score, or when the time runs out — whichever comes first. Read these fields back to the captains if you are not sure; they will know.',
  guideStep3Score: 'Score and time',
  guideStep3ScoreBody:
    'The target score, and how many minutes the game lasts. The clock runs from the first pull to the end of the game and does not stop for timeouts or half-time. For a training session, switch the section off: the game then has no target and no time limit, and you end it from the menu.',
  guideStep3Cap: 'CAP',
  guideStep3CapBody:
    'What happens when time runs out — and it never happens mid-point. Say the score is 9–7 when the time limit is reached: the point already in progress is played to its finish first, exactly as if there were no cap. Only once that point ends does the cap apply, to whatever the score is by then. If it finishes 10–7, "CAP +1" sets the target to the leader\'s new score plus one — a game to 11, not 10. "No CAP" just ends the game there, at 10–7. The conditional CAP only adds that extra point if the two scores are still close enough once the point is over. You never have to work this out yourself — the app whistles when time is up, waits for the point to finish, then shows the new target and gives you the words to shout.',
  guideStep3Half: 'Half-time',
  guideStep3HalfBody:
    'The same three things again for the first half: the score that triggers half-time, its own time limit and its own cap, plus how long the break lasts.',
  guideStep3Water: 'Water breaks',
  guideStep3WaterBody:
    'Only for hot weather, and off unless the tournament says otherwise. When the officials declare the heat protocol they usually announce breaks at fixed scores — "one when the first team reaches 4, and again at 12". Tick the box, type those scores and the app stops the game for you at each of them. They cost neither team a timeout.',
  guideStep3Timeouts: 'Timeouts',
  guideStep3TimeoutsBody:
    'How many each team may call and how long one lasts. Untick "Allow timeouts" if this tournament has none, and the buttons disappear from the dashboard.',
  guideStep3Start: 'Once both team names are filled in, press "Start game".',

  guideStep4Title: 'Get to know the dashboard',
  guideStep4Body:
    'This is the only screen you will use during the game. Nothing here can be pressed by mistake in a way you cannot take back.',
  guideTour1:
    'Field number, which half it is and the time of day. The menu on the right holds the setup the game is being played under (where the field, the team names and their colours can still be corrected), the report so far, and the way out of the game.',
  guideTour2:
    'One panel per team, painted in the team colour. This is where you add goals (step 5), and each team\u2019s timeout button sits in the top outer corner of its own panel.',
  guideTour3:
    'Reminders for the point about to be played: who pulls and from which end, the gender ratio, and the target once it has been announced.',
  guideTour4:
    'The one button that matters right now — "Pull thrown" here. It becomes "End timeout", "End half-time" or "Resume game" when one of those is running, and is empty while the disc is in play.',
  guideTour5:
    'The game clock, and next to it the second clock: the seconds since the last goal between points, or the timeout or half-time countdown.',
  guideTour6:
    'The buttons that write to the log: the log itself, a stoppage and a call — plus Turn and Pass when the game records them.',
  guideTour7: 'The assistance bar — what to shout and what to do. See step 6.',
  guideTour8:
    'The small pause button next to the game clock. Everything else — a timeout, half-time, a call — already runs without stopping it; only tap this for the extraordinary cases the confirmation asks about: an SOTG stoppage, a tournament technical stoppage, a prolonged stoppage, or bad weather. The clock stops the moment you confirm, and stays stopped until you resume.',

  guideStep5Title: 'Playing a point',
  guideStep5Body:
    'After each goal the teams walk to their ends and line up. The second clock counts the seconds since the goal was scored, and the app whistles for you:',
  guideWhistle45: '45 s — one whistle. Both teams should be nearly ready.',
  guideWhistle60: '60 s — two whistles. Both teams must signal that they are ready.',
  guideWhistle75: '75 s — three whistles. The pull has to be thrown now.',
  guideStep5Pull: 'Press "Pull thrown"',
  guideStep5PullBody:
    "The moment the disc leaves the puller's hand. That is what starts the point — until you press it the score is locked, because a goal cannot happen before the pull.",
  guideStep5Score: 'Tap a panel to score',
  guideStep5ScoreBody:
    "When a team catches the disc in the end zone it is attacking, tap that team's panel once. The score goes up by one and the bar at the bottom hands you the words to shout.",
  guideStep5Clock: 'The second clock during the point',
  guideStep5ClockBody:
    'Once the pull is thrown that clock stops counting down the pull and becomes the point clock: how long this point has been running. After the goal it goes back to counting the seconds to the next pull.',
  guideStep5Undo: 'Long-press a panel to take a goal back',
  guideStep5UndoBody:
    "Tapped the wrong team, or the goal turned out not to count? Press and hold that team's panel for about a second and the goal is removed. A tap adds one, a long press removes one — nothing lowers a score by accident this way. Only the most recent goal can be undone, and the app announces the correction so both teams hear it.",

  guideStep6Title: 'The bar at the bottom is your script',
  guideStep6Green: 'Green, with a speech bubble',
  guideStep6GreenBody:
    'The exact words to shout, out loud, right now. They are already written the way you should say them — just read them. It shows for a few seconds and then steps aside.',
  guideStep6Amber: 'Amber',
  guideStep6AmberBody:
    'What is going on and what you should do about it. This is always there when there is nothing to shout, so when in doubt, read this line.',
  guideStep6Signal: 'The picture that pops up',
  guideStep6SignalBody:
    'A small card over the score panels shows the official hand signal to make while you announce. It disappears on its own, and it can never swallow a tap meant for the panel underneath.',

  guideSignalsTitle: 'When the app whistles',
  guideSignalsIntro:
    'The whistle is how you keep the players aware of time. The app blows it for you — and shows the whistle card at the same moment — in exactly these situations, and nowhere else. Blow your own whistle to match, the number of blasts it tells you.',
  guideSignalHalf: 'The start of a half',
  guideSignalHalfBody:
    'One whistle the instant a half begins — the first pull of the game, and the start of the second half. As a heads-up you also get one whistle a minute before, but only when there is a wait to warn about: a scheduled kickoff, or a half-time break of two minutes or more.',
  guideSignalPoint: 'Before each pull',
  guideSignalPointBody:
    'After a goal, while the teams line up: one whistle at 45 seconds, two at 60, and three at 75 — the pull must be thrown now.',
  guideSignalTimeout: 'The end of a timeout',
  guideSignalTimeoutBody:
    "Only if timeouts were switched on at setup — that is also where each team's allowance and the length of a timeout are set, so a break may run longer or shorter than the app's default. A timeout called before the pull: one whistle the moment the break ends, then the normal 45/60/75 pull count starts fresh. A timeout called after the pull, with the disc already live, winds back into play with a countdown near the end: one whistle 30 seconds before the offence must be set, two at 15, and three when the disc goes live.",
  guideSignalWater: 'The end of a water break',
  guideSignalWaterBody:
    'One whistle the moment you end a water break, to call both teams back to the line — then the normal 45/60/75 pull count starts fresh. The break running out of time is not whistled: that is your cue, not theirs.',
  guideSignalCall: 'A call that drags on',
  guideSignalCallBody:
    'When a foul, pick, travel, stall-out, off-side, disc-down or generic call — or an injury or technical stoppage — is still being sorted out after 45 seconds: three whistles, and three more at 60 seconds. Nothing after that — the app keeps counting the wait, but stops whistling.',
  guideSignalCap: 'A cap, by time',
  guideSignalCapBody:
    'One whistle the instant the time limit lands, and one more once the point in progress ends and the new target is fixed — for the game and, separately, for the half. A target you already knew in advance (say, half at 8) is still announced a goal ahead, but never whistled — only a target the clock decided gets a whistle.',

  guideStep7Title: 'Gender ratio (mixed games only)',
  guideStep7Body:
    'In mixed divisions the number of women and men on the field is fixed for each point and changes as the game goes on. Teams lose track of it constantly, so announcing it is one of the most useful things you do.',
  guideStep7Chip:
    'The ratio for the coming point is shown as a chip above the score panels. It flashes when it changes — shout it so both teams line up correctly. Tap the chip to show the hand signal again.',
  guideStep7Rules:
    'Whether the app announces the ratio is set at setup. With ABBA on, it follows a fixed sequence that alternates every two points and tells you each one. With it off, the teams agree on the ratio themselves, so there is nothing to announce. If you do not know which one is being used, ask the captains.',

  guideStep8Title: 'Timeouts, half-time and caps',
  guideStep8Timeout: 'Timeout',
  guideStep8TimeoutBody:
    "When a team calls one, press the small button in the top corner of that team's own score panel; the number beside it is how many they have left. A countdown starts and the app whistles when time is up. The game clock keeps running throughout — that is normal.",
  guideStep8Half: 'Half-time',
  guideStep8HalfBody:
    'The app calls half-time by itself as soon as a team reaches the half score, and never in the middle of a point. The break is a countdown; press "End half-time" if both teams are ready sooner. Afterwards the teams swap ends and the app tells you so.',
  guideStep8Water: 'Water break',
  guideStep8WaterBody:
    'In hot weather the officials add breaks so the players can drink. If they were set up at step 1 the app calls them by itself, at the scores agreed, right after a goal. You can also call one at any point between points: press the raised hand and choose "Water break". This one does not end on its own — the clock counts up, turns amber when the agreed time is up, and the bar tells you to send both teams back. Press "End water break" when they are at the line.',
  guideStep8Cap: 'Caps',
  guideStep8CapBody:
    'When the time limit is reached the app whistles, but the target is not fixed yet — the point already being played finishes first, exactly as if there were no cap. Only then does the app work out the new target from that finished score, show it as a chip and give you the sentence to shout. There is nothing to calculate.',
  guideStep8Universe: 'Universe point',
  guideStep8UniverseBody:
    'When the next goal wins the game, a badge says so and the bar gives you the call. Announce it — both teams want to know.',

  guideWaterTitle: 'Water breaks in hot weather',
  guideWaterIntro:
    'This one is worth knowing, because you are the person the captains will ask why the game is stopping. Hydration breaks are not in the rules of play themselves — they are in the Appendix to the WFDF Rules of Ultimate (2025-2028), section B4.3, "Hot Weather".',
  guideWaterWho: 'Who decides',
  guideWaterWhoBody:
    'The tournament officials, day by day. There is no temperature written into the rule: the officials judge the real risk, usually with a heat index that combines temperature, humidity and wind (WBGT and the like). If they decide the heat is a health risk, they must tell every team captain and say which protocol applies (B4.3.1, B4.3.2).',
  guideWaterAdjust: 'What they may change',
  guideWaterAdjustBody:
    'Three things, once conditions count as extreme (B4.3.3): add hydration breaks between points so players can rest and drink (B4.3.3.1), move the schedule away from the hottest part of the day, or suspend the game — for a while or for good.',
  guideWaterPractice: 'How it usually looks',
  guideWaterPracticeBody:
    'WFDF puts these breaks in the transitions rather than forcing them mid-half the way some other bodies do. In practice, when the heat protocol is declared before the game, the officials announce mandatory 3-minute hydration breaks that trigger when the first team reaches a set score — most often 4 and 12.',
  guideWaterTimeouts: 'They are free',
  guideWaterTimeoutsBody:
    "A break the organisers decree does not come out of either team's timeouts. Both teams still have every timeout they started with, whatever the app just stopped the game for.",
  guideWaterYou:
    'So: ask the officials at the start of the day whether the heat protocol is on and at which scores. Put those scores into the water breaks section at setup, and the app calls each break for you, right after the goal that reaches it. If one is called that you had not set up, press the raised hand between points and choose "Water break".',
  guideStep9Title: 'Writing down what happens',
  guideStep9Body:
    'The row under the clocks logs anything worth remembering: the speech bubble for a call, the raised hand for a stoppage, the two arrows for a turnover. None of them change the score or the target — they write to the log, and tell you what to announce.',
  guideStep9Calls:
    'Foul, Stall out, Pick, Off-side, Disc down, Call — something a player called. Three buttons then appear above the clocks: Accepted, Contested, Retracted. Ask the players how it ended and press the matching one; the app records how long the discussion took.',
  guideStep9Travel:
    'Travel — called on a thrower who moves illegally. Recorded in one step, with no follow-up.',
  guideStep9Turn:
    'Turn — only on screen once this game is tracking anything besides the score (step 1): logs a turnover, so the disc changes hands without a goal. From the first one on, a "Possession" chip on the scoreboard says who has the disc during every point. Press and hold Turn to take back the last turnover of the point if you tapped it by mistake.',
  guideStep9Stoppage:
    'Raised hand — injury or technical (equipment, outside interference, ...). The game clock keeps running. Once play can resume, press "Play can resume" to log how long the stoppage took.',
  guideStep9Sotg:
    'SOTG — a spirit stoppage, behind the same raised hand. This is the only one of the three that pauses the game clock; press "Resume game" when play restarts.',
  guideStep9StoppageAnytime:
    'The raised hand works at any moment of the game — between points, during a timeout or half-time, even in the middle of a call. Whatever was counting down (the pull, the timeout, the discussion) freezes and picks up exactly where it was once play resumes. Only one stoppage at a time: resolve the open one before calling the next.',
  guideStep9Log:
    'The list button opens everything recorded so far, in order, so you can check what you logged.',
  guideStep9Note:
    'Inside that list, "Event" adds free text for anything else you want in the report.',

  guideStep10Title: 'End of the game',
  guideStep10Body:
    'The app ends the game on its own when a team reaches the target. If you have to stop earlier, press the ✕ in the top-left corner, next to the field number, and confirm.',
  guideStep10Report:
    'You then get the report: the score, a few statistics for each team and the game point by point. Once the game has ended, "Share" sends a link to this report to a chat, with the result, the field and when it started; whoever opens it sees this same report. "Copy text" turns all of it into plain text you can paste into a message or a spreadsheet. Both need an internet connection. "New game" takes you back to setup for the next match.',

  guideCheatTitle: 'Quick reference',
  guideCheatTap: 'Tap a team panel',
  guideCheatTapDo: 'Add a goal for that team',
  guideCheatHold: 'Long-press a team panel',
  guideCheatHoldDo: "Take back that team's last goal",
  guideCheatGreen: 'Green bar',
  guideCheatGreenDo: 'Shout exactly what it says',
  guideCheatAmber: 'Amber bar',
  guideCheatAmberDo: 'What is happening and what to do',
  guideCheatWhistle: 'One / two / three whistles',
  guideCheatWhistleDo: '45 / 60 / 75 seconds since the goal',
  guideCheatChip: 'Tap the ratio chip',
  guideCheatChipDo: 'Show its hand signal again',
  guideCheatLocked: 'Score will not go up',
  guideCheatLockedDo: 'The pull has not been thrown, or play is stopped',

  // The advanced guide — the second walkthrough, reached from the setup screen's
  // menu. Where the beginner's one is written for someone who has never seen
  // Ultimate, this one assumes the game and explains the layer on top of it: what
  // the app can be asked to record, what recording it costs during a point, and
  // what every figure in the report actually counts. Its subtitle carries the
  // detail its name no longer does.
  menuStatsGuide: 'Advanced guide',
  settingsTitle: 'Settings',
  settingsVibration: 'Vibration',
  settingsVibrationHint:
    "Vibrates when you tap Turn or Pass, as long as your phone's vibration is on.",
  settingsSound: 'Sound',
  settingsSoundHint: 'Play the whistles.',
  settingsTheme: 'Theme',
  settingsThemeSystem: 'System',
  settingsThemeLight: 'Light',
  settingsThemeDark: 'Dark',
  statsGuideTitle: 'Advanced guide',
  statsGuideSubtitle: 'What to record, how to record it, and what comes out',
  statsGuideIntro:
    "This page assumes you know the game. The beginner's guide covers keeping the score and the clocks; this one covers everything on top of that — what the app can record, what each choice costs you during a point, and how to read the numbers at the end.",
  statsGuideNothingOn:
    'All of it is optional and most of it is off by default. The app keeps a perfectly good scoreline with every switch below turned off. What you turn on decides which buttons appear on the game screen and which columns exist in the report — nothing else changes.',

  statsGuideModelTitle: 'Two questions, not one',
  statsGuideModelBody:
    'The setup screen asks how much detail to attribute things to, and then, separately, which things to record. Keeping the two apart is what lets you take goals and assists for a whole tournament without ever putting the turnover button on the screen, or follow one team\u2019s lines without being asked who scored.',
  statsGuideModelDetail: 'Detail — who gets named',
  statsGuideModelDetailBody:
    'With Statistics off, nobody is named: a call or a stoppage is logged without saying whose it was. "Team" adds the question "which team?" to every call, travel and stoppage — no roster needed. "Player" adds a roster, so goals, assists, turnovers and injuries can name a person, for one team or for both.',
  statsGuideModelFeatures: 'Features — what gets recorded',
  statsGuideModelFeaturesBody:
    'Turnovers, who scored, who turned it over and who played each point are four independent switches, each offered only where the detail above can answer it. Turn one off and everything derived from it disappears — including from the report, which never shows a column it has no data for.',
  statsGuideModelCost: 'Choose by what you can keep up with',
  statsGuideModelCostBody:
    'Every switch costs taps while the disc is live. Turnovers is one tap each. "Ask who turned it over" adds a dialog to every one of them, which is a lot in a fast point. "Ask who scored" is one button per goal, answered whenever you have a moment. Lines is one registration per point, between points. Whatever you skip in the moment can still be filled in afterwards from the log.',

  statsGuideStep1Title: 'Choose what this game records',
  statsGuideStep1Body:
    'All of it lives in the Statistics section of the setup screen. Moving the detail retires anything it can no longer answer and restores it if you move it back, so nothing is lost by trying a setting out.',
  statsGuideStep1Detail: 'Track',
  statsGuideStep1DetailBody:
    'The Statistics switch, then Team or Player — the detail above. Everything else on this list hangs off it.',
  statsGuideStep1Team: 'Players of',
  statsGuideStep1TeamBody:
    'Which roster gets named: one team, or both. Following a single team is what most scorekeepers do at a tournament, and it is the only setting that allows line tracking — two lines a point is more than anyone follows from a sideline.',
  statsGuideStep1Turnovers: 'Turnovers',
  statsGuideStep1TurnoversBody:
    'Puts the Turn button on the game screen. With it come the possession bar under the score, the live statistics between the clocks and the buttons, and every turnover-derived figure in the report: clean holds, break chances, clean breaks and the possession ledger.',
  statsGuideStep1TurnPlayers: 'Ask who turned it over',
  statsGuideStep1TurnPlayersBody:
    'Nested under Turnovers, and off by default. On, every Turn tap opens a dialog asking who lost the disc and who forced it. Off, the tap registers the turnover and gives the screen straight back — the count, the possession bar and every team figure still work exactly the same.',
  statsGuideStep1Passes: 'Passes',
  statsGuideStep1PassesBody:
    'Also nested under Turnovers, and off by default. It adds a Pass button beside Turn: one tap per completed pass. It never asks who threw it. Following a single team, the button still counts whoever has the disc, so the other team\u2019s passes are yours to record or skip. Skip them and the report shows that team a dash; record even one and they get the same pass figures as your team.',
  statsGuideStep1Goals: 'Ask who scored',
  statsGuideStep1GoalsBody:
    'On, each goal leaves a "Scorer" button above the clocks. Tap it once you have found out who it was — the call-out, the ratio and the pull clock carry on as normal in the meantime. "Don\u2019t know" on both questions records the goal without names.',
  statsGuideStep1Lines: 'Track who plays each point',
  statsGuideStep1LinesBody:
    'Records the line that takes the field for each point. It also asks how many players a line is — that follows the format, sevens on grass and fives on beach — and whether to check the gender split: against the ratio the game is played to, against a fixed split, or not at all.',

  statsGuideStep2Title: 'Type the roster once',
  statsGuideStep2Body:
    "Naming players needs a roster, and a roster is worth typing once per tournament: it is saved with the team, so the next game starts with it already filled in. Open it from Roster, under each team's name in Teams. You can also add players mid-game — an unfamiliar number on the field is never a dead end.",
  statsGuideStep2Add: 'Number and name',
  statsGuideStep2AddBody:
    'Either half alone is a valid entry, which matters when all you can see from the sideline is a shirt number.',
  statsGuideStep2Mark: 'MMP / FMP',
  statsGuideStep2MarkBody:
    'The small button on each row cycles unmarked → MMP → FMP. A marking is a fact about the player, so it is stored whether or not this game reads it and it rides the saved team into the next one. The line dialogs group the roster by it, and the split check counts it.',
  statsGuideStep2Import: 'Import',
  statsGuideStep2ImportBody:
    'Paste the list the organiser already sent, or pick a plain text file. One player per line, in any shape a human writes — "12 John Doe", "John Doe #12", a bare name or a bare number — with a trailing MMP or FMP to mark them. Lines it cannot read are counted and skipped rather than refused, and nothing is applied until you have read the preview.',
  statsGuideStep2Lines: 'Predefined lines',
  statsGuideStep2LinesBody:
    'Name the lines this team plays — O1, D1, Zone — and they are one tap away during the game, and here again next time. A predefined line is a pool rather than a seven, so it is checked against nothing: a squad of ten is a perfectly good answer. The check belongs to the line that actually takes the field.',

  statsGuideTeamsTitle: 'Teams on this phone',
  statsGuideTeamsBody:
    'Every team this phone has saved, with its roster and predefined lines, is on the Teams page in the menu. Open a team to change its name, colour, roster or lines, or switch the page to Code to see every team as text, in YAML. Nothing is kept until you tap Save, and saving replaces all the teams on the phone with what the page shows.',
  statsGuideTeamsRequired: 'Name and color',
  statsGuideTeamsRequiredBody:
    'Each team is its name followed by a colon. The color is the only thing it needs, in quotes.',
  statsGuideTeamsPlayers: 'Players',
  statsGuideTeamsPlayersBody:
    'Optional. One per line starting with "- ", number first, then the name and MMP or FMP if you know it. In YAML a # starts a comment, so write "- 12 Marc", not "- #12 Marc".',
  statsGuideTeamsLines: 'Lines',
  statsGuideTeamsLinesBody:
    'Optional. A name, a colon and the players in square brackets. A number or a name on its own is enough when only one player has it.',
  statsGuideTeamsShare: 'Sharing',
  statsGuideTeamsShareBody:
    'Copy the YAML and send it to the other scorekeepers. On their phone: Teams, Code, Clear, paste, Save. If something cannot be read, the page says which line, and nothing changes until it is fixed.',
  statsGuideStep3Title: 'Recording while the disc is live',
  statsGuideStep3Body:
    'What you switched on decides what is on this screen. None of it touches the score, the clock or the target — it writes to the log, and from there to the report.',
  statsGuideTour1:
    'The possession bar: a thin track between the panels and the buttons, filled on the side of whoever has the disc. Drawn only when turnovers are being recorded, and lit only while the disc is live.',
  statsGuideTour2:
    'The live statistics, in the slot the amber button uses when there is one. Three pages, cycled with the chevrons either side — see below. On a small phone, a waiting “Scorer” or line button takes their place until it is answered.',
  statsGuideTour3:
    'The roster and the line dialog both live in the menu, top right, alongside the game setup.',
  statsGuideTour4:
    'Call. With Statistics on, every call, travel and technical stoppage asks which team it was for; an injury asks who was hurt.',
  statsGuideTour5:
    'Turn: one tap per turnover, with the badge counting them within the point. Press and hold to take the last one back. Watch the badge to know a tap landed: when the disc goes back to a team that has already had it this point, the possession bar returns to a side it has been on before and nothing else on screen moves.',

  statsGuideTour6:
    'Pass: one tap per completed pass. Press and hold to take the last one back. The badge counts the possession being played rather than the whole point, in the colour of the team holding the disc, so it starts again from nothing at every turnover. Nothing else on screen moves when you tap it — no log entry, and the possession bar stays where it was, because a pass completing is what makes it not a turnover — so the badge is how you know it landed.',

  statsGuideGoalTitle: 'Who scored',
  statsGuideGoalBody:
    'After a goal, a "Scorer" button with the new score appears above the clocks and stays there through the next point until you answer it. Tap it and the app asks two things, one at a time: who threw it, then who caught it — the order the sideline usually tells you. Each answer is one tap and moves on by itself. Only the players registered on the point that has just finished are listed; anyone a substitution took off is left out, since they cannot have gone on to score it. "Don\'t know" on either step still records the goal, unattributed. The button at the top right of the dialog switches the players between shirt-number and name order.',
  statsGuideGoalCallahan:
    'Callahan sits next to "Don\'t know" on the first step: by the rules a Callahan has no assist, and the report counts it that way rather than as an assist nobody wrote down.',

  statsGuideTurnTitle: 'Who turned it over',
  statsGuideTurnBody:
    'With "Ask who turned it over" on, each Turn tap asks two independent questions: who lost the disc — drop, bad pass, stall — and who forced it, with a block or a mark that ran the stall out. Either can be left blank; a clean D and an unforced drop are one-sided answers. Saving with nobody picked still records the turnover.',
  statsGuideTurnWho:
    'The defence is counted against the other roster, which is why a single turnover entry feeds both halves of the report\u2019s Possession view.',

  statsGuideLineTitle: 'Who is on the field',
  statsGuideLineBody:
    'Between points a prompt appears above the clocks, and the same dialog sits behind the Roster button. Pick the line, or load a predefined one, and save. Nothing carries over a goal: the line changes nearly every point, so leaving the last one in force would quietly credit the wrong seven.',
  statsGuideLineCheck:
    'The size and the split are checked, and the check never refuses — an off-spec line warns in amber and saves on a second tap. Outside professional play a team cannot always field the ratio, so the warning is a note rather than a veto. Unmarked players are counted but never faulted: three unmarked of seven makes the split unknown, not wrong.',
  statsGuideLineModes:
    'The dialog holds two drafts at once, this point and the next, and saves whichever you touched. Registering the next line while the current point is still running is how you keep up when points run long.',
  statsGuideLineSheet:
    "Each player's row shows what helps pick the next line: Pts is points played; the strip is the last six points, newest on the right, an amber bar for a point played (taller for a longer point) and a grey dot for a point sat out; Hold is offence points held out of those played, and Brk breaks out of defence points played. The one that matters for the point being picked is highlighted. TO and D (turnovers lost and forced) appear once turnovers are attributed to players. A predefined line shows its record, points won out of points played, on its button. The order button in the corner cycles shirt number, name and Rested, which puts whoever has sat out longest first.",
  statsGuideLineSub:
    'An injury asks who is changing, because it is the one stoppage that routinely changes a line mid-point — including for the other team, which WFDF gives a substitution of its own. Both halves of a swap stay on the point: a player who was replaced still played it, and still counts in every figure.',
  statsGuideLineName:
    'Save a selection under a name and it becomes a predefined line. Trimming a loaded line keeps its name; bringing in somebody it never held drops it, because those seven were not drawn from that line.',
  statsGuideLineNarrow:
    'A registered line is also what the pickers offer: scorer, assist, turnover and injury narrow to whoever was on. With no line registered they fall back to the whole roster, so skipping a line never leaves you unable to attribute anything.',

  statsGuideFixTitle: 'Nothing has to be right the first time',
  statsGuideFixBody:
    'The log lists every entry in order, and the pencil on a row reopens its attribution: who scored, who assisted, who turned it over, which team called it. Corrections are not gated by what the game was set up to ask — attribute a turnover in a game that never asked and the report notices and grows the column. It corrects the log only: the score, the clock and possession stay exactly as they are.',

  statsGuideStep4Title: 'The statistics during the game',
  statsGuideStep4Body:
    'They sit between the clocks and the action buttons while the disc is live, and give the slot up the moment something more urgent needs it — the amber advance button, or a call waiting to be resolved — so they can never push the score panels around. Portrait only: landscape has no height to spare. Without turnovers there is a single page of holds and breaks; with them, three.',
  statsGuidePage1: 'Team figures',
  statsGuidePage1Body:
    'One row per team, in team colour, in the order the panels are laid out. Holds, Breaks, Break chances and Turnovers — the same four the report opens with, defined below. With passes on, a fifth column joins them, and a team the game does not follow shows a dash there rather than a zero.',
  statsGuidePage2: 'Possession by point',
  statsGuidePage2Body:
    'One column per point, with the top team\u2019s share of the tracked possession time above the line and the other team\u2019s below. Every column is the same height here, so it reads as a pure split; the report draws the same chart but heights each column by how long the point took. It scrolls.',
  statsGuidePage3: 'Pace of this point',
  statsGuidePage3Body:
    'How long the current point has run \u2014 the whole point, stopped play included \u2014 against the average of the points already played on the same reading. The bar fills in the colour of whoever has the disc, the marker is that average, and a tick appears for each turnover at the moment in the point it happened.',

  statsGuidePossessionClock: 'The clock beside the game clock',
  statsGuidePossessionClockBody:
    'While the disc is live it shows how long the team holding it has had it this point, named after that team. A turnover hands the clock over: the other team carries on from the time it had already built up, and it stops while play does. Tap the box to read the whole point instead, and tap again to go back.',

  statsGuideStep5Title: 'The report — team figures',
  statsGuideStep5Body:
    'The table under the final score, one column per team: holds, breaks, turnovers, passes and timeouts, each followed by the small rows that qualify it. Holds and breaks read as scored out of possible, with the percentage beside them. Most of it needs turnovers to have been recorded: without them the table is holds, a plain count of breaks, and timeouts.',
  statsGuideStatHold: 'Holds',
  statsGuideStatHoldBody:
    'Points won while receiving the pull, out of the points the team received, with the percentage beside it: 6/8 and 75% is six held out of eight.',
  statsGuideStatCleanHold: 'Clean holds',
  statsGuideStatCleanHoldBody:
    'The small row under Holds: of the holds, the ones where the disc never changed hands at all — zero turnovers by anybody, from the pull to the end zone.',
  statsGuideStatTurnovers: 'Turnovers',
  statsGuideStatTurnoversBody: 'This team\u2019s own, all game, net of anything undone.',
  statsGuideStatPossessionsScored: 'Possessions scored',
  statsGuideStatPossessionsScoredBody:
    'How many of the team\u2019s possessions ended in a goal, out of all the times it had the disc, with the percentage beside it. A point nobody turned over is one possession and one goal.',
  statsGuideStatPasses: 'Passes',
  statsGuideStatPassesBody:
    'Every pass tapped in, all game, net of anything undone. Following a single team, the other team shows a dash until a pass is recorded for them — nobody was counting their passes, which is a different thing from their having thrown none.',
  statsGuideStatPassesAvg: 'Per possession',
  statsGuideStatPassesAvgBody:
    'The small row under Passes: the passes divided by the number of times that team held the disc. A point nobody turned over is a single possession, so a clean point averages over the whole point. Dashed for a team whose passes nobody counted.',
  statsGuideStatBreaks: 'Breaks',
  statsGuideStatBreaksBody:
    'Points won while pulling, out of the team\u2019s break chances \u2014 the times it won the disc back on defence \u2014 with the percentage beside it. Without turnovers recorded there are no break chances to count, so the row is just the number of breaks.',
  statsGuideStatCleanBreaks: 'Clean breaks',
  statsGuideStatCleanBreaksBody:
    'The small row under Breaks: of the breaks, the ones converted on the first turnover with nothing given back — exactly one turnover in the whole point.',
  statsGuideStatTimeouts: 'Timeouts',
  statsGuideStatTimeoutsBody:
    'Both halves added together. A water break costs neither team one, so it never appears here.',

  statsGuidePointsTitle: 'Point by point',
  statsGuidePointsBody:
    'Every point of the game in order. Its heading has the score after it, whether it was a hold or a break (the dot is the team that scored) and how long it took — with the time the disc was actually in play beside it when a timeout, a call or a stoppage held it up. Underneath, the point as a track: one segment per possession in the colour of the team that had the disc, as long as they held it in play, with the time above it and the completed passes below when they were counted. A gap between segments is a turnover and the disc at the end is the goal, so a track broken into many pieces is a scrappy point, and every track is drawn to the same scale so long points look long. Tap a point to read it in order: anything before the pull, the pull, each turnover with who lost it and who got the D, the calls and stoppages, and the goal. With predefined lines the table at the top says how each line did: O points held and D points broken.',

  statsGuideStep6Title: 'The report — player stats',
  statsGuideStep6Body:
    'One row per player who did anything at all: scored, assisted, took the field, or lost the disc. The columns are three views behind pills rather than one table too wide for a phone, and a view is offered only where this game actually has the data for it — with only Scoring available the pills stay hidden.',
  statsGuideViewScoring: 'Scoring',
  statsGuideViewScoringBody:
    'Assists, Goals, Total. Available in any game with a roster, whatever else is switched on.',
  statsGuideViewPlaying: 'Playing — needs line tracking',
  statsGuideViewPlayingBody:
    'Points played, how many of them on offence (O) and on defence (D), and how many of those points their team won and lost. This is the "who was on for the good points" table, and what line tracking is for.',
  statsGuideViewPossession: 'Possession — needs turnover attribution',
  statsGuideViewPossessionBody:
    'Turns — turnovers this player lost the disc on — and D, the turnovers they forced. It asks nothing about a line, so a game that never tracked one still gets this view; and because one entry counts a turn on one roster and a D on the other, the two columns are the same events read in opposite directions.',
  statsGuideUnassigned: '"Not recorded"',
  statsGuideUnassignedBody:
    'The dimmed row under each team: the goals with no scorer, the goals with no assist and the points with no line registered. Naming a player is always optional, so without this row the columns would quietly fail to add up to the score. Its cells are dashes wherever the figure would be a player\u2019s, since the row stands for nobody in particular, and it is left out of the Possession view altogether \u2014 a turnover nobody was named on is nobody\u2019s turn and nobody\u2019s D.',
  statsGuideFilter: 'The team filter',
  statsGuideFilterBody:
    'Appears only when both rosters are followed. Since line tracking follows a single team, the Playing view and the filter never share a screen.',

  statsGuideStep7Title: 'Taking the numbers away',
  statsGuideShare: 'Share',
  statsGuideShareBody:
    'Once the game has ended, Share sends a link to this report through any app on your phone, with the result, the field and when it started. Whoever opens it sees the report, read-only. Sharing the same game again sends the same link. If you correct the game afterwards, the link is updated as soon as you are back on the report. Where the device has no share sheet (a computer, say), the button is Copy link instead: the same text and link, copied. Both need an internet connection.',
  statsGuideCopy: 'Copy text',
  statsGuideCopyBody:
    'The archive: everything as plain text for a spreadsheet or an email, with every available view\u2019s columns on one line per player and the predefined lines each of them appeared in.',
  statsGuideFullLog: 'Logs',
  statsGuideFullLogBody:
    'Point by point tells each point in order. The logs are every entry exactly as it was recorded, corrections included, one tap away behind "Logs", with a copy button of their own.',
  statsGuideHistory: 'Match history',
  statsGuideHistoryBody:
    'A game is filed automatically once it ends — its final point scored, or ended from the menu — and opening it from Match history gives you this same report, exactly as it was on the day: the whole game is stored, not a summary of it. The last 50 are kept, on this device.',

  statsGuideCheatTitle: 'What each figure counts',
  statsGuideDefHold: 'Hold',
  statsGuideDefHoldDo: 'Point won by the team that received the pull',
  statsGuideDefBreak: 'Break',
  statsGuideDefBreakDo: 'Point won by the team that pulled',
  statsGuideDefCleanHold: 'Clean hold',
  statsGuideDefCleanHoldDo: 'Hold with no turnover by anybody',
  statsGuideDefCleanBreak: 'Clean break',
  statsGuideDefCleanBreakDo: 'Break taken on the first turnover, with no reply',
  statsGuideDefBreakCh: 'Break chance',
  statsGuideDefBreakChDo: 'Each time this team won the disc back on a point it pulled',
  statsGuideDefTurn: 'Turns',
  statsGuideDefTurnDo: 'Turnovers charged to the player who lost the disc',
  statsGuideDefPasses: 'Passes',
  statsGuideDefPassesDo: 'Passes tapped in for this team, all game',
  statsGuideDefPassesAvg: 'Per possession',
  statsGuideDefPassesAvgDo: 'Passes divided by the times that team held the disc',
  statsGuideDefPossessionsScored: 'Possessions scored',
  statsGuideDefPossessionsScoredDo: 'Goals divided by the times that team had the disc',
  statsGuideDefD: 'D (Possession)',
  statsGuideDefDDo: 'Turnovers this player forced — blocks, and marks that ran the stall out',
  statsGuideDefOD: 'O / D (Playing)',
  statsGuideDefODDo: 'Points played receiving the pull / pulling',

  statsGuideFigSetupAlt: 'The Statistics section of the setup screen, with every switch on',
  statsGuideFigRosterAlt: "A team's roster on the setup screen, with players and predefined lines",
  statsGuideFigDashboardAlt:
    'The dashboard mid-point, with the possession bar and the live statistics',
  statsGuideFigGoalAlt: 'The dialog asking who threw the goal',
  statsGuideFigTurnoverAlt: 'The dialog asking who lost the disc and who forced the turnover',
  statsGuideFigLineAlt: 'The line dialog, with the roster grouped by marking',
  statsGuideFigLiveTeamAlt: 'The live statistics showing the team figures',
  statsGuideFigLivePossessionAlt: 'The live statistics showing possession by point',
  statsGuideFigLivePaceAlt: 'The live statistics showing the pace of the current point',
  statsGuideFigReportTeamAlt: 'The report\u2019s team figures table',
  statsGuideFigReportPointsAlt: 'The report\u2019s point-by-point list, with one point opened',
  statsGuideFigReportPlayersAlt: 'The report\u2019s player stats table, on the Playing view',

  guideFigSetupAlt: 'The top of the setup screen: template, division and team names',
  guideFigTossAlt: 'The coin toss and win conditions sections of the setup screen',
  guideFigGameAlt: 'The dashboard between points, waiting for the pull',
  guideFigScoreAlt: 'The dashboard with the disc in play',
  guideFigRecordAlt: 'The call dialog',
  guideFigRulesAlt: 'The win conditions, half-time and timeout sections of the setup screen',
  guideFigReportAlt: 'The final report screen',
  // The Teams page (/teams): the teams saved on this phone, as a list or as YAML.
  teamsTitle: 'Teams',
  teamsViewLabel: 'View',
  teamsViewVisual: 'Visual',
  teamsViewYaml: 'Code',
  teamsSavedTitle: 'Saved teams',
  teamsNewTeam: 'New team',
  teamsAddTeam: 'Add team',
  teamsEmpty:
    'No teams saved yet. Add one here, or start a game: both teams are saved when it starts.',
  teamsPlayerCount: '{n} players',
  teamsPlayerCountOne: '1 player',
  teamsLineCount: '{n} lines',
  teamsLineCountOne: '1 line',
  teamsNameRequired: 'Name the team',
  teamsNameTaken: 'Another team already has this name',
  teamsRemoveTeam: 'Remove team',
  teamsRemoveHint: 'The team is deleted from this phone when you save.',
  teamsDiscard: 'Discard',
  teamsSaveFailed: "Couldn't save on this phone. Check that it has storage space left.",
  teamsConfirmSaveTitle: 'Save teams?',
  teamsConfirmSave: 'Saving deletes these teams from this phone: {teams}. This cannot be undone.',
  teamsConfirmLeaveTitle: 'Leave without saving?',
  teamsConfirmLeave: 'Your changes to the teams have not been saved.',
  teamsYamlLabel: 'Teams as YAML',
  teamsYamlClear: 'Clear',
  teamsYamlPlaceholder:
    'RAVENS:\n  color: "#1f6feb"\n  players:\n    - 7 Ada FMP\n    - 12 Marc MMP',
  teamsYamlHelp:
    'Every team on this phone, in YAML. Only the name and color are required. Players are one per line, number first (- 12 Marc MMP); lines list their players the same way. Copy it to share the teams, or clear it and paste teams someone sent you, then save.',
  teamsYamlLoadFailed: "The code editor couldn't load. Connect to the internet once and try again.",
  teamsYamlFixToSwitch: 'Fix this, or discard your changes, to go back to the list.',
  teamsYamlLine: 'Line {n}:',
  teamsYamlErrSyntax: "This can't be read as YAML. Check the indentation and the colons.",
  teamsYamlErrRoot: 'Write each team as its name followed by a colon, with its color under it.',
  teamsYamlErrTeamName: 'A team has no name.',
  teamsYamlErrDuplicateTeam: '{team} appears twice.',
  teamsYamlErrTeamShape: '{team} needs its color, players and lines indented under it.',
  teamsYamlErrUnknownKey: '{team} has "{key}", which isn’t color, players or lines.',
  teamsYamlErrColorMissing: '{team} needs a color, in quotes: color: "#1f6feb"',
  teamsYamlErrColor: '{team}’s color "{value}" isn’t a colour like "#1f6feb".',
  teamsYamlErrPlayers: '{team}’s players must be a list, one per line starting with "- ".',
  teamsYamlErrPlayer: '{team}: "{value}" can’t be read as a player.',
  teamsYamlErrPlayerEmpty:
    '{team} has an empty player. In YAML # starts a comment, so write the number first: - 12 Marc',
  teamsYamlErrDuplicatePlayer: '{team} lists {player} twice.',
  teamsYamlErrLines: '{team}’s lines must be names followed by a colon.',
  teamsYamlErrLineName: '{team} has a line with no name.',
  teamsYamlErrDuplicateLine: '{team} has two lines called {line}.',
  teamsYamlErrLine: '{team}’s line {line} must be a list of players: [7 Ada, 12 Marc]',
  teamsYamlErrLinePlayer: '{team}’s line {line} names {player}, who isn’t on the roster.',
  teamsYamlErrLineAmbiguous:
    '{team}’s line {line} names {player}, which fits more than one player. Write the number and the name.',

  // The organizers' page (/organize), hidden until tournament mode is ready.
  organizeTitle: 'Organize a tournament',
  organizeLoading: 'Checking your session…',
  organizeUnreachable: "Couldn't reach the server. Check your connection and try again.",
  organizeNotSetUp: 'Signing in is not set up on this server.',
  organizeIntro: 'Sign in to organize tournaments. Scoring games needs no account.',
  organizeGoogle: 'Continue with Google',
  organizeEmail: 'Email',
  organizeSendCode: 'Email me a code',
  organizeCodeSent:
    'Press the button in the email sent to {email} and enter here the code it shows. If it does not arrive, look in the spam folder.',
  organizeCode: 'Code',
  organizeCodeHint: "The 6 digits that the email's button shows",
  signInCodeLoading: 'Looking for your code…',
  signInCodeTitle: 'Your sign-in code',
  signInCodeText: 'Enter it where you asked to sign in as {email}.',
  signInCodeCopy: 'Copy code',
  signInCodeHere: 'Sign in here instead',
  signInCodeGone:
    'This code no longer works: it has been used, has expired, or another one was sent after it.',
  signInCodeAgain: 'Ask for another code',
  organizeEnter: 'Sign in',
  organizeResend: 'Send another',
  organizeCodeResent: 'Another code is on its way. The one before no longer works.',
  organizeWrongCode: 'That code is not right or has expired. Check it, or ask for another.',
  organizeSpentCode: 'Too many mistakes with this code. Ask for another.',
  organizeOtherEmail: 'Use another email',
  organizeFailed: 'You could not be signed in. Try again.',
  organizeTooMany: 'Too many attempts. Wait a while and try again.',
  organizeError: "That didn't work. Check your connection and try again.",
  organizeSignedIn: 'Signed in as {email}',
  organizeSignOut: 'Sign out',
  organizeExpired: 'Your session has expired. Sign in again.',
  accountDelete: 'Delete my account',
  accountDeleteTitle: 'Delete your account?',
  accountDeleteGoes:
    '{email} will be deleted from the server, with your name, your Google details if you used it, your sessions on every device and the invitations you have not accepted. This cannot be undone.',
  accountDeleteStays:
    'Tournaments you organize with others go on without you. Local games, saved teams and scorekeeper links stay as they are.',
  accountDeleteButton: 'Delete account',
  accountBlockedTitle: 'It can’t be deleted yet',
  accountBlocked:
    'You are the only organizer of the tournaments below. In each one, invite someone else and wait until they accept, or delete the tournament. Then you can delete your account.',
  accountDeleted: 'Your account has been deleted.',
  tournamentsTitle: 'My tournaments',
  tournamentsNew: 'New',
  tournamentNewTitle: 'New tournament',
  tournamentsLoading: 'Loading your tournaments…',
  tournamentsEmpty: 'No tournaments yet. Create the first one with “New”.',
  tournamentTitle: 'Tournament',
  tournamentLoading: 'Loading the tournament…',
  tournamentNotFound: 'This tournament does not exist, or you are not one of its organizers.',
  tournamentDetails: 'Details',
  tournamentEdit: 'Edit',
  tournamentEditTitle: 'Edit details',
  tournamentDelete: 'Delete tournament',
  tournamentDeleteTitle: 'Delete this tournament?',
  tournamentDeleteConfirm:
    'Delete "{name}", with its divisions, teams and links? This cannot be undone.',
  tournamentHasGames:
    '"{name}" has games that have been started, so it cannot be deleted. Delete them first, in Games.',
  tournamentCreate: 'Create',
  tournamentName: 'Name',
  tournamentStartsOn: 'First day',
  tournamentEndsOn: 'Last day',
  tournamentEndsBeforeStart: 'The last day cannot be before the first.',
  tournamentDates: 'Dates',
  tournamentVenue: 'Venue',
  tournamentVenueOptional: 'Venue (optional)',
  tournamentPreparation: 'In preparation',
  tournamentInProgress: 'In progress',
  tournamentFinished: 'Finished',
  divisionsTitle: 'Divisions',
  divisionsAdd: 'Add',
  divisionsLoading: 'Loading the divisions…',
  divisionsEmpty:
    'No divisions yet. Each one has its own game rules. Create the first one with “Add”.',
  divisionNewTitle: 'New division',
  divisionEditTitle: 'Edit division',
  divisionName: 'Name',
  divisionCategory: 'Category',
  divisionCreate: 'Create',
  divisionEdit: 'Edit {name}',
  divisionRemove: 'Remove {name}',
  divisionRemoveTitle: 'Remove this division?',
  divisionRemoveConfirm: 'Remove "{name}", with its rules and teams? This cannot be undone.',
  divisionHasGames: '"{name}" has games, so it cannot be removed.',
  divisionRemoveButton: 'Remove division',
  divisionPerSide: '{n} a side',
  divisionWaterOn: 'Water breaks on',
  divisionWaterOff: 'Water breaks off',
  divisionStatsHint:
    'What every game of this division records. Scorekeepers cannot change it. Player names come from the team rosters.',
  divisionPassesHint:
    'Adds a Pass button next to Turn: one tap per completed pass, hold to take the last one back.',
  divisionStatGoals: 'Goals and assists',
  divisionStatTurnoverPlayers: 'Who lost it and who got the D',
  divisionScoreOnly: 'score only',
  divisionFix: 'Check {section} to save',
  divisionGone: 'This division has been removed.',
  invitationsTitle: 'Invitations',
  invitationsAccept: 'Accept',
  organizersTitle: 'Organizers',
  organizersLoading: 'Loading the organizers…',
  organizersInvite: 'Invite',
  organizersYou: 'You',
  organizersPending: 'Invited',
  organizersInviteTitle: 'Invite an organizer',
  organizersInviteIntro:
    'They will be able to do the same as you, once they sign in with this email and accept.',
  organizersSend: 'Send',
  organizersSent: 'Invitation sent to {email}.',
  organizersNotSent:
    '{email} is invited, but the email could not be sent. Ask them to sign in with that address.',
  organizersBadEmail: 'Check the email address.',
  organizersAlready: 'This person already organizes the tournament.',
  organizersTooMany: 'Too many invitations. Try again in an hour.',
  organizersCancel: 'Cancel the invitation to {email}',
  organizersRemove: 'Remove {email}',
  organizersRemoveTitle: 'Remove organizer?',
  organizersRemoveConfirm: '{email} will no longer see or change this tournament.',
  organizersRemoveButton: 'Remove',
  teamsLoading: 'Loading the teams…',
  teamNewTitle: 'New team',
  teamEditTitle: 'Edit team',
  teamCreate: 'Create',
  teamRosterHint: 'Optional. It can be added or changed later.',
  teamRemoveTitle: 'Remove this team?',
  teamRemoveConfirm: 'Remove "{name}" and its roster? This cannot be undone.',
  teamGone: 'This team has been removed.',
  // The organizer's live panel, and a game followed from it.
  gamesTitle: 'Games',
  gamesIntro: 'Live scores and results of every game.',
  gamesLoading: 'Loading the games…',
  gamesEmpty: 'No games yet. They appear here as scorekeepers start them, or as you prepare them.',
  publicGamesEmpty: 'No games yet. They will appear here once they start.',
  gameNotStarted: 'Not started',
  gameInProgress: 'In progress',
  gameFinished: 'Finished',
  gameNoTeams: 'Nothing recorded yet',
  gameUnreadable: "Part of this game can't be read, so it may be further on than shown here.",
  gameScorekeeper: 'Started by {name}',
  gameDelete: 'Delete {match}',
  gameDeleteConfirm: 'Delete {match}, with its report? This cannot be undone.',
  gameDeleteConfirmNoTeams: 'Delete this game? It has nothing to show yet. This cannot be undone.',
  liveLost: 'Connection lost. Trying again…',
  followWaiting: 'Loading the game. If it has not started yet, it will appear here by itself.',
  btnWatchStream: 'Watch stream',
  gameWatchStream: 'Watch stream of {match}',
  streamTitle: 'Streaming link',
  streamLink: 'Link',
  gameStreamEdit: 'Streaming link for {match}',
  streamHint: 'The public page shows a button to watch the game. Leave it empty to remove it.',
  streamInvalid: 'Paste the whole address, starting with https://',
  // A game being played, as whoever watches it sees it (LiveGameScreen).
  liveTitle: 'Live',
  liveTabs: 'What to show',
  liveTabPoints: 'Points',
  liveTabPlayers: 'Players',
  livePointsEmpty: 'Each point will appear here as it is played.',
  liveFlow: 'Who scored each point',
  livePossession: '{team} in possession',
  liveInPlay: 'Disc in play',
  livePull: '{a} pulls to {b}',
  liveStartsAt: 'Starts {time}',
  livePaused: 'Game paused',
  liveSpirit: 'Spirit stoppage',
  liveTechnical: 'Technical stoppage',
  followDeleted: 'This game has been deleted.',
  followNotFound: 'This game does not exist. It may have been deleted.',
  followNewerVersion:
    'This game goes on in a newer version of the app. Close and reopen the app to see the rest.',
  followCannotShow:
    "This game can't be shown on this version of the app. Close and reopen the app to update it.",
  // The links organizers give out, and the page a scorekeeper link opens.
  shareTitle: 'Share',
  shareIntro: 'Links for scorekeepers and the public.',
  shareLoading: 'Loading the links…',
  sharePublic: 'Public link',
  sharePublicHint:
    'Anyone with it can follow the games. It never changes, and still works after the tournament.',
  shareScorekeepers: 'Scorekeeper links',
  shareScorekeepersHint: 'Give each division’s link to its scorekeepers. They need no account.',
  shareNoDivisions: 'No divisions yet. Add one to the tournament to make its link.',
  shareCreate: 'Create link',
  shareQr: 'QR code',
  shareRenew: 'New link',
  shareRevoke: 'Revoke',
  shareRenewTitle: 'Make a new link?',
  shareRenewConfirm:
    'The current link of "{name}" stops working, and its scorekeepers will need the new one.',
  shareRevokeTitle: 'Revoke the link?',
  shareRevokeConfirm: 'The current link of "{name}" stops working.',
  shareHidden: 'This link works, but it cannot be shown again. Make a new one to share it.',
  syncLive: 'Live',
  syncOffline: 'Offline · {n} pending',
  syncStopped: '{n} not sent · {reason}',
  unsentShow: '{n} not sent · Show',
  stopControl: 'On another phone',
  stopRemoved: 'Game removed',
  stopRevoked: 'Link revoked',
  stopNoLink: 'Link not valid',
  stopRefused: 'Refused',
  unsentTitle: 'Not sent',
  unsentScore: 'Score on this phone',
  unsentControl:
    'Another phone took control of this game, so these actions will not be sent: pass them on to whoever is scoring it. Taking control back lets this phone score again, but does not send them.',
  unsentRevoked:
    'This scorekeeper link has been revoked. Ask the organizers for the new one and open it on this phone to send these actions.',
  unsentNoLink:
    'This scorekeeper link no longer exists, and the game may have been removed. Pass these actions on to the organizers.',
  unsentRemoved:
    'The organizers have removed this game, so these actions cannot be sent. Pass them on to the organizers.',
  unsentRefused:
    'Our server did not accept these actions. Pass them on to the organizers. The app will try again when you reopen it.',
  unsentPull: 'Pull thrown',
  unsentPass: 'Pass',
  unsentUndoPass: 'Pass undone',
  unsentUndoTurnover: 'Turnover undone',
  unsentUndoGoal: 'Goal undone',
  unsentGoalPlayers: 'Goal players',
  unsentLogEdited: 'Log entry corrected',
  unsentLogDeleted: 'Log entry deleted',
  unsentGameInfo: 'Game details changed',
  unsentRoster: 'Roster changed',
  unsentLine: 'Line changed',
  joinTitle: 'Scorekeeper',
  joinLoading: 'Checking the link…',
  joinName: 'Your name',
  joinNameHint: 'Only the organizers see it.',
  joinChooseTeam: 'Choose a team',
  joinPublic: 'Anyone with the tournament’s link can follow this game live.',
  joinFewTeams: 'This division needs two teams. Ask the organizers to add them.',
  joinNeedName: 'Enter your name',
  joinNeedTeams: 'Choose the two teams',
  joinStarting: 'Starting…',
  joinOffline: 'Couldn’t reach the server. Starting a game needs a connection.',
  joinChanged: 'The organizers have just changed the division. Check your choices and start again.',
  joinFailed: 'The game could not be started. Reload the page and try again.',
  joinInProgress: 'Game in progress',
  joinTeamRemoved:
    'One of the teams of this game has been removed. Ask the organizers for a new game.',
  joinGameChanged: 'The organizers have just changed a team. Check your choices and start again.',
  gamesPrepare: 'Prepare a game',
  prepareTitle: 'Prepare a game',
  prepareHint: 'Whoever opens its link only chooses the start time, the coin toss and the colours.',
  prepareTeam: 'Choose a team',
  prepareSettings: 'Rules and statistics',
  prepareSettingsHint:
    'As the division has them, unless you change them here. Later changes to the division do not reach this game.',
  prepareCreate: 'Create game',
  prepareNoDivisions: 'Add a division with two teams first.',
  prepareFewTeams: 'This division needs two teams.',
  prepareGone: 'The division or a team has just been removed. Close this and try again.',
  prepareLoadingTeams: 'Loading the teams…',
  gamePrepared: 'Prepared',
  gameTeamRemoved: 'Removed team',
  gameLinkButton: 'Scorekeeper link of {match}',
  gameLinkTitle: 'Scorekeeper link',
  gameLinkHint: 'Give it to whoever will score this game. It starts this game and no other.',
  gameLinkRenewConfirm:
    'The current link of "{name}" stops working, and its scorekeeper will need the new one.',
  gameDeletePrepared: 'Delete {match}? Its link stops working. This cannot be undone.',
  menuShareGame: 'Share game link',
  shareGameHint: 'Whoever opens it can watch this game live and take control of it.',
  takeControl: 'Take control',
  takeControlTitle: 'Take control?',
  takeControlConfirm: 'This phone will score the game, and the one scoring it now will stop.',
  takeControlOffline:
    'The phone that was scoring is offline. It may have actions it has not sent: ask whoever has it.',
  takeControlLeaves: 'The game being played on this phone will be left.',
  takeControlFailed: 'Couldn’t take control. It needs a connection.',
  takeControlFinished: 'The game has finished: it can no longer be taken over.',
  watchingOther: 'Another phone is scoring this game now.',
  watchGame: 'Watch live',
  joinOtherTab: 'This game was open in another tab too. Continue here to score it in this one.',
  joinContinue: 'Continue game',
  joinAnother: 'Start another game',
  joinWaterHint: 'Switch off to play this game without them.',
  joinRevoked: 'This link has been revoked. Ask the organizers for the new one.',
  joinNotFound: 'This link does not work. Check that it is complete, or ask the organizers for it.',
  joinTooMany: 'Too many requests. Wait a minute and try again.',
  publicNotFound: 'There is no tournament at this address. Check that the link is complete.',
  filterDay: 'Day',
  filterAllDays: 'All',
  filterNoGames: 'No games match these filters.',
  filterTeam: 'Team',
  filterAllDivisions: 'All',
};
