import { useCallback, useState } from 'react';
import { useAnswer } from '../hooks/useAnswer';
import { useT } from '../i18n/useT';
import { addressOf } from '../state/route';
import { refusalKey } from '../state/tournaments';
import { fetchGameLink, newGameLink, revokeGameLink } from '../state/tournamentsApi';
import { Modal } from './Modal';
import { LinkChanges, SharedLink, type LinkChange } from './SharedLink';
import { ConfirmRemoveDialog, Refusal } from './tournamentParts';
import { bodyText, errorText, hintText, primaryButton } from './ui';

/** The scorekeeper link of one game, to give out, replace or revoke. */
export function GameLinkDialog({
  tournamentId,
  gameId,
  match,
  started,
  onExpired,
  onClose,
}: {
  tournamentId: string;
  gameId: string;
  /** Who plays, to name the game. */
  match: string;
  /** Its link then lets whoever opens it watch it and take it over. */
  started: boolean;
  onExpired: () => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const load = useCallback(() => fetchGameLink(tournamentId, gameId), [tournamentId, gameId]);
  const { answer, setAnswer, retry } = useAnswer(load, onExpired);
  const [change, setChange] = useState<LinkChange | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<number | null>(null);

  /** Asks again, leaving what there is on screen until the answer comes. */
  const reload = async () => {
    const next = await load();
    setAnswer(next);
    if (!next.ok && next.status === 401) onExpired();
  };

  const create = async () => {
    setBusy(true);
    setRefused(null);
    const made = await newGameLink(tournamentId, gameId);
    if (!made.ok) setRefused(made.status);
    if (!made.ok && made.status === 401) onExpired();
    else await reload();
    setBusy(false);
  };

  if (change)
    return (
      <ConfirmRemoveDialog
        title={t(change === 'renew' ? 'shareRenewTitle' : 'shareRevokeTitle')}
        question={t(change === 'renew' ? 'gameLinkRenewConfirm' : 'shareRevokeConfirm', {
          name: match,
        })}
        confirmLabel={t(change === 'renew' ? 'shareRenew' : 'shareRevoke')}
        remove={() => (change === 'renew' ? newGameLink : revokeGameLink)(tournamentId, gameId)}
        onRemoved={() => {
          setChange(null);
          void reload();
        }}
        onExpired={onExpired}
        onClose={() => setChange(null)}
      />
    );

  const link = answer?.ok ? answer.data.link : null;
  return (
    <Modal title={t('gameLinkTitle')} onClose={onClose} size="sm" showClose>
      <p className="break-words font-board font-semibold leading-tight">{match}</p>
      {!answer ? (
        <p className={bodyText}>{t('shareLoading')}</p>
      ) : !answer.ok ? (
        <Refusal status={answer.status} onRetry={retry} />
      ) : (
        <>
          <p className={bodyText}>{t(started ? 'shareGameHint' : 'gameLinkHint')}</p>
          {refused !== null && (
            <p role="alert" className={errorText}>
              {t(refusalKey(refused))}
            </p>
          )}
          {link === null ? (
            <button
              type="button"
              className={`${primaryButton} w-full`}
              disabled={busy}
              onClick={() => void create()}
            >
              {t('shareCreate')}
            </button>
          ) : (
            <>
              {link.token === null ? (
                <p className={hintText}>{t('shareHidden')}</p>
              ) : (
                <SharedLink
                  name={match}
                  url={addressOf({ name: 'scorekeeper', token: link.token })}
                />
              )}
              <LinkChanges onChange={setChange} />
            </>
          )}
        </>
      )}
    </Modal>
  );
}
