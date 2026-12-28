import { useCallback, useState } from 'react';
import { useAnswer } from '../hooks/useAnswer';
import { back } from '../hooks/useRoute';
import { useT } from '../i18n/useT';
import { formatDays } from '../state/dateFormat';
import { editTournament, fetchTournament } from '../state/tournamentsApi';
import { DivisionList } from './DivisionList';
import { PencilIcon, TrophyIcon } from './icons';
import { PageHeader } from './PageHeader';
import { SectionCard } from './SectionCard';
import { TournamentDialog } from './TournamentDialog';
import { TournamentOrganizers } from './TournamentOrganizers';
import { Refusal, TournamentStatusTag } from './tournamentParts';
import { bodyText, cardAction, fieldLabel, screenClass } from './ui';

/** One tournament (/organize/<id>), where its organizers edit its details, divisions and organizers. */
export function TournamentPage({ id, onExpired }: { id: string; onExpired: () => void }) {
  const { t } = useT();
  const load = useCallback(() => fetchTournament(id), [id]);
  const { answer, setAnswer, retry } = useAnswer(load, onExpired);
  const [editing, setEditing] = useState(false);
  const tournament = answer?.ok ? answer.data : null;

  return (
    <div className={screenClass}>
      <PageHeader
        title={tournament?.name ?? t('tournamentTitle')}
        backLabel={t('btnBack')}
        onBack={() => back({ name: 'organize', failed: false })}
      />
      {tournament ? (
        <>
          <SectionCard
            title={t('tournamentDetails')}
            icon={<TrophyIcon size="w-4 h-4" />}
            action={
              <button type="button" className={cardAction} onClick={() => setEditing(true)}>
                <PencilIcon size="w-3.5 h-3.5" />
                {t('tournamentEdit')}
              </button>
            }
          >
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 break-words font-board text-lg leading-tight">
                {tournament.name}
              </p>
              <TournamentStatusTag tournament={tournament} />
            </div>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className={fieldLabel}>{t('tournamentDates')}</dt>
                <dd className="text-sm">{formatDays(tournament.startsOn, tournament.endsOn)}</dd>
              </div>
              {tournament.venue && (
                <div className="min-w-0">
                  <dt className={fieldLabel}>{t('tournamentVenue')}</dt>
                  <dd className="break-words text-sm">{tournament.venue}</dd>
                </div>
              )}
            </dl>
          </SectionCard>
          <DivisionList tournamentId={id} onExpired={onExpired} />
        </>
      ) : (
        <SectionCard>
          {answer && !answer.ok ? (
            <Refusal status={answer.status} onRetry={retry} />
          ) : (
            <p className={bodyText}>{t('tournamentLoading')}</p>
          )}
        </SectionCard>
      )}

      {tournament && <TournamentOrganizers id={id} onExpired={onExpired} />}

      {editing && tournament && (
        <TournamentDialog
          tournament={tournament}
          save={(details) => editTournament(id, details)}
          onSaved={(data) => {
            setAnswer({ ok: true, data });
            setEditing(false);
          }}
          onExpired={onExpired}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}
