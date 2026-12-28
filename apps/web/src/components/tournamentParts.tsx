import type { Tournament } from '@scorekeeper/contracts';
import { useT } from '../i18n/useT';
import { calendarDay } from '../state/dateFormat';
import { refusalKey, tournamentStatus } from '../state/tournaments';
import { bodyText, secondaryButton } from './ui';

const STATUS_LABEL = {
  preparation: 'tournamentPreparation',
  inProgress: 'tournamentInProgress',
  finished: 'tournamentFinished',
} as const;

/** Whether a tournament is still to come, being played or over, today. */
export function TournamentStatusTag({ tournament }: { tournament: Tournament }) {
  const { t } = useT();
  const status = tournamentStatus(tournament, calendarDay(Date.now()));
  return (
    <span
      data-status={status}
      className={`shrink-0 rounded-sm border px-1.5 py-px font-board text-[10px] uppercase tracking-wide ${
        status === 'inProgress' ? 'border-accent text-accent' : 'border-line text-chalk/60'
      }`}
    >
      {t(STATUS_LABEL[status])}
    </span>
  );
}

/** In place of what could not be loaded: why, and a way to try again unless it is not there. */
export function Refusal({ status, onRetry }: { status: number; onRetry: () => void }) {
  const { t } = useT();
  return (
    <>
      <p className={bodyText}>{t(refusalKey(status))}</p>
      {status !== 404 && (
        <button type="button" className={`${secondaryButton} w-full`} onClick={onRetry}>
          {t('btnRetry')}
        </button>
      )}
    </>
  );
}
