import {
  TOURNAMENT_FIRST_DAY,
  TOURNAMENT_NAME_MAX,
  TOURNAMENT_VENUE_MAX,
  type Tournament,
  type TournamentDetails,
} from '@scorekeeper/contracts';
import { useState, type FormEvent } from 'react';
import { useT } from '../i18n/useT';
import { refusalKey } from '../state/tournaments';
import type { Answer } from '../state/tournamentsApi';
import { Modal } from './Modal';
import { errorText, fieldLabel, inputClass, primaryButton, secondaryButton } from './ui';

/** Four digits for the year: without a limit, browsers let it have six. */
const LAST_DAY = '9999-12-31';

/**
 * A tournament's details, to create it or to edit them. Nothing is kept until our server
 * has taken it: a refusal leaves the dialog as it was, with the reason, to try again.
 */
export function TournamentDialog({
  tournament,
  save,
  onSaved,
  onExpired,
  onClose,
}: {
  /** The one being edited. Without it, the dialog creates one. */
  tournament?: Tournament;
  save: (details: TournamentDetails) => Promise<Answer<Tournament>>;
  onSaved: (saved: Tournament) => void;
  onExpired: () => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const [name, setName] = useState(tournament?.name ?? '');
  const [startsOn, setStartsOn] = useState(tournament?.startsOn ?? '');
  const [endsOn, setEndsOn] = useState(tournament?.endsOn ?? '');
  const [venue, setVenue] = useState(tournament?.venue ?? '');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<number | null>(null);
  const endsBeforeStart = startsOn !== '' && endsOn !== '' && endsOn < startsOn;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setRefused(null);
    const answer = await save({ name: name.trim(), startsOn, endsOn, venue: venue.trim() || null });
    setBusy(false);
    if (answer.ok) return onSaved(answer.data);
    setRefused(answer.status);
    if (answer.status === 401) onExpired();
  };

  return (
    <Modal
      title={t(tournament ? 'tournamentEditTitle' : 'tournamentNewTitle')}
      onClose={onClose}
      showClose
    >
      <form className="space-y-4" onSubmit={(e) => void submit(e)}>
        <label className="block">
          <span className={fieldLabel}>{t('tournamentName')}</span>
          <input
            required
            autoFocus
            // Not only spaces.
            pattern=".*\S.*"
            maxLength={TOURNAMENT_NAME_MAX}
            className={inputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div>
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-3">
            <label className="block min-w-0">
              <span className={fieldLabel}>{t('tournamentStartsOn')}</span>
              <input
                type="date"
                required
                min={TOURNAMENT_FIRST_DAY}
                max={LAST_DAY}
                className={inputClass}
                value={startsOn}
                onChange={(e) => setStartsOn(e.target.value)}
              />
            </label>
            <label className="block min-w-0">
              <span className={fieldLabel}>{t('tournamentEndsOn')}</span>
              <input
                type="date"
                required
                min={startsOn || TOURNAMENT_FIRST_DAY}
                max={LAST_DAY}
                aria-invalid={endsBeforeStart}
                className={inputClass}
                value={endsOn}
                onChange={(e) => setEndsOn(e.target.value)}
              />
            </label>
          </div>
          {endsBeforeStart && (
            <p role="alert" className={`${errorText} pt-1`}>
              {t('tournamentEndsBeforeStart')}
            </p>
          )}
        </div>
        <label className="block">
          <span className={fieldLabel}>{t('tournamentVenueOptional')}</span>
          <input
            maxLength={TOURNAMENT_VENUE_MAX}
            className={inputClass}
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
          />
        </label>
        {refused !== null && (
          <p role="alert" className={errorText}>
            {t(refusalKey(refused))}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={secondaryButton} onClick={onClose}>
            {t('btnCancel')}
          </button>
          <button type="submit" className={primaryButton} disabled={busy || endsBeforeStart}>
            {t(tournament ? 'btnSave' : 'tournamentCreate')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
