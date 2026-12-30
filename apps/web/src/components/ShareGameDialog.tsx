import { useCallback } from 'react';
import { useAnswer } from '../hooks/useAnswer';
import { useT } from '../i18n/useT';
import { addressOf } from '../state/route';
import { shareGameLink } from '../state/tournamentsApi';
import { Modal } from './Modal';
import { SharedLink } from './SharedLink';
import { Refusal } from './tournamentParts';
import { bodyText, hintText } from './ui';

/** A scorekeeper link has no session to run out. */
const noSession = () => {};

/** The link of the tournament game in hand, for someone else to watch it or take it over. */
export function ShareGameDialog({
  token,
  gameId,
  onClose,
}: {
  token: string;
  gameId: string;
  onClose: () => void;
}) {
  const { t } = useT();
  const load = useCallback(() => shareGameLink(token, gameId), [token, gameId]);
  const { answer, retry } = useAnswer(load, noSession);
  const link = answer?.ok ? answer.data.link : null;

  return (
    <Modal title={t('menuShareGame')} onClose={onClose} size="sm" showClose>
      {!answer ? (
        <p className={bodyText}>{t('shareLoading')}</p>
      ) : !answer.ok ? (
        <Refusal status={answer.status} onRetry={retry} />
      ) : link?.token ? (
        <>
          <p className={bodyText}>{t('shareGameHint')}</p>
          <SharedLink
            name={t('menuShareGame')}
            url={addressOf({ name: 'scorekeeper', token: link.token })}
          />
        </>
      ) : (
        <p className={hintText}>{t('shareHidden')}</p>
      )}
    </Modal>
  );
}
