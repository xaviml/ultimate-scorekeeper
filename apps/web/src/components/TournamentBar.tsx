import { useT } from '../i18n/useT';
import { useGame, useTournamentGame } from '../state/gameHooks';
import { stopWords } from '../state/outboxStop';
import { isTapped } from '../state/unsentActions';

/**
 * The line under the game screen's header in a tournament's game, saying whose it is and
 * whether what is scored is getting there. It keeps one height whatever it says, so that
 * losing the connection moves nothing under the thumb. A local game has none.
 */
export function TournamentBar({ onShowUnsent }: { onShowUnsent: () => void }) {
  const { t } = useT();
  const { status: gameStatus } = useGame();
  const game = useTournamentGame();
  if (!game) return null;
  const { entry, sending } = game;
  const pending = sending?.pending.filter(isTapped).length ?? 0;

  return (
    <div
      role="status"
      data-sync={sending?.stopped ? 'stopped' : sending?.offline ? 'offline' : 'live'}
      className="h-6 lscape:h-5 shrink-0 flex border-b border-line bg-panel font-board text-xs lscape:text-[9px] font-semibold uppercase tracking-wide"
    >
      {sending?.stopped ? (
        // Its taps reach past the line, to make a thumb's worth of it.
        // Over the board's edge too: a near miss there opens the list, never scores.
        <button
          type="button"
          className="relative flex-1 bg-signal text-panel px-3 after:absolute after:inset-x-0 after:-top-1.5 after:-bottom-3.5 after:z-20"
          onClick={onShowUnsent}
        >
          {t('syncStopped', { n: pending, reason: t(stopWords(sending.stopped).title) })} ›
        </button>
      ) : sending?.offline ? (
        <span className="flex-1 self-center flex items-center justify-center gap-2 px-3">
          <span aria-hidden="true" className="w-2 h-2 rounded-full border border-chalk" />
          {t('syncOffline', { n: pending })}
        </span>
      ) : (
        <span className="flex-1 min-w-0 self-center flex items-center justify-center gap-1.5 px-3 text-chalk/60">
          {gameStatus !== 'finished' && (
            <>
              <span aria-hidden="true" className="shrink-0 w-2 h-2 rounded-full bg-accent" />
              <span className="shrink-0">{t('syncLive')} ·</span>
            </>
          )}
          {entry.tournament && <span className="truncate">{entry.tournament}</span>}
          {entry.division && (
            <span className="shrink-0 max-w-[40%] truncate">· {entry.division}</span>
          )}
        </span>
      )}
    </div>
  );
}
