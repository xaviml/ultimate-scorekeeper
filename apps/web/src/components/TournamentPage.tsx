import { useCallback, useState, type ReactNode } from 'react';
import { useAnswer } from '../hooks/useAnswer';
import { usePreservedScroll } from '../hooks/usePreservedScroll';
import { back, navigate } from '../hooks/useRoute';
import { useT } from '../i18n/useT';
import { formatDays } from '../state/dateFormat';
import { editTournament, fetchTournament, removeTournament } from '../state/tournamentsApi';
import { DivisionList } from './DivisionList';
import { BinIcon, ChevronRightIcon, LinkIcon, PencilIcon, PlayIcon, TrophyIcon } from './icons';
import { PageHeader } from './PageHeader';
import { SectionCard } from './SectionCard';
import { TournamentDialog } from './TournamentDialog';
import { TournamentOrganizers } from './TournamentOrganizers';
import { ConfirmRemoveDialog, Refusal, TournamentStatusTag } from './tournamentParts';
import {
  bodyText,
  cardAction,
  fieldLabel,
  mainColumn,
  narrowBody,
  pageBody,
  pageClass,
  pageColumns,
  sideColumn,
  specTitle,
} from './ui';

/**
 * One tournament (/organize/<id>), where its organizers edit its details, divisions and
 * organizers, find its games and links, and delete it.
 */
export function TournamentPage({
  id,
  covered,
  onExpired,
}: {
  id: string;
  /** A page opened from this one is over it. */
  covered: boolean;
  onExpired: () => void;
}) {
  const { t } = useT();
  const load = useCallback(() => fetchTournament(id), [id]);
  const { answer, setAnswer, retry } = useAnswer(load, onExpired);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const tournament = answer?.ok ? answer.data : null;
  usePreservedScroll(covered);
  const toList = () => back({ name: 'organize', failed: false });

  return (
    <div hidden={covered} className={`${pageClass} pb-10`}>
      <PageHeader
        title={tournament?.name ?? t('tournamentTitle')}
        backLabel={t('btnBack')}
        onBack={toList}
      />
      {tournament ? (
        <div className={pageBody}>
          <div className={pageColumns}>
            <SectionCard
              className={sideColumn}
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
              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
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
            <PageRow
              icon={<PlayIcon size="w-4 h-4" />}
              title={t('gamesTitle')}
              intro={t('gamesIntro')}
              onOpen={() => navigate({ name: 'tournamentGames', id })}
            />
            <PageRow
              icon={<LinkIcon size="w-4 h-4" />}
              title={t('shareTitle')}
              intro={t('shareIntro')}
              onOpen={() => navigate({ name: 'tournamentShare', id })}
            />
            <div className={mainColumn}>
              <DivisionList tournamentId={id} onExpired={onExpired} />
            </div>
            <div className={`${sideColumn} space-y-4`}>
              <TournamentOrganizers id={id} onExpired={onExpired} />
              <button
                type="button"
                className="mx-auto flex min-h-11 items-center gap-1.5 px-3 text-xs text-danger active:scale-[0.99]"
                onClick={() => setRemoving(true)}
              >
                <BinIcon size="w-3.5 h-3.5" />
                {t('tournamentDelete')}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className={narrowBody}>
          <SectionCard>
            {answer && !answer.ok ? (
              <Refusal status={answer.status} onRetry={retry} />
            ) : (
              <p className={bodyText}>{t('tournamentLoading')}</p>
            )}
          </SectionCard>
        </div>
      )}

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
      {removing && tournament && (
        <ConfirmRemoveDialog
          title={t('tournamentDeleteTitle')}
          question={t('tournamentDeleteConfirm', { name: tournament.name })}
          confirmLabel={t('tournamentDelete')}
          blocked={t('tournamentHasGames', { name: tournament.name })}
          remove={() => removeTournament(id)}
          onRemoved={toList}
          onExpired={onExpired}
          onClose={() => setRemoving(false)}
        />
      )}
    </div>
  );
}

/** A card that opens one of the tournament's other pages. */
function PageRow({
  icon,
  title,
  intro,
  onOpen,
}: {
  icon: ReactNode;
  title: string;
  intro: string;
  onOpen: () => void;
}) {
  return (
    <SectionCard className={sideColumn}>
      <button
        type="button"
        className="flex w-full items-center gap-3 text-left active:scale-[0.99]"
        onClick={onOpen}
      >
        <span className={`${specTitle} flex items-center gap-2`}>
          {icon}
          {title}
        </span>
        <span className="min-w-0 flex-1 text-xs text-chalk/60">{intro}</span>
        <span className="shrink-0 text-chalk/40">
          <ChevronRightIcon size="w-4 h-4" />
        </span>
      </button>
    </SectionCard>
  );
}
