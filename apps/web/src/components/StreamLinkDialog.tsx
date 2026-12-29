import { isStreamUrl, STREAM_URL_MAX, type OrganizerGame } from '@scorekeeper/contracts';
import { useState, type FormEvent } from 'react';
import { useT } from '../i18n/useT';
import { refusalKey } from '../state/tournaments';
import { editGame } from '../state/tournamentsApi';
import { Modal } from './Modal';
import { errorText, fieldLabel, hintText, inputClass, primaryButton, secondaryButton } from './ui';

/**
 * Where a game can be watched, which its organizers paste here. Saving it empty takes the
 * link off the game.
 */
export function StreamLinkDialog({
  tournamentId,
  game,
  onExpired,
  onClose,
}: {
  tournamentId: string;
  game: OrganizerGame;
  onExpired: () => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const [url, setUrl] = useState(game.streamUrl ?? '');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<number | null>(null);
  const typed = url.trim();
  const invalid = submitted && typed !== '' && !isStreamUrl(typed);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (typed !== '' && !isStreamUrl(typed)) return;
    setBusy(true);
    setRefused(null);
    const answer = await editGame(tournamentId, game.id, { streamUrl: typed || null });
    setBusy(false);
    // The panel's stream brings the change.
    if (answer.ok) return onClose();
    setRefused(answer.status);
    if (answer.status === 401) onExpired();
  };

  const teams = game.summary?.teams;
  return (
    <Modal title={t('streamTitle')} onClose={onClose} showClose>
      {/* The address is checked here, to say what is wrong in the app's language. */}
      <form className="space-y-4" noValidate onSubmit={(e) => void submit(e)}>
        {teams && (
          <p className="break-words font-board text-sm">
            {teams.A.name} — {teams.B.name}
          </p>
        )}
        <div>
          <label className="block">
            <span className={fieldLabel}>{t('streamLink')}</span>
            <input
              type="url"
              autoFocus
              placeholder="https://"
              maxLength={STREAM_URL_MAX}
              aria-invalid={invalid}
              className={inputClass}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>
          {invalid ? (
            <p role="alert" className={`${errorText} pt-1`}>
              {t('streamInvalid')}
            </p>
          ) : (
            <p className={hintText}>{t('streamHint')}</p>
          )}
        </div>
        {refused !== null && (
          <p role="alert" className={errorText}>
            {t(refused === 404 ? 'followNotFound' : refusalKey(refused))}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={secondaryButton} onClick={onClose}>
            {t('btnCancel')}
          </button>
          <button type="submit" className={primaryButton} disabled={busy}>
            {t('btnSave')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
