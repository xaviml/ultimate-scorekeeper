import type { DivisionContents, TournamentDivision } from '@scorekeeper/contracts';
import { useCallback, useState } from 'react';
import { useAnswer } from '../hooks/useAnswer';
import { useT } from '../i18n/useT';
import { refusalKey } from '../state/tournaments';
import { addDivision, editDivision, fetchDivisions, removeDivision } from '../state/tournamentsApi';
import { DivisionDialog } from './DivisionDialog';
import { PencilIcon, PlayersIcon, PlusIcon, BinIcon } from './icons';
import { SectionCard } from './SectionCard';
import { TeamList } from './TeamList';
import { ConfirmRemoveDialog, Refusal } from './tournamentParts';
import { bodyText, cardAction, errorText } from './ui';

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
  /** The division being asked about, with what would be lost. */
  const [removing, setRemoving] = useState<{
    division: TournamentDivision;
    contents: DivisionContents;
  } | null>(null);
  /** The division whose removal is on its way, and the one that could not be removed. */
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ id: string; status: number } | null>(null);
  const divisions = answer?.ok ? answer.data : null;

  /** The list without the division `id`, and with `saved` in its place by name. */
  const replace = (id: string, saved?: TournamentDivision) =>
    setAnswer((current) => {
      if (!current?.ok) return current;
      const data = current.data.filter((d) => d.id !== id);
      if (saved) data.push(saved);
      return { ok: true, data: data.sort((a, b) => a.name.localeCompare(b.name)) };
    });

  /** Removes it straight away when nothing is lost with it, and asks otherwise. */
  const remove = async (division: TournamentDivision) => {
    setBusy(division.id);
    setFailed(null);
    const answer = await removeDivision(tournamentId, division.id);
    setBusy(null);
    if (answer.ok || answer.status === 404) return replace(division.id);
    if ('contents' in answer) return setRemoving({ division, contents: answer.contents });
    setFailed({ id: division.id, status: answer.status });
    if (answer.status === 401) onExpired();
  };

  const question = ({ division: { name }, contents: { games } }: NonNullable<typeof removing>) => {
    if (games === 0) return t('divisionRemoveConfirm', { name });
    return games === 1
      ? t('divisionRemoveGame', { name })
      : t('divisionRemoveGames', { name, n: games });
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
                  disabled={busy !== null}
                  onClick={() => void remove(division)}
                >
                  <BinIcon size="w-3.5 h-3.5" />
                </button>
              </div>
              {failed?.id === division.id && (
                <p role="alert" className={errorText}>
                  {t(refusalKey(failed.status))}
                </p>
              )}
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
          // Asked anew when there turn out to be more games than it said.
          key={removing.contents.games}
          title={t('divisionRemoveTitle')}
          question={question(removing)}
          confirmLabel={t('divisionRemoveButton')}
          remove={async () => {
            const { division, contents } = removing;
            const answer = await removeDivision(tournamentId, division.id, contents.games);
            if (!answer.ok && 'contents' in answer)
              setRemoving({ division, contents: answer.contents });
            return answer;
          }}
          onRemoved={() => {
            replace(removing.division.id);
            setRemoving(null);
          }}
          onExpired={onExpired}
          onClose={() => setRemoving(null)}
        />
      )}
    </SectionCard>
  );
}
