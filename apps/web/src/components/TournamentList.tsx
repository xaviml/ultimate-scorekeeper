import type { ReceivedInvitation, Tournament } from '@scorekeeper/contracts';
import { useState } from 'react';
import { useAnswer } from '../hooks/useAnswer';
import { navigate } from '../hooks/useRoute';
import { useT } from '../i18n/useT';
import { formatDays } from '../state/dateFormat';
import { refusalKey } from '../state/tournaments';
import {
  acceptInvitation,
  createTournament,
  fetchInvitations,
  fetchTournaments,
  type Answer,
} from '../state/tournamentsApi';
import { ChevronRightIcon, PlusIcon, TrophyIcon } from './icons';
import { SectionCard } from './SectionCard';
import { TournamentDialog } from './TournamentDialog';
import { Refusal, TournamentStatusTag } from './tournamentParts';
import { bodyText, cardAction, errorText, mainColumn, primaryButton, sideColumn } from './ui';

/** The list and what waits to join it, as one answer: a single thing to load and to retry. */
async function fetchList(): Promise<
  Answer<{ tournaments: Tournament[]; invitations: ReceivedInvitation[] }>
> {
  const [tournaments, invitations] = await Promise.all([fetchTournaments(), fetchInvitations()]);
  if (!tournaments.ok) return tournaments;
  if (!invitations.ok) return invitations;
  return { ok: true, data: { tournaments: tournaments.data, invitations: invitations.data } };
}

/**
 * The organizer's tournaments, the invitations to others', and the button that creates one:
 * cards of a page's `pageColumns`.
 */
export function TournamentList({
  active,
  onExpired,
}: {
  /** False while a tournament is open over the list, which is up to date again on the way back. */
  active: boolean;
  onExpired: () => void;
}) {
  const { t } = useT();
  const { answer, retry } = useAnswer(fetchList, onExpired, active);
  const [creating, setCreating] = useState(false);

  return (
    <>
      {answer?.ok && answer.data.invitations.length > 0 && (
        <Invitations invitations={answer.data.invitations} onExpired={onExpired} onGone={retry} />
      )}
      <SectionCard
        className={mainColumn}
        title={t('tournamentsTitle')}
        icon={<TrophyIcon size="w-4 h-4" />}
        action={
          answer?.ok && (
            <button type="button" className={cardAction} onClick={() => setCreating(true)}>
              <PlusIcon size="w-3.5 h-3.5" />
              {t('tournamentsNew')}
            </button>
          )
        }
      >
        {!answer ? (
          <p className={bodyText}>{t('tournamentsLoading')}</p>
        ) : !answer.ok ? (
          <Refusal status={answer.status} onRetry={retry} />
        ) : answer.data.tournaments.length === 0 ? (
          <p className={bodyText}>{t('tournamentsEmpty')}</p>
        ) : (
          <ul>
            {answer.data.tournaments.map((tournament) => (
              <li key={tournament.id} className="border-t border-line first:border-t-0">
                <button
                  type="button"
                  data-tournament={tournament.id}
                  className="flex w-full items-center gap-3 py-3 text-left active:scale-[0.99]"
                  onClick={() => navigate({ name: 'tournament', id: tournament.id })}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-board leading-tight">
                      {tournament.name}
                    </span>
                    <span className="block break-words pt-0.5 text-xs text-chalk/60">
                      {[formatDays(tournament.startsOn, tournament.endsOn), tournament.venue]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <TournamentStatusTag tournament={tournament} />
                  <span className="shrink-0 text-chalk/40">
                    <ChevronRightIcon size="w-4 h-4" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {creating && (
          <TournamentDialog
            save={createTournament}
            onSaved={({ id }) => {
              setCreating(false);
              navigate({ name: 'tournament', id });
            }}
            onExpired={onExpired}
            onClose={() => setCreating(false)}
          />
        )}
      </SectionCard>
    </>
  );
}

function Invitations({
  invitations,
  onExpired,
  onGone,
}: {
  invitations: ReceivedInvitation[];
  onExpired: () => void;
  /** One was no longer there to accept. */
  onGone: () => void;
}) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<number | null>(null);

  const accept = async (id: string) => {
    setBusy(true);
    setRefused(null);
    const answer = await acceptInvitation(id);
    setBusy(false);
    if (answer.ok) return navigate({ name: 'tournament', id: answer.data.id });
    if (answer.status === 401) return onExpired();
    if (answer.status === 404) return onGone();
    setRefused(answer.status);
  };

  return (
    <SectionCard
      className={sideColumn}
      title={t('invitationsTitle')}
      icon={<TrophyIcon size="w-4 h-4" />}
    >
      <ul>
        {invitations.map(({ id, tournament }) => (
          <li
            key={id}
            className="flex items-center gap-3 border-t border-line py-3 first:border-t-0"
          >
            <span className="min-w-0 flex-1">
              <span className="block break-words font-board leading-tight">{tournament.name}</span>
              <span className="block break-words pt-0.5 text-xs text-chalk/60">
                {[formatDays(tournament.startsOn, tournament.endsOn), tournament.venue]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
            <button
              type="button"
              className={`${primaryButton} shrink-0 px-4`}
              disabled={busy}
              onClick={() => void accept(id)}
            >
              {t('invitationsAccept')}
            </button>
          </li>
        ))}
      </ul>
      {refused !== null && (
        <p role="alert" className={errorText}>
          {t(refusalKey(refused))}
        </p>
      )}
    </SectionCard>
  );
}
