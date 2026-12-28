import type { GameState, TeamId } from '@scorekeeper/core';
import { contrastText, teamOutline } from './ui';

/** The score of a game in a list, each team's in its own colour, as the report paints it. */
export function GameScoreline({
  teams,
  scores,
}: Pick<GameState, 'scores'> & { teams: Record<TeamId, { name: string; color: string }> }) {
  return (
    <div className="flex items-center gap-2 mt-1.5">
      {(['A', 'B'] as TeamId[]).map((id, i) => (
        <div
          key={id}
          className={`flex-1 min-w-0 flex items-center gap-2 ${
            i === 1 ? 'flex-row-reverse text-right' : ''
          }`}
        >
          <span
            className="w-10 shrink-0 text-center font-clock text-2xl font-semibold rounded py-0.5"
            style={{
              backgroundColor: teams[id].color,
              ...teamOutline(teams[id].color),
              color: contrastText(teams[id].color),
            }}
          >
            {scores[id]}
          </span>
          {/* Wrapped rather than truncated: a club name is how a game is recognised in
              a list, and half of one identifies nothing. The row grows a line instead. */}
          <span className="min-w-0 font-board leading-tight break-words">{teams[id].name}</span>
        </div>
      ))}
    </div>
  );
}
