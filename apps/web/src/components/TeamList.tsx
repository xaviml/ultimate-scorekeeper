import type { TournamentTeam } from '@scorekeeper/contracts';
import { useCallback, useState } from 'react';
import { useAnswer } from '../hooks/useAnswer';
import { useT } from '../i18n/useT';
import { addTeam, editTeam, fetchTeams, removeTeam } from '../state/tournamentsApi';
import { ChevronRightIcon, PlusIcon } from './icons';
import { TeamDialog } from './TeamDialog';
import { Refusal } from './tournamentParts';
import { bodyText, cardAction, teamOutline } from './ui';

/** A division's teams, under it on the tournament page. */
export function TeamList({
  tournamentId,
  divisionId,
  onExpired,
}: {
  tournamentId: string;
  divisionId: string;
  onExpired: () => void;
}) {
  const { t } = useT();
  const load = useCallback(() => fetchTeams(tournamentId, divisionId), [tournamentId, divisionId]);
  const { answer, setAnswer, retry } = useAnswer(load, onExpired);
  /** The team in the dialog, or 'new' while adding one. */
  const [editing, setEditing] = useState<TournamentTeam | 'new' | null>(null);

  /** The list without the team `id`, and with `saved` in its place by name. */
  const replace = (id: string, saved?: TournamentTeam) =>
    setAnswer((current) => {
      if (!current?.ok) return current;
      const data = current.data.filter((team) => team.id !== id);
      if (saved) data.push(saved);
      return { ok: true, data: data.sort((a, b) => a.name.localeCompare(b.name)) };
    });

  if (!answer) return <p className={bodyText}>{t('teamsLoading')}</p>;
  if (!answer.ok)
    return answer.status === 404 ? (
      <p className={bodyText}>{t('divisionGone')}</p>
    ) : (
      <Refusal status={answer.status} onRetry={retry} />
    );

  return (
    <div className="space-y-2">
      {answer.data.length > 0 && (
        <ul className="space-y-1">
          {answer.data.map((team) => (
            <li key={team.id} data-team-row={team.id}>
              <button
                type="button"
                className="flex w-full min-h-11 items-center gap-3 rounded-md bg-pitch px-3 py-2 text-left active:scale-[0.99]"
                onClick={() => setEditing(team)}
              >
                <span
                  aria-hidden="true"
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: team.color, ...teamOutline(team.color) }}
                />
                <span className="min-w-0 flex-1 break-words font-board leading-tight">
                  {team.name}
                </span>
                <span className="shrink-0 text-xs text-chalk/60">
                  {team.players.length === 1
                    ? t('teamsPlayerCountOne')
                    : t('teamsPlayerCount', { n: team.players.length })}
                </span>
                <ChevronRightIcon size="w-3 h-3 shrink-0 text-chalk/40" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className={cardAction} onClick={() => setEditing('new')}>
        <PlusIcon size="w-3.5 h-3.5" />
        {t('teamsAddTeam')}
      </button>

      {editing && (
        <TeamDialog
          team={editing === 'new' ? undefined : editing}
          others={answer.data.filter((team) => team !== editing)}
          save={(details) =>
            editing === 'new'
              ? addTeam(tournamentId, divisionId, details)
              : editTeam(tournamentId, divisionId, editing.id, details)
          }
          remove={() =>
            editing === 'new'
              ? Promise.resolve({ ok: true, data: null })
              : removeTeam(tournamentId, divisionId, editing.id)
          }
          onSaved={(saved) => {
            replace(saved.id, saved);
            setEditing(null);
          }}
          onRemoved={() => {
            if (editing !== 'new') replace(editing.id);
            setEditing(null);
          }}
          onGone={() => editing !== 'new' && replace(editing.id)}
          onExpired={onExpired}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
