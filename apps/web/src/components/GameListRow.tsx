import type { GameListing } from '@scorekeeper/contracts';
import { clockSeconds, type GameSummary } from '@scorekeeper/core';
import type { ReactNode } from 'react';
import { useT } from '../i18n/useT';
import { formatDateTime, formatInGameZone, formatTime } from '../state/dateFormat';
import { formatClock } from '../state/durationFormat';
import { gameProgress } from '../state/gameList';
import { GameScoreline } from './GameScoreline';
import { StreamIcon } from './icons';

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
 * A tournament's game in a list: how it stands at `atMs`, on the server's clock, and a tap
 * to open it. It says only what anyone may know; whoever shows more puts it in `children`.
 */
export function GameListRow({
  game: { id, division, summary, readable, streamUrl },
  atMs,
  under = 'division',
  onOpen,
  children,
}: {
  game: GameListing;
  atMs: number;
  /** What the list it is in goes by. The row says the rest: its day, or its division. */
  under?: 'division' | 'day';
  onOpen: () => void;
  children?: ReactNode;
}) {
  const { t } = useT();
  const field = summary?.field.trim();
  const formatStart = under === 'day' ? formatTime : formatDateTime;
  const details = [
    under === 'day' && division.name,
    field && t('field', { n: field }),
    summary &&
      summary.startedAtMs !== null &&
      formatInGameZone(formatStart, summary.startedAtMs, summary.timeZone, t),
  ].filter(Boolean);
  return (
    <button
      type="button"
      data-game={id}
      className="min-w-0 flex-1 py-3 text-left active:scale-[0.99]"
      onClick={onOpen}
    >
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-chalk/60">
        <GameProgressTag summary={summary} atMs={atMs} />
        {details.length > 0 && <span className="min-w-0 break-words">{details.join(' · ')}</span>}
        {streamUrl && (
          <span
            data-stream
            role="img"
            aria-label={t('gameStreamed')}
            title={t('gameStreamed')}
            className="ml-auto shrink-0 text-accent"
          >
            <StreamIcon size="w-4 h-4" />
          </span>
        )}
      </span>
      {summary ? (
        <GameScoreline teams={summary.teams} scores={summary.scores} />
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
  );
}
