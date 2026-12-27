import { gameReducer } from '../gameReducer';
import type { Action, GameState } from '../types';

/** The game each point's goal was scored in, by game and number of the point. */
const beforeGoals = new Map<string, GameState>();

/**
 * `gameReducer` for tests that fold taps over a state: it remembers the game before
 * each goal, which is what an undo goes back to and what the list of events supplies
 * in the app (see gameEvent.ts).
 */
export function play(state: GameState, action: Action): GameState {
  const goal = (point: number) => `${state.id}:${point}`;
  if (action.type === 'UNDO_GOAL') {
    const before = beforeGoals.get(goal(state.points.length));
    return before ? gameReducer(state, { ...action, before }) : state;
  }
  const next = gameReducer(state, action);
  if (next.points.length > state.points.length) beforeGoals.set(goal(next.points.length), state);
  return next;
}
