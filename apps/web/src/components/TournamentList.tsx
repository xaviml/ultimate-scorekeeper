import { useState } from 'react';
import { useAnswer } from '../hooks/useAnswer';
import { navigate } from '../hooks/useRoute';
import { useT } from '../i18n/useT';
import { formatDays } from '../state/dateFormat';
import { createTournament, fetchTournaments } from '../state/tournamentsApi';
import { ChevronRightIcon, PlusIcon, TrophyIcon } from './icons';
import { SectionCard } from './SectionCard';
import { TournamentDialog } from './TournamentDialog';
import { Refusal, TournamentStatusTag } from './tournamentParts';
import { bodyText, cardAction } from './ui';

/** The organizer's tournaments, and the button that creates one. */
export function TournamentList({
  active,
  onExpired,
}: {
  /** False while a tournament is open over the list, which is up to date again on the way back. */
  active: boolean;
  onExpired: () => void;
}) {
  const { t } = useT();
  const { answer, retry } = useAnswer(fetchTournaments, onExpired, active);
  const [creating, setCreating] = useState(false);

  return (
    <SectionCard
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
      ) : answer.data.length === 0 ? (
        <p className={bodyText}>{t('tournamentsEmpty')}</p>
      ) : (
        <ul>
          {answer.data.map((tournament) => (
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
  );
}
