import {
  createInitialState,
  episodeIndices,
  gameReducer,
  gameReducerAt,
  logEditKind,
} from './gameReducer';
import type { Action, GameState, LogEdit, ReducerAction, TeamId } from './types';
import { uid } from './uid';

/**
 * A game as a list of events that only grows. An event is a reducer action in an
 * envelope, and folding the list through the reducer gives the same game on every
 * device: nothing in the fold reads the device's clock, time zone or random numbers.
 * See "A game is a list of events" in docs/architecture.md.
 */

/** Version of the envelope and of the shape of the actions in it. */
export const EVENT_FORMAT = 1;

/**
 * Version of the rules, i.e. of what the reducer makes of an event. Bump it with any
 * change that would turn an already stored list of events into a different game.
 */
export const RULES_VERSION = 1;

/**
 * The actions about something recorded earlier. In the app they mean "the last one"
 * or a row of the log; in an event they name the event they correct.
 */
export type CorrectionAction =
  | {
      type: 'UNDO_GOAL' | 'UNDO_TURNOVER' | 'UNDO_PASS' | 'DELETE_LOG_ENTRY';
      target: string;
    }
  | {
      type: 'SET_GOAL_PLAYERS';
      target: string;
      scorerId: string | null;
      assistId: string | null;
      callahan?: boolean;
    }
  /** An event can write two rows (a call accepted as a turnover); `edit.kind` says which. */
  | { type: 'EDIT_LOG_ENTRY'; target: string; edit: LogEdit };

/**
 * Every reducer action but two: `TICK`, which the timestamps make redundant, and
 * `BACK_TO_CONFIG`, which leaves this game for a new one rather than changing it.
 */
export type RecordableAction = Exclude<Action, { type: 'TICK' | 'BACK_TO_CONFIG' }>;

/** A recordable action as an event says it: the corrections name what they correct. */
export type GameEventAction =
  Exclude<RecordableAction, { type: CorrectionAction['type'] }> | CorrectionAction;

export interface GameEvent {
  /** `EVENT_FORMAT` when it was written. */
  readonly v: number;
  /** Minted by the device that recorded it. The same id twice is the same event. */
  readonly id: string;
  /** Position in the game, from 1 and without gaps. */
  readonly order: number;
  /** Epoch ms on the clock of the device that recorded it. */
  readonly atMs: number;
  /** The control number that device held; the server refuses an old one. */
  readonly control: number;
  /** `RULES_VERSION` when it was written. */
  readonly rules: number;
  readonly action: GameEventAction;
}

/** A game rebuilt from its events, with what is needed to add the next one. */
export interface GameReplay {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
  /** Which event wrote each row of the log. Rows the clock wrote (a cap) have none. */
  readonly rowEvents: Readonly<Record<number, string>>;
  /** The goals, turnovers and passes not undone, oldest first. */
  readonly standing: readonly Standing[];
}

type Standing =
  | { kind: 'turnover' | 'pass'; event: string }
  /**
   * `before` is the game the goal was scored in, which undoing it goes back to. Like
   * the rest of a replay it comes out of the events and is never stored. Missing only
   * for a goal whose stored game did not say (see `replayFrom`).
   */
  | { kind: 'goal'; event: string; before?: GameState };

const UNDOES = { UNDO_GOAL: 'goal', UNDO_TURNOVER: 'turnover', UNDO_PASS: 'pass' } as const;

/** A game with no events yet. Its first one is `START_GAME`. */
export function emptyReplay(gameId: string): GameReplay {
  return replayFrom({ ...createInitialState(), id: gameId });
}

/**
 * A list of events that starts from `state` rather than from nothing: the setup of a
 * new game, or a game under way that was stored as state, before games were lists of
 * events. `beforeGoals` is such a game just before each of its goals. What it already
 * has gets made-up event ids, the same ones every time, so it can still be corrected.
 */
export function replayFrom(state: GameState, beforeGoals: readonly GameState[] = []): GameReplay {
  let n = 0;
  const event = () => `start-${++n}`;
  /** What was tapped in a point before this moment of it. */
  const tapped = ({ pointTurnovers, passRuns }: GameState): Standing[] =>
    Array.from({ length: pointTurnovers + 1 }, (_, i): Standing[] => [
      ...(i > 0 ? [{ kind: 'turnover' as const, event: event() }] : []),
      ...Array.from({ length: passRuns[i]?.passes ?? 0 }, () => ({
        kind: 'pass' as const,
        event: event(),
      })),
    ]).flat();
  return {
    state,
    events: [],
    rowEvents: Object.fromEntries(state.log.map((row) => [row.id, `start-row-${row.id}`])),
    standing: [
      ...state.points.flatMap((_, i): Standing[] => {
        const before = beforeGoals[i] as GameState | undefined;
        return [...(before ? tapped(before) : []), { kind: 'goal', event: event(), before }];
      }),
      ...tapped(state),
    ],
  };
}

/**
 * One tap on the device that scores: the clock is brought up to date and the action
 * goes into the list as an event, unless the rules refuse it.
 */
export function recordAction(
  replay: GameReplay,
  action: RecordableAction,
  meta: { atMs: number; control: number; id?: string },
): GameReplay {
  const event = createEvent(replay, action, meta);
  return event ? applyEvent(replay, event) : advanceClock(replay, meta.atMs);
}

/** The game at `atMs` with nothing new in it: the heartbeat, which is not an event. */
export function advanceClock(replay: GameReplay, atMs: number): GameReplay {
  const state = syncClock(replay.state, atMs);
  return state === replay.state ? replay : { ...replay, state };
}

/**
 * The event that records `action`, or null when it would change nothing: the rules
 * refuse it, or there is nothing left to correct. It is not added to the game;
 * `applyEvent` does that, here and on every other device.
 */
export function createEvent(
  replay: GameReplay,
  action: RecordableAction,
  { atMs, control, id = uid() }: { atMs: number; control: number; id?: string },
): GameEvent | null {
  const now = advanceClock(replay, atMs);
  const tapped = action.type === 'UNDO_GOAL' ? undoGoal(now, action.team) : action;
  if (tapped === null || gameReducerAt(now.state, tapped, atMs) === now.state) return null;
  const eventAction = toEventAction(now, action);
  if (eventAction === null) return null;
  return {
    v: EVENT_FORMAT,
    id,
    order: replay.events.length + 1,
    atMs,
    control,
    rules: RULES_VERSION,
    action: eventAction,
  };
}

/** Whether only a newer version of the app knows what this event means. */
export function isFromNewerVersion({ v, rules }: GameEvent): boolean {
  return v > EVENT_FORMAT || rules > RULES_VERSION;
}

/**
 * Adds an event to the game. One already in it changes nothing, so sending twice is
 * harmless. Throws when the game cannot be told correctly from here: an event is
 * missing before this one, or a newer version of the app wrote it.
 */
export function applyEvent(replay: GameReplay, event: GameEvent): GameReplay {
  if (replay.events.some((e) => e.id === event.id)) return replay;
  if (isFromNewerVersion(event))
    throw new Error(`Event ${event.id} was written by a newer version`);
  const expected = replay.events.length + 1;
  if (event.order !== expected)
    throw new Error(`Event ${event.id} has order ${event.order}, expected ${expected}`);

  const events = [...replay.events, event];
  // The clock first, so the action finds the game exactly where the scorekeeper did.
  const now = advanceClock(replay, event.atMs);
  const before = now.state;
  const action = toReducerAction(now, event.action);
  if (action === null) return { ...replay, state: before, events };
  const state = gameReducerAt(before, action, event.atMs);

  const rowEvents = { ...replay.rowEvents };
  for (let row = before.nextLogId; row < state.nextLogId; row++) rowEvents[row] = event.id;
  return {
    state,
    events,
    rowEvents,
    standing: nextStanding(replay.standing, before, state, event),
  };
}

/** The whole game from its events, in any order and with any repeats. */
export function replayGame(gameId: string, events: readonly GameEvent[]): GameReplay {
  return [...events].sort((a, b) => a.order - b.order).reduce(applyEvent, emptyReplay(gameId));
}

/** Every second up to `atMs`, which is all that the ticks left out of the list did. */
function syncClock(state: GameState, atMs: number): GameState {
  return gameReducer(state, { type: 'TICK', now: atMs });
}

function lastStanding<K extends Standing['kind']>(
  { standing }: GameReplay,
  kind: K,
): Extract<Standing, { kind: K }> | null {
  for (let i = standing.length - 1; i >= 0; i--)
    if (standing[i].kind === kind) return standing[i] as Extract<Standing, { kind: K }>;
  return null;
}

/** The reducer's own undo of the last goal, or null when there is none to go back over. */
function undoGoal(replay: GameReplay, team: TeamId): ReducerAction | null {
  const before = lastStanding(replay, 'goal')?.before;
  return before ? { type: 'UNDO_GOAL', team, before } : null;
}

/**
 * Undoing something also takes back whatever stood on it: the turnovers and passes
 * played after an undone goal, the passes of the possession an undone turnover opened.
 */
function nextStanding(
  standing: readonly Standing[],
  before: GameState,
  after: GameState,
  event: GameEvent,
): readonly Standing[] {
  const undone = (kind: Standing['kind']) =>
    standing.slice(0, standing.map((s) => s.kind).lastIndexOf(kind));
  const added = (kind: 'turnover' | 'pass') => [...standing, { kind, event: event.id }];

  if (after.points.length > before.points.length)
    return [...standing, { kind: 'goal', event: event.id, before }];
  if (after.points.length < before.points.length) return undone('goal');
  // Read off the state rather than the action: an accepted stall-out is a turnover
  // too, and deleting a turnover's row undoes it.
  if (after.pointTurnovers > before.pointTurnovers) return added('turnover');
  if (after.pointTurnovers < before.pointTurnovers) return undone('turnover');
  if (event.action.type === 'PASS' && after !== before) return added('pass');
  if (event.action.type === 'UNDO_PASS' && after !== before) return undone('pass');
  return standing;
}

function toEventAction(replay: GameReplay, action: RecordableAction): GameEventAction | null {
  const { log } = replay.state;
  switch (action.type) {
    case 'UNDO_GOAL':
    case 'UNDO_TURNOVER':
    case 'UNDO_PASS': {
      const target = lastStanding(replay, UNDOES[action.type])?.event;
      return target === undefined ? null : { type: action.type, target };
    }
    case 'SET_GOAL_PLAYERS': {
      const target = lastStanding(replay, 'goal')?.event;
      const { type, scorerId, assistId, callahan } = action;
      return target === undefined ? null : { type, target, scorerId, assistId, callahan };
    }
    case 'DELETE_LOG_ENTRY': {
      const target = replay.rowEvents[action.id];
      return target ? { type: action.type, target } : null;
    }
    case 'EDIT_LOG_ENTRY': {
      const index = log.findIndex((row) => row.id === action.id);
      if (index === -1) return null;
      // The clock writes one row that can be edited, a stoppage running past two
      // minutes. It shares its attribution with the row that opened the stoppage.
      const target =
        replay.rowEvents[action.id] ?? replay.rowEvents[log[episodeIndices(log, index)[0]].id];
      return target ? { type: action.type, target, edit: action.edit } : null;
    }
    default:
      return action;
  }
}

/** The reducer's own form of an event's action, or null when its target no longer stands. */
function toReducerAction(replay: GameReplay, action: GameEventAction): ReducerAction | null {
  const { log, points } = replay.state;
  switch (action.type) {
    case 'UNDO_GOAL':
      return lastStanding(replay, 'goal')?.event === action.target
        ? undoGoal(replay, points[points.length - 1].scoredBy)
        : null;
    case 'UNDO_TURNOVER':
    case 'UNDO_PASS':
      return lastStanding(replay, UNDOES[action.type])?.event === action.target
        ? { type: action.type }
        : null;
    case 'SET_GOAL_PLAYERS': {
      if (lastStanding(replay, 'goal')?.event !== action.target) return null;
      const { type, scorerId, assistId, callahan } = action;
      return { type, team: points[points.length - 1].scoredBy, scorerId, assistId, callahan };
    }
    case 'DELETE_LOG_ENTRY': {
      const last = log[log.length - 1];
      return last && replay.rowEvents[last.id] === action.target
        ? { type: action.type, id: last.id }
        : null;
    }
    case 'EDIT_LOG_ENTRY': {
      const row = log.find(
        (r) =>
          replay.rowEvents[r.id] === action.target &&
          logEditKind(replay.state, r) === action.edit.kind,
      );
      return row ? { type: action.type, id: row.id, edit: action.edit } : null;
    }
    default:
      return action;
  }
}
