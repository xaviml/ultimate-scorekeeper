import type { GameConfig } from '@scorekeeper/core';

/** The rules `GameRulesForm` edits: the part of a game's config that its four sections set. */
export type GameRules = Pick<
  GameConfig,
  | 'winConditionsEnabled'
  | 'targetScore'
  | 'timeLimitMinutes'
  | 'endCap'
  | 'halfTimeEnabled'
  | 'halfScore'
  | 'halfTimeLimitMinutes'
  | 'halfTimeBreakSeconds'
  | 'halfCap'
  | 'timeouts'
  | 'waterBreaks'
>;

/**
 * Whether the half comes before the end of the game. A half that is switched off has no
 * score to be out of range, and nor does one in a game with no target to stay under.
 */
export function isHalfScoreValid(rules: GameRules): boolean {
  return (
    !rules.halfTimeEnabled || !rules.winConditionsEnabled || rules.halfScore < rules.targetScore
  );
}
