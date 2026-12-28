import { EMAIL_MAX, type InvitationSent, type TournamentStaff } from '@scorekeeper/contracts';
import { useCallback, useState, type FormEvent } from 'react';
import { useAnswer } from '../hooks/useAnswer';
import { useT } from '../i18n/useT';
import { refusalKey } from '../state/tournaments';
import {
  cancelInvitation,
  fetchOrganizers,
  invite,
  removeOrganizer,
  type Answer,
} from '../state/tournamentsApi';
import { CrossIcon, PlusIcon, PlayersIcon } from './icons';
import { Modal } from './Modal';
import { SectionCard } from './SectionCard';
import { Refusal } from './tournamentParts';
import {
  bodyText,
  cardAction,
  dangerButton,
  errorText,
  fieldLabel,
  inputClass,
  primaryButton,
  secondaryButton,
} from './ui';

type Organizer = TournamentStaff['organizers'][number];

/** A tournament's organizers and pending invitations, where any organizer manages both. */
export function TournamentOrganizers({ id, onExpired }: { id: string; onExpired: () => void }) {
  const { t } = useT();
  const load = useCallback(() => fetchOrganizers(id), [id]);
  const { answer, setAnswer, retry } = useAnswer(load, onExpired);
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<Organizer | null>(null);
  /** What the last invitation or removal came to, if it needs saying. */
  const [notice, setNotice] = useState<{ text: string; failed: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  /** Cancels an invitation or removes an organizer, and shows who is left. */
  const take = async (request: Promise<Answer<TournamentStaff>>) => {
    setBusy(true);
    setNotice(null);
    const next = await request;
    setBusy(false);
    if (next.ok) return setAnswer(next);
    if (next.status === 401) return onExpired();
    // Gone already, or whoever asks no longer organizes it: asking again says which.
    if (next.status === 404) return retry();
    setNotice({ text: t(refusalKey(next.status)), failed: true });
  };

  const sent = (email: string, { emailSent, ...staff }: InvitationSent) => {
    setAnswer({ ok: true, data: staff });
    setNotice({
      text: t(emailSent ? 'organizersSent' : 'organizersNotSent', { email }),
      failed: !emailSent,
    });
    setInviting(false);
  };

  return (
    <SectionCard
      title={t('organizersTitle')}
      icon={<PlayersIcon size="w-4 h-4" />}
      action={
        answer?.ok && (
          <button type="button" className={cardAction} onClick={() => setInviting(true)}>
            <PlusIcon size="w-3.5 h-3.5" />
            {t('organizersInvite')}
          </button>
        )
      }
    >
      {!answer ? (
        <p className={bodyText}>{t('organizersLoading')}</p>
      ) : !answer.ok ? (
        <Refusal status={answer.status} onRetry={retry} />
      ) : (
        <ul>
          {answer.data.organizers.map((organizer) => (
            <Person
              key={organizer.id}
              name={organizer.name || organizer.email}
              detail={organizer.name ? organizer.email : ''}
              tag={organizer.you ? t('organizersYou') : ''}
              removeLabel={t('organizersRemove', { email: organizer.email })}
              onRemove={organizer.you ? undefined : () => setRemoving(organizer)}
              busy={busy}
            />
          ))}
          {answer.data.invitations.map((invitation) => (
            <Person
              key={invitation.id}
              name={invitation.email}
              tag={t('organizersPending')}
              removeLabel={t('organizersCancel', { email: invitation.email })}
              onRemove={() => void take(cancelInvitation(id, invitation.id))}
              busy={busy}
            />
          ))}
        </ul>
      )}
      {notice && (
        <p role="status" className={notice.failed ? errorText : bodyText}>
          {notice.text}
        </p>
      )}

      {inviting && (
        <InviteDialog
          tournamentId={id}
          onSent={sent}
          onExpired={onExpired}
          onClose={() => setInviting(false)}
        />
      )}
      {removing && (
        <Modal title={t('organizersRemoveTitle')} onClose={() => setRemoving(null)} size="sm">
          <p className="break-words text-sm text-chalk/80">
            {t('organizersRemoveConfirm', { email: removing.email })}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className={secondaryButton} onClick={() => setRemoving(null)}>
              {t('btnCancel')}
            </button>
            <button
              type="button"
              className={dangerButton}
              onClick={() => {
                setRemoving(null);
                void take(removeOrganizer(id, removing.id));
              }}
            >
              {t('organizersRemoveButton')}
            </button>
          </div>
        </Modal>
      )}
    </SectionCard>
  );
}

function Person({
  name,
  detail = '',
  tag,
  removeLabel,
  onRemove,
  busy,
}: {
  name: string;
  detail?: string;
  tag: string;
  removeLabel: string;
  /** Missing for whoever is reading, who cannot remove themselves. */
  onRemove?: () => void;
  busy: boolean;
}) {
  return (
    <li className="flex min-h-11 items-center gap-3 border-t border-line py-1 first:border-t-0">
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm">{name}</span>
        {detail && <span className="block break-words text-xs text-chalk/60">{detail}</span>}
      </span>
      {tag && (
        <span className="shrink-0 rounded-sm border border-line px-1.5 py-px font-board text-[10px] uppercase tracking-wide text-chalk/60">
          {tag}
        </span>
      )}
      {onRemove ? (
        <button
          type="button"
          aria-label={removeLabel}
          title={removeLabel}
          className="flex h-11 w-11 shrink-0 items-center justify-center text-chalk/50 disabled:opacity-40"
          disabled={busy}
          onClick={onRemove}
        >
          <CrossIcon size="w-4 h-4" />
        </button>
      ) : (
        <span className="w-11 shrink-0" />
      )}
    </li>
  );
}

function InviteDialog({
  tournamentId,
  onSent,
  onExpired,
  onClose,
}: {
  tournamentId: string;
  onSent: (email: string, sent: InvitationSent) => void;
  onExpired: () => void;
  onClose: () => void;
}) {
  const { t, lang } = useT();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<number | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setRefused(null);
    const address = email.trim().toLowerCase();
    const answer = await invite(tournamentId, { email: address, language: lang });
    setBusy(false);
    if (answer.ok) return onSent(address, answer.data);
    setRefused(answer.status);
    if (answer.status === 401) onExpired();
  };

  const problem = (status: number) => {
    if (status === 400) return 'organizersBadEmail';
    if (status === 409) return 'organizersAlready';
    if (status === 429) return 'organizersTooMany';
    return refusalKey(status);
  };

  return (
    <Modal title={t('organizersInviteTitle')} onClose={onClose} showClose>
      <form className="space-y-4" onSubmit={(e) => void submit(e)}>
        <p className={bodyText}>{t('organizersInviteIntro')}</p>
        <label className="block">
          <span className={fieldLabel}>{t('organizeEmail')}</span>
          <input
            type="email"
            required
            autoFocus
            maxLength={EMAIL_MAX}
            className={inputClass}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {refused !== null && (
          <p role="alert" className={errorText}>
            {t(problem(refused))}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={secondaryButton} onClick={onClose}>
            {t('btnCancel')}
          </button>
          <button type="submit" className={primaryButton} disabled={busy}>
            {t('organizersSend')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
