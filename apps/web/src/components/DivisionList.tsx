import type { TournamentDivision } from '@scorekeeper/contracts';
import { useCallback, useState } from 'react';
import { useAnswer } from '../hooks/useAnswer';
import { useT } from '../i18n/useT';
import { addDivision, editDivision, fetchDivisions, removeDivision } from '../state/tournamentsApi';
import { DivisionDialog } from './DivisionDialog';
import { PencilIcon, PlayersIcon, PlusIcon, BinIcon } from './icons';
import { SectionCard } from './SectionCard';
import { TeamList } from './TeamList';
import { ConfirmRemoveDialog, Refusal } from './tournamentParts';
import { bodyText, cardAction } from './ui';

const CATEGORY_LABEL = {
  open: 'divisionOpen',
  women: 'divisionWomen',
  mixed: 'divisionMixed',
} as const;

/**
 * A tournament's divisions, on its page: each with the rules its new games are played by,
 * and its teams.
 */
export function DivisionList({
  tournamentId,
  onExpired,
}: {
  tournamentId: string;
  onExpired: () => void;
}) {
  const { t } = useT();
  const load = useCallback(() => fetchDivisions(tournamentId), [tournamentId]);
  const { answer, setAnswer, retry } = useAnswer(load, onExpired);
  /** The division in the dialog, or 'new' while adding one. */
  const [editing, setEditing] = useState<TournamentDivision | 'new' | null>(null);
  const [removing, setRemoving] = useState<TournamentDivision | null>(null);
  const divisions = answer?.ok ? answer.data : null;

  /** The list without the division `id`, and with `saved` in its place by name. */
  const replace = (id: string, saved?: TournamentDivision) =>
    setAnswer((current) => {
      if (!current?.ok) return current;
      const data = current.data.filter((d) => d.id !== id);
      if (saved) data.push(saved);
      return { ok: true, data: data.sort((a, b) => a.name.localeCompare(b.name)) };
    });

  /** What its games record, as the dialog's switches have it. */
  const recorded = ({ goals, turnovers, turnoverPlayers, passes }: TournamentDivision['stats']) => {
    const names = [
      goals && t('divisionStatGoals'),
      turnovers && t('trackTurnoversLabel'),
      turnovers && turnoverPlayers && t('divisionStatTurnoverPlayers'),
      turnovers && passes && t('trackPassesLabel'),
    ].filter(Boolean);
    return names.length > 0 ? names.join(' · ') : t('divisionScoreOnly');
  };

  const summary = ({ rules }: TournamentDivision) =>
    [
      t(CATEGORY_LABEL[rules.division]),
      t('divisionPerSide', { n: rules.lineSize }),
      ...(rules.winConditionsEnabled
        ? [t('sumPoints', { n: rules.targetScore }), `${rules.timeLimitMinutes} ${t('unitMin')}`]
        : [t('sumNoLimit')]),
      t(rules.waterBreaks.enabled ? 'divisionWaterOn' : 'divisionWaterOff'),
    ].join(' · ');

  return (
    <SectionCard
      title={t('divisionsTitle')}
      icon={<PlayersIcon size="w-4 h-4" />}
      action={
        divisions && (
          <button type="button" className={cardAction} onClick={() => setEditing('new')}>
            <PlusIcon size="w-3.5 h-3.5" />
            {t('divisionsAdd')}
          </button>
        )
      }
    >
      {!answer ? (
        <p className={bodyText}>{t('divisionsLoading')}</p>
      ) : !answer.ok ? (
        <Refusal status={answer.status} onRetry={retry} />
      ) : answer.data.length === 0 ? (
        <p className={bodyText}>{t('divisionsEmpty')}</p>
      ) : (
        <ul>
          {answer.data.map((division) => (
            <li
              key={division.id}
              data-division={division.id}
              className="space-y-2 border-t border-line py-3 first:border-t-0"
            >
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-board leading-tight">{division.name}</p>
                  <p className="pt-0.5 text-xs text-chalk/60">{summary(division)}</p>
                  <p data-division-stats className="text-xs text-chalk/60">
                    {t('statsTitle')}: {recorded(division.stats)}
                  </p>
                </div>
                <button
                  type="button"
                  className={cardAction}
                  aria-label={t('divisionEdit', { name: division.name })}
                  title={t('divisionEdit', { name: division.name })}
                  onClick={() => setEditing(division)}
                >
                  <PencilIcon size="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  className={cardAction}
                  aria-label={t('divisionRemove', { name: division.name })}
                  title={t('divisionRemove', { name: division.name })}
                  onClick={() => setRemoving(division)}
                >
                  <BinIcon size="w-3.5 h-3.5" />
                </button>
              </div>
              <TeamList
                tournamentId={tournamentId}
                divisionId={division.id}
                onExpired={onExpired}
              />
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <DivisionDialog
          division={editing === 'new' ? undefined : editing}
          save={(details) =>
            editing === 'new'
              ? addDivision(tournamentId, details)
              : editDivision(tournamentId, editing.id, details)
          }
          onSaved={(saved) => {
            replace(saved.id, saved);
            setEditing(null);
          }}
          onGone={() => editing !== 'new' && replace(editing.id)}
          onExpired={onExpired}
          onClose={() => setEditing(null)}
        />
      )}
      {removing && (
        <ConfirmRemoveDialog
          title={t('divisionRemoveTitle')}
          question={t('divisionRemoveConfirm', { name: removing.name })}
          confirmLabel={t('divisionRemoveButton')}
          blocked={t('divisionHasGames', { name: removing.name })}
          remove={() => removeDivision(tournamentId, removing.id)}
          onRemoved={() => {
            replace(removing.id);
            setRemoving(null);
          }}
          onExpired={onExpired}
          onClose={() => setRemoving(null)}
        />
      )}
    </SectionCard>
  );
}
