import { describe, expect, it } from 'vitest';
import {
  applyEvent,
  createEvent,
  emptyReplay,
  gameReducer,
  type Action,
  type GameReplay,
  type GameState,
  type LogEntry,
} from '@scorekeeper/core';
import { decodeGamePayload } from '../state/sharePayload';
import payloads from './realGames.json';

/**
 * Five tournament games scored with the app and shared as links, rebuilt from events.
 * Names, numbers and dates were replaced; every time, score and clock is as recorded.
 *
 * A shared game carries its state, not the taps behind it, so the taps are recovered
 * from the log. What the log does not have is filled in where it cannot matter: a pull
 * is placed by its point's duration, passes at the start of their possession, and
 * who scored right after the goal.
 */

type Recordable = Parameters<typeof createEvent>[1];
interface Tap {
  atMs: number;
  action: Recordable;
}

/**
 * The mis-taps undone in each game. An undo takes its rows out of the log, but leaves a
 * gap in their numbers and the seconds it lasted in the point's possession times: this is
 * what those two say. `before` is the row after the gap.
 */
const UNDONE: { before: number; seconds: number; what: 'turnover' | 'twoTurnovers' | 'goal' }[][] =
  [
    [
      { before: 53, seconds: 25, what: 'turnover' },
      { before: 60, seconds: 4, what: 'goal' }, // it reached half-time, hence two rows
    ],
    [
      { before: 61, seconds: 30, what: 'twoTurnovers' },
      { before: 70, seconds: 43, what: 'turnover' },
    ],
    [
      { before: 20, seconds: 3, what: 'turnover' },
      { before: 49, seconds: 3, what: 'turnover' },
    ],
    [
      { before: 8, seconds: 2, what: 'twoTurnovers' },
      { before: 18, seconds: 2, what: 'turnover' },
    ],
    [{ before: 25, seconds: 4, what: 'twoTurnovers' }],
  ];

function tapsOf(game: GameState, undone: (typeof UNDONE)[number]): Tap[] {
  const { log, config } = game;
  // Seconds of the game clock all end on the same millisecond of the device's clock.
  const phase = game.clockAnchorMs! % 1000;
  const second = (atMs: number) => Math.floor((atMs - phase) / 1000);
  /** A row written on the exact end of a second is the clock's own: nobody tapped it. */
  const byClock = (row: LogEntry) => (row.atMs - phase) % 1000 === 0;

  // The app does not yet bring the clock up to date before each tap, so a tap could land
  // before the heartbeat due and be logged one second behind. Such a tap is moved back
  // into the second it was logged in, which is the one the scorekeeper was looking at.
  let paused = 0;
  const lead = log.map((row) => {
    if (row.type === 'pauseEnd') paused += row.resolutionSeconds!;
    return second(row.atMs) - paused - row.gameSeconds;
  });
  const onTime = Math.min(...lead.slice(1));
  const tapMs = (i: number) =>
    lead[i] > onTime && i > 0 ? second(log[i].atMs) * 1000 + phase - 1 : log[i].atMs;

  const taps: Tap[] = [];
  const kickoff = log[0];
  const scheduled = byClock(kickoff);
  const startMs = second(kickoff.atMs) * 1000 + phase - 60_000;
  taps.push({
    atMs: startMs,
    action: { type: 'START_GAME', config, startingAtMs: scheduled ? kickoff.atMs : undefined },
  });
  if (!scheduled) taps.push({ atMs: kickoff.atMs, action: { type: 'BEGIN_PLAY' } });

  let point = 0;
  /** Which possession of the point is in progress, null between points. */
  let possession: number | null = null;
  const startPossession = (index: number, atMs: number) => {
    possession = index;
    const passes = game.points[point]?.passRuns?.[index]?.passes ?? 0;
    for (let n = 0; n < passes; n++) taps.push({ atMs, action: { type: 'PASS' } });
  };
  const pull = (atMs: number) => {
    taps.push({ atMs, action: { type: 'PULL_THROWN' } });
    startPossession(0, atMs);
  };

  for (let i = 1; i < log.length; i++) {
    const row = log[i];
    const atMs = tapMs(i);
    const tap = (action: Recordable) => taps.push({ atMs, action });

    if (row.type === 'latePull') {
      pull(atMs);
    } else if (possession === null) {
      // The first thing logged in a point: the pull came before it.
      const goal = log.slice(i).find((r) => r.type === 'goal');
      const startedAt = goal && goal.gameSeconds - goal.pointSeconds!;
      if (startedAt !== undefined && startedAt <= row.gameSeconds && row.type !== 'pauseStart')
        pull(second(atMs) * 1000 + phase - (row.gameSeconds - startedAt) * 1000);
    }
    const mistake = undone.find((u) => u.before === row.id);
    if (mistake) {
      const madeMs = atMs - mistake.seconds * 1000;
      if (mistake.what === 'goal') {
        taps.push({ atMs: madeMs, action: { type: 'GOAL', team: 'A' } });
        tap({ type: 'UNDO_GOAL', team: 'A' });
      } else {
        taps.push({ atMs: madeMs, action: { type: 'TURNOVER' } });
        if (mistake.what === 'twoTurnovers') {
          tap({ type: 'TURNOVER' });
          tap({ type: 'UNDO_TURNOVER' });
        }
        tap({ type: 'UNDO_TURNOVER' });
      }
    }
    if (byClock(row)) continue;

    switch (row.type) {
      case 'latePull':
        break;
      case 'goal': {
        tap({ type: 'GOAL', team: row.team! });
        const { scorerId = null, assistId = null, callahan } = row;
        if (scorerId || assistId || callahan)
          tap({ type: 'SET_GOAL_PLAYERS', team: row.team!, scorerId, assistId, callahan });
        point++;
        possession = null;
        break;
      }
      case 'turnover':
        tap({ type: 'TURNOVER', turnoverId: row.turnoverId, defenseId: row.defenseId });
        startPossession(possession! + 1, atMs);
        break;
      case 'timeout':
        tap({ type: 'TIMEOUT_START', team: row.team! });
        break;
      case 'timeoutEnd':
        tap({ type: 'TIMEOUT_END' });
        break;
      case 'halftimeEnd':
        tap({ type: 'HALFTIME_END' });
        break;
      case 'stoppage':
        tap({
          type: 'STOPPAGE',
          kind: row.stoppageKind!,
          team: row.stoppagePlayers?.length ? undefined : row.team,
          players: row.stoppagePlayers,
        });
        break;
      case 'stoppageResolved':
        tap({ type: 'STOPPAGE_RESOLVED' });
        break;
      case 'call':
        tap({ type: 'CALL_MADE', kind: row.callKind!, team: row.team });
        break;
      case 'callResolved':
        tap({ type: 'CALL_RESOLVED', resolution: row.resolution! });
        break;
      case 'pauseStart':
        tap(
          log[i + 1].type === 'gameEnd'
            ? { type: 'END_GAME' }
            : { type: 'SOTG_TOGGLE', silent: true },
        );
        break;
      case 'pauseEnd':
        tap({ type: 'SOTG_TOGGLE' });
        break;
      case 'halftimeStart':
      case 'gameEnd':
        break; // written by the goal, or by END_GAME
      default:
        throw new Error(`No tap known for a ${row.type} row`);
    }
  }
  if (game.status === 'finished' && game.phase === 'report')
    taps.push({ atMs: game.clockAnchorMs!, action: { type: 'OPEN_REPORT' } });
  return taps;
}

/** Records every tap as an event, as the app will, and rebuilds the game from the list. */
function rebuild(game: GameState, undone: (typeof UNDONE)[number]): GameReplay {
  let recorded = emptyReplay(game.id);
  for (const { action, atMs } of tapsOf(game, undone)) {
    const event = createEvent(recorded, action, { atMs, control: 1 });
    if (!event) throw new Error(`${action.type} was refused at ${recorded.state.gameSeconds} s`);
    recorded = applyEvent(recorded, event);
  }
  const sent = JSON.parse(JSON.stringify(recorded.events)) as typeof recorded.events;
  return sent.reduce(applyEvent, emptyReplay(game.id));
}

describe('real games', () => {
  it.each(payloads.map((payload, i) => [i + 1, payload] as const))(
    'game %i is rebuilt from its events exactly as it was shared',
    async (n, payload) => {
      const decoded = await decodeGamePayload(payload);
      if (!decoded.ok) throw new Error(decoded.reason);
      const real = decoded.game;

      const tick: Action = { type: 'TICK', now: real.clockAnchorMs! };
      const state = gameReducer(rebuild(real, UNDONE[n - 1]).state, tick);
      // A shared game leaves out the undo stack.
      const rebuilt = JSON.parse(JSON.stringify({ ...state, history: undefined })) as GameState;

      // The taps moved back to their second are the only difference, by under a second.
      rebuilt.log.forEach((row, i) =>
        expect(Math.abs(row.atMs - real.log[i].atMs)).toBeLessThan(1000),
      );
      const timeless = (g: GameState) => ({ ...g, log: g.log.map((row) => ({ ...row, atMs: 0 })) });
      expect(timeless(rebuilt)).toEqual(timeless(real));
    },
  );
});
