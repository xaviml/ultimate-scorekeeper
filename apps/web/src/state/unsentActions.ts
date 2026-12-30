/**
 * What a phone scored and our server will not get, in words, to be passed on to someone
 * else: one line per thing the scorekeeper did, worded as the log does wherever the
 * action wrote a row of it.
 */
import { applyEvent, emptyReplay, playerLabel, findGamePlayer } from '@scorekeeper/core';
import type { GameEvent, GameState, LogEntry, TeamId } from '@scorekeeper/core';
import { formatClock } from './durationFormat';
import { goalPlayersDetail, goalPlayersLine, logRow } from './logText';
import type { TFunc } from '../i18n/useT';

type Kind = GameEvent['action']['type'];
type Words =
  /** As the rows it wrote in the log. */
  | 'log'
  /** Not something the scorekeeper did: the app's own, or only moving around it. */
  | null
  | 'unsentPull'
  | 'unsentPass'
  | 'unsentUndoPass'
  | 'unsentUndoTurnover'
  | 'unsentUndoGoal'
  | 'unsentGoalPlayers'
  | 'unsentLogEdited'
  | 'unsentLogDeleted'
  | 'unsentGameInfo'
  | 'unsentRoster'
  | 'unsentLine';

const WORDS: Record<Kind, Words> = {
  START_GAME: 'log',
  BEGIN_PLAY: 'log',
  PULL_THROWN: 'unsentPull',
  GOAL: 'log',
  UNDO_GOAL: 'unsentUndoGoal',
  REVEAL_NEXT_RATIO: null,
  SHOW_RATIO_SIGNAL: null,
  TIMEOUT_START: 'log',
  TIMEOUT_END: 'log',
  STOPPAGE: 'log',
  STOPPAGE_RESOLVED: 'log',
  TURNOVER: 'log',
  UNDO_TURNOVER: 'unsentUndoTurnover',
  PASS: 'unsentPass',
  UNDO_PASS: 'unsentUndoPass',
  TRAVEL: 'log',
  CALL_MADE: 'log',
  CALL_RESOLVED: 'log',
  NOTE: 'log',
  SOTG_TOGGLE: 'log',
  HALFTIME_END: 'log',
  WATER_BREAK_START: 'log',
  WATER_BREAK_END: 'log',
  SET_CAP_TARGET: 'log',
  END_GAME: 'log',
  OPEN_REPORT: null,
  BACK_TO_GAME: null,
  EDIT_GAME_INFO: 'unsentGameInfo',
  ADD_PLAYER: 'unsentRoster',
  REMOVE_PLAYER: 'unsentRoster',
  SET_PLAYER_GENDER: 'unsentRoster',
  SET_LINE: 'unsentLine',
  SET_NEXT_LINE: 'unsentLine',
  CLEAR_NEXT_LINE: 'unsentLine',
  SET_SAVED_LINES: 'unsentLine',
  SET_GOAL_PLAYERS: 'unsentGoalPlayers',
  EDIT_LOG_ENTRY: 'unsentLogEdited',
  DELETE_LOG_ENTRY: 'unsentLogDeleted',
};

/** Whether an event counts as something the scorekeeper did. */
export const isTapped = (event: GameEvent) => WORDS[event.action.type] !== null;

export interface UnsentLine {
  /** The game clock, `mm:ss`. */
  clock: string;
  text: string;
  /** How many times in a row, as passes come. */
  times: number;
}

export interface Unsent {
  /** The game as this phone has it, for its teams and score. */
  state: GameState;
  lines: UnsentLine[];
}

const other = (team: TeamId): TeamId => (team === 'A' ? 'B' : 'A');
const scoreOf = ({ scores }: GameState) => `(${scores.A}-${scores.B})`;

/**
 * @param events all of the game's, in order.
 * @param confirmed the server has those up to this order.
 */
export function unsentActions(
  gameId: string,
  events: readonly GameEvent[],
  confirmed: number,
  t: TFunc,
): Unsent {
  let replay = emptyReplay(gameId);
  const steps = events.map((event) => {
    const before = replay;
    replay = applyEvent(replay, event);
    return { event, before, after: replay };
  });
  const last = replay.state;

  const rowText = (state: GameState, entry: LogEntry) => {
    const row = logRow(state, entry, t);
    // A goal's line says who was named since, and how long the point took says nothing here.
    if (entry.type === 'goal')
      return `${row.event} (${row.score})${goalPlayersDetail(state, entry, t)}`;
    return row.detail ? `${row.event} — ${row.detail}` : row.event;
  };

  const lines: UnsentLine[] = [];
  for (const { event, before, after } of steps) {
    const { action } = event;
    const words = WORDS[action.type];
    if (event.order <= confirmed || words === null) continue;
    const written = after.state.log.filter((row) => row.id >= before.state.nextLogId);
    const teamName = (team: TeamId | null) => (team ? last.config.teams[team].name : '');
    const withTeam = (label: string, team: TeamId | null) =>
      team ? `${label} — ${teamName(team)}` : label;
    const scorer = before.state.points[before.state.points.length - 1]?.scoredBy ?? null;

    let text: string;
    switch (action.type) {
      case 'GOAL': {
        // As the log has it now, with the players named after it.
        const rows = last.log.filter((row) => replay.rowEvents[row.id] === event.id);
        const goal = rows.find((row) => row.type === 'goal');
        text = goal
          ? rowText(last, goal)
          : `${withTeam(t('event_goal'), action.team)} ${scoreOf(after.state)}`;
        break;
      }
      case 'UNDO_GOAL':
        text = `${withTeam(t('unsentUndoGoal'), scorer)} ${scoreOf(after.state)}`;
        break;
      case 'PASS':
      case 'UNDO_PASS':
        text = withTeam(t(words as 'unsentPass'), before.state.possessionTeam);
        break;
      case 'UNDO_TURNOVER':
        // The team that is given the disc back.
        text = withTeam(
          t('unsentUndoTurnover'),
          before.state.possessionTeam && other(before.state.possessionTeam),
        );
        break;
      case 'SET_GOAL_PLAYERS': {
        if (!scorer) continue;
        const { scorerId, assistId, callahan } = action;
        const entry: LogEntry = {
          id: 0,
          type: 'goal',
          gameSeconds: 0,
          atMs: 0,
          team: scorer,
          scorerId: scorerId ?? undefined,
          assistId: assistId ?? undefined,
          callahan,
        };
        const players =
          goalPlayersLine(after.state, entry, t) ||
          playerLabel(findGamePlayer(after.state, scorer, scorerId ?? undefined));
        text = [withTeam(t('unsentGoalPlayers'), scorer), players].filter(Boolean).join(': ');
        break;
      }
      case 'EDIT_LOG_ENTRY':
      case 'DELETE_LOG_ENTRY': {
        const { state, rowEvents } = action.type === 'EDIT_LOG_ENTRY' ? after : before;
        const row = state.log.find((r) => rowEvents[r.id] === action.target);
        const label = t(words as 'unsentLogEdited');
        text = row ? `${label}: ${rowText(state, row)}` : label;
        break;
      }
      default:
        if (words !== 'log') text = t(words);
        else if (written.length) text = written.map((row) => rowText(after.state, row)).join('; ');
        else continue;
    }

    const previous = lines[lines.length - 1];
    if (previous?.text === text) previous.times += 1;
    else lines.push({ clock: formatClock(after.state.gameSeconds), text, times: 1 });
  }
  return { state: last, lines };
}
