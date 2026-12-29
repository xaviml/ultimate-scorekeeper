import {
  defaultConfig,
  emptyReplay,
  recordAction,
  type GameConfig,
  type GameEvent,
  type PlayerInfo,
  type RecordableAction,
  type TeamId,
} from '@scorekeeper/core';

/*
 * The demo games, played through core's reducer as a phone would play them. A tap the
 * rules refuse is an error, so a change of rules cannot quietly leave half a game.
 */

/** Where the demo tournament is played. */
const TIME_ZONE = 'Europe/Madrid';

const SECOND = 1000;
const MINUTE = 60 * SECOND;

export interface DemoSide {
  name: string;
  color: string;
  players: PlayerInfo[];
}

/** How a game is left once its events are in. */
export type DemoEnd =
  /** Played to the target score. */
  | { kind: 'finished' }
  /** Ended from the menu, at these scores. */
  | { kind: 'left'; score: [number, number] }
  /** Still being played at these scores: the clock running, or stopped. */
  | { kind: 'playing'; score: [number, number]; paused?: boolean }
  /** Set up with a kickoff time still to come. */
  | { kind: 'scheduled' }
  /** Set up without one, and not started. */
  | { kind: 'notStarted' };

export interface DemoGameScript {
  gameId: string;
  /** The rules of its division. */
  rules: Partial<GameConfig>;
  field: string;
  teams: Record<TeamId, DemoSide>;
  /**
   * The kickoff, or the one it is scheduled for. For a game being played, the last tap:
   * it kicked off as long before as it took to reach its score.
   */
  atMs: number;
  end: DemoEnd;
}

/** The same numbers for the same game every time, so that games differ and tests do not. */
function sequence(seed: string) {
  let n = [...seed].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 100_003, 7);
  return (below: number) => {
    n = (n * 75 + 74) % 65_537;
    return n % below;
  };
}

/** A game's events as of `now`. */
export function demoEvents(script: DemoGameScript, now: number): readonly GameEvent[] {
  const { atMs, end } = script;
  if (end.kind !== 'playing') return play(script, atMs, now).events;
  // Played twice: once to know how long it takes.
  const { lastTapMs } = play(script, atMs, now);
  return play(script, atMs - (lastTapMs - atMs), now).events;
}

function play({ gameId, rules, field, teams, end }: DemoGameScript, kickoff: number, now: number) {
  const next = sequence(gameId);
  const config: GameConfig = {
    ...defaultConfig,
    ...rules,
    fieldNumber: field,
    teams: {
      A: { name: teams.A.name, color: teams.A.color },
      B: { name: teams.B.name, color: teams.B.color },
    },
    players: { A: teams.A.players, B: teams.B.players },
    statsMode: 'players',
    trackedTeam: null,
    trackTurnovers: true,
    trackGoalPlayers: true,
    trackPasses: true,
  };

  let replay = emptyReplay(gameId);
  let clock = kickoff;
  const tap = (action: RecordableAction, seconds: number) => {
    clock += seconds * SECOND;
    const after = recordAction(replay, action, {
      atMs: clock,
      control: 1,
      id: `demo-${replay.events.length + 1}`,
    });
    if (after.events.length === replay.events.length)
      throw new Error(`The rules refuse ${action.type} in the demo game ${gameId}.`);
    replay = after;
  };
  const result = () => ({ events: replay.events, lastTapMs: clock });

  if (end.kind === 'scheduled' || end.kind === 'notStarted') {
    // Set up a moment ago.
    clock = now - MINUTE;
    const startingAtMs = end.kind === 'scheduled' ? kickoff : undefined;
    tap({ type: 'START_GAME', config, startingAtMs, timeZone: TIME_ZONE }, 0);
    return result();
  }

  const pull = () => tap({ type: 'PULL_THROWN' }, 30 + next(25));
  const passes = () => {
    for (let i = next(4) + 1; i > 0; i--) tap({ type: 'PASS' }, 3 + next(5));
  };
  const turnover = () => {
    tap({ type: 'TURNOVER' }, 4 + next(8));
    passes();
  };
  const point = (team: TeamId) => {
    pull();
    passes();
    // The disc has to end with the scorer. Now and then it changes hands twice more.
    if (replay.state.possessionTeam !== team) turnover();
    else if (next(3) === 0) {
      turnover();
      turnover();
    }
    tap({ type: 'GOAL', team }, 5 + next(10));
    const roster = teams[team].players;
    const scorer = next(roster.length);
    const assist = (scorer + 1 + next(roster.length - 1)) % roster.length;
    const scorerId = roster[scorer]!.id;
    const assistId = roster[assist]!.id;
    tap({ type: 'SET_GOAL_PLAYERS', team, scorerId, assistId }, 8);
  };

  /** The order the teams score in to get to these goals. */
  const shuffled = (a: number, b: number) => {
    const goals: TeamId[] = [...Array<TeamId>(a).fill('A'), ...Array<TeamId>(b).fill('B')];
    for (let i = goals.length - 1; i > 0; i--) {
      const j = next(i + 1);
      [goals[i], goals[j]] = [goals[j]!, goals[i]!];
    }
    return goals;
  };
  const scoring = () => {
    if (end.kind !== 'finished') return shuffled(...end.score);
    // The goal that reaches the target is the winner's, and the last one.
    const winner: TeamId = next(2) === 0 ? 'A' : 'B';
    const losing = config.targetScore - 2 - next(4);
    const winning = config.targetScore - 1;
    const before = winner === 'A' ? shuffled(winning, losing) : shuffled(losing, winning);
    return [...before, winner];
  };

  tap({ type: 'START_GAME', config, timeZone: TIME_ZONE }, -60);
  tap({ type: 'BEGIN_PLAY' }, 60);
  scoring().forEach((team, i) => {
    point(team);
    if (replay.state.status === 'halftime') tap({ type: 'HALFTIME_END' }, 45);
    else if (i === 5) {
      tap({ type: 'TIMEOUT_START', team: 'B' }, 10);
      tap({ type: 'TIMEOUT_END' }, 50);
    }
  });

  if (end.kind === 'finished') tap({ type: 'OPEN_REPORT' }, 30);
  else {
    pull();
    passes();
    if (end.kind === 'left') tap({ type: 'END_GAME' }, 60);
    else if (end.paused) tap({ type: 'SOTG_TOGGLE', team: 'A' }, 20);
  }
  return result();
}
