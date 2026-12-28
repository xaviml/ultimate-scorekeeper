import type { Tournament } from '@scorekeeper/contracts';
import { useState } from 'react';
import { useT } from '../i18n/useT';
import { calendarDay } from '../state/dateFormat';
import { refusalKey, tournamentStatus } from '../state/tournaments';
import type { Answer } from '../state/tournamentsApi';
import { Modal } from './Modal';
import { bodyText, dangerButton, errorText, secondaryButton } from './ui';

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
export function Refusal({
  status,
  onRetry,
  notFound,
}: {
  status: number;
  onRetry: () => void;
  /** What to say when there is no such thing, to someone who is not an organizer. */
  notFound?: string;
}) {
  const { t } = useT();
  return (
    <>
      <p className={bodyText}>{status === 404 && notFound ? notFound : t(refusalKey(status))}</p>
      {status !== 404 && (
        <button type="button" className={`${secondaryButton} w-full`} onClick={onRetry}>
          {t('btnRetry')}
        </button>
      )}
    </>
  );
}

/** Asks before removing something from our server, and says why it could not. */
export function ConfirmRemoveDialog({
  title,
  question,
  confirmLabel,
  blocked,
  remove,
  onRemoved,
  onExpired,
  onClose,
}: {
  title: string;
  question: string;
  confirmLabel: string;
  /** Why it cannot be removed, when our server answers 409: there is nothing to confirm then. */
  blocked?: string;
  remove: () => Promise<Answer<null>>;
  onRemoved: () => void;
  onExpired: () => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<number | null>(null);

  const confirm = async () => {
    setBusy(true);
    setRefused(null);
    const answer = await remove();
    setBusy(false);
    // Someone else removed it first, which is what was asked for.
    if (answer.ok || answer.status === 404) return onRemoved();
    setRefused(answer.status);
    if (answer.status === 401) onExpired();
  };

  if (blocked !== undefined && refused === 409)
    return (
      <Modal title={title} onClose={onClose} size="sm">
        <p role="alert" className="text-sm text-chalk/80 break-words">
          {blocked}
        </p>
        <button type="button" className={`${secondaryButton} w-full`} onClick={onClose}>
          {t('btnOk')}
        </button>
      </Modal>
    );

  return (
    <Modal title={title} onClose={onClose} size="sm">
      <p className="text-sm text-chalk/80 break-words">{question}</p>
      {refused !== null && (
        <p role="alert" className={errorText}>
          {t(refusalKey(refused))}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={secondaryButton} onClick={onClose}>
          {t('btnCancel')}
        </button>
        <button
          type="button"
          className={dangerButton}
          disabled={busy}
          onClick={() => void confirm()}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
