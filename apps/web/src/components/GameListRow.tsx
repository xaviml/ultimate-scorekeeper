import type { GameListing, OrganizerGame } from '@scorekeeper/contracts';
import { clockSeconds, type GameSummary, type TeamId } from '@scorekeeper/core';
import type { ReactNode } from 'react';
import { useT } from '../i18n/useT';
import { formatDateTime, formatInGameZone, formatTime } from '../state/dateFormat';
import { formatClock } from '../state/durationFormat';
import { gameProgress, type GameProgress } from '../state/gameList';
import { WatchLink } from './WatchLink';

const PROGRESS = {
  waiting: { label: 'gameNotStarted', look: 'border-line text-chalk/60' },
  playing: { label: 'gameInProgress', look: 'border-accent text-accent' },
  left: { label: 'pastGameUnfinished', look: 'border-dashed border-chalk/40 text-chalk/60' },
  finished: { label: 'gameFinished', look: 'border-line text-chalk/60' },
} as const;

/** A game's clock and whether it is being played, at `atMs`. */
export function GameProgressTag({ summary, atMs }: { summary: GameSummary | null; atMs: number }) {
  const { t } = useT();
  const progress = gameProgress(summary, atMs);
  const { label, look } = PROGRESS[progress];
  return (
    <span className="flex shrink-0 items-center gap-2">
      {summary && progress !== 'waiting' && (
        <span data-clock className="font-clock text-lg font-semibold leading-none text-chalk">
          {formatClock(clockSeconds(summary.clock, atMs))}
        </span>
      )}
      <span
        data-progress={progress}
        className={`rounded-sm border px-1.5 py-px font-board text-[10px] uppercase tracking-wide ${look}`}
      >
        {t(label)}
      </span>
    </span>
  );
}

/**
 * The score in ink alone, one team under the other. A tournament's list has too many teams
 * for their colours to tell them apart, and together they shout louder than the scores: here
 * weight says who won, and the accent that the score may still move. Each number is beside
 * its name, so neither a long name nor a wide screen comes between them.
 */
function Score({
  summary: { teams, scores },
  progress,
}: {
  summary: GameSummary;
  progress: GameProgress;
}) {
  const over = progress === 'finished' && scores.A !== scores.B;
  return (
    <span className="mt-1.5 block space-y-0.5">
      {(['A', 'B'] as TeamId[]).map((id) => {
        const lost = over && scores[id] < scores[id === 'A' ? 'B' : 'A'];
        return (
          <span
            key={id}
            data-result={over ? (lost ? 'loss' : 'win') : undefined}
            className={`flex items-baseline gap-3 ${lost ? 'text-chalk/55' : over ? 'font-semibold' : ''}`}
          >
            <span
              className={`w-7 shrink-0 text-right font-clock text-2xl leading-7 ${
                lost ? '' : 'font-semibold'
              } ${progress === 'playing' ? 'text-accent' : progress === 'waiting' ? 'text-chalk/40' : ''}`}
            >
              {scores[id]}
            </span>
            <span className="min-w-0 break-words font-board leading-tight">{teams[id].name}</span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * A tournament's game in a list: how it stands at `atMs`, on the server's clock, and a tap
 * to open it. It says only what anyone may know; whoever shows more puts it in `children`.
 * A streamed one has a camera in the corner, beside the button rather than in it, since it
 * leads somewhere else: to the video.
 */
export function GameListRow({
  game: { id, division, summary, readable, streamUrl },
  atMs,
  under = 'division',
  onOpen,
  planned,
  children,
}: {
  game: GameListing;
  /** What is already known of a game that has not started, for whoever may be told. */
  planned?: OrganizerGame['prepared'];
  atMs: number;
  /** What the list it is in goes by. The row says the rest: its day, or its division. */
  under?: 'division' | 'day';
  onOpen: () => void;
  children?: ReactNode;
}) {
  const { t } = useT();
  const field = (summary?.field ?? planned?.field)?.trim();
  const formatStart = under === 'day' ? formatTime : formatDateTime;
  const details = [
    under === 'day' && division.name,
    field && t('field', { n: field }),
    summary &&
      summary.startedAtMs !== null &&
      formatInGameZone(formatStart, summary.startedAtMs, summary.timeZone, t),
  ].filter(Boolean);
  return (
    <div className="relative min-w-0 flex-1">
      <button
        type="button"
        data-game={id}
        className="w-full py-3 text-left active:scale-[0.99]"
        onClick={onOpen}
      >
        <span
          className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-chalk/60 ${
            streamUrl ? 'pr-10' : ''
          }`}
        >
          <GameProgressTag summary={summary} atMs={atMs} />
          {details.length > 0 && <span className="min-w-0 break-words">{details.join(' · ')}</span>}
        </span>
        {summary ? (
          <Score summary={summary} progress={gameProgress(summary, atMs)} />
        ) : planned ? (
          <span className="mt-1.5 block space-y-0.5">
            {(['A', 'B'] as TeamId[]).map((side) => (
              <span key={side} className="block break-words font-board leading-7">
                {planned.teams[side] ?? t('gameTeamRemoved')}
              </span>
            ))}
          </span>
        ) : (
          readable && <span className="block pt-1.5 text-sm text-chalk/60">{t('gameNoTeams')}</span>
        )}
        {!readable && (
          <span data-unreadable className="block pt-1.5 text-xs leading-snug text-chalk/60">
            {t('gameUnreadable')}
          </span>
        )}
        {children}
      </button>
      {streamUrl && (
        <WatchLink
          url={streamUrl}
          label={
            summary
              ? t('gameWatchStream', { match: `${summary.teams.A.name} — ${summary.teams.B.name}` })
              : undefined
          }
          className="absolute right-0 top-0"
        />
      )}
    </div>
  );
}
