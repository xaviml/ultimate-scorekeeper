import type { TeamDetails, TournamentTeam } from '@scorekeeper/contracts';
import { defaultConfig, teamNameCase, uid } from '@scorekeeper/core';
import type { Gender, PlayerInfo } from '@scorekeeper/core';
import { useState } from 'react';
import { useT } from '../i18n/useT';
import { normalizeTeamName } from '../state/rosterStorage';
import { refusalKey } from '../state/tournaments';
import type { Answer } from '../state/tournamentsApi';
import { Modal } from './Modal';
import { PlayerRosterEditor } from './PlayerRosterEditor';
import { RosterImportDialog } from './RosterImportDialog';
import { TeamColorPicker } from './TeamColorPicker';
import { ConfirmRemoveDialog } from './tournamentParts';
import {
  dialogFooter,
  errorText,
  fieldLabel,
  hintText,
  inputClass,
  primaryButton,
  secondaryButton,
} from './ui';

/** The colours a new team starts with, alternating so two new teams are told apart. */
const NEW_TEAM_COLORS = [defaultConfig.teams.A.color, defaultConfig.teams.B.color];

/**
 * A team of a division: its name, colour and roster, to add it, or to edit or remove it.
 * As with the division, nothing is kept until our server has taken it.
 */
export function TeamDialog({
  team,
  others,
  save,
  remove,
  onSaved,
  onRemoved,
  onGone,
  onExpired,
  onClose,
}: {
  /** The one being edited. Without it, the dialog adds one. */
  team?: TournamentTeam;
  /** The rest of the division's teams, whose names are taken. */
  others: TournamentTeam[];
  save: (details: TeamDetails) => Promise<Answer<TournamentTeam>>;
  remove: () => Promise<Answer<null>>;
  onSaved: (saved: TournamentTeam) => void;
  onRemoved: () => void;
  /** The one being edited is no longer on our server. */
  onGone: () => void;
  onExpired: () => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const [name, setName] = useState(team?.name ?? '');
  const [color, setColor] = useState(
    () => team?.color ?? NEW_TEAM_COLORS[others.length % NEW_TEAM_COLORS.length]!,
  );
  const [players, setPlayers] = useState<PlayerInfo[]>(team?.players ?? []);
  const [importing, setImporting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<number | null>(null);
  const taken = others.some((o) => normalizeTeamName(o.name) === normalizeTeamName(name));

  const submit = async () => {
    setBusy(true);
    setRefused(null);
    const answer = await save({ name: name.trim(), color, players });
    setBusy(false);
    if (answer.ok) return onSaved(answer.data);
    setRefused(answer.status);
    if (answer.status === 401) onExpired();
    if (team && answer.status === 404) onGone();
  };

  const refusal = (status: number) => {
    if (status === 409) return t('teamsNameTaken');
    if (status === 404) return t(team ? 'teamGone' : 'divisionGone');
    return t(refusalKey(status));
  };

  return (
    <Modal
      title={t(team ? 'teamEditTitle' : 'teamNewTitle')}
      onClose={onClose}
      showClose
      keepOnBackdrop
    >
      <div>
        <span className={fieldLabel}>{t('teamName')}</span>
        <div className="flex items-center gap-2">
          <input
            autoFocus={!team}
            // The setup screen's own limit.
            maxLength={40}
            aria-label={t('teamName')}
            className={`${inputClass} uppercase`}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <TeamColorPicker label={t('teamColor')} color={color} onChange={setColor} />
        </div>
        {taken && <p className={errorText}>{t('teamsNameTaken')}</p>}
      </div>

      <div className="border-t border-line pt-4 space-y-2">
        <PlayerRosterEditor
          label={t('playersTitle')}
          players={players}
          onAdd={(number, playerName) =>
            setPlayers((current) => [
              ...current,
              { id: uid(), number: number.trim(), name: playerName.trim() },
            ])
          }
          onRemove={(id) => setPlayers((current) => current.filter((p) => p.id !== id))}
          onSetGender={(id, gender: Gender | null) =>
            setPlayers((current) =>
              current.map((p) => (p.id === id ? { ...p, gender: gender ?? undefined } : p)),
            )
          }
          onImport={() => setImporting(true)}
        />
        <p className={hintText}>{t('teamRosterHint')}</p>
      </div>

      {team && (
        <div className="border-t border-line pt-4">
          <button
            type="button"
            className={`${secondaryButton} w-full text-danger`}
            onClick={() => setRemoving(true)}
          >
            {t('teamsRemoveTeam')}
          </button>
        </div>
      )}

      <div className={dialogFooter}>
        {refused !== null && (
          <p role="alert" className={errorText}>
            {refusal(refused)}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={secondaryButton} onClick={onClose}>
            {t('btnCancel')}
          </button>
          <button
            type="button"
            className={primaryButton}
            disabled={busy || name.trim() === '' || color.trim() === '' || taken}
            onClick={() => void submit()}
          >
            {t(team ? 'btnSave' : 'teamCreate')}
          </button>
        </div>
      </div>

      {importing && (
        <RosterImportDialog
          teamLabel={teamNameCase(name.trim()) || t('teamNewTitle')}
          existing={players}
          onApply={setPlayers}
          onClose={() => setImporting(false)}
        />
      )}
      {removing && team && (
        <ConfirmRemoveDialog
          title={t('teamRemoveTitle')}
          question={t('teamRemoveConfirm', { name: team.name })}
          confirmLabel={t('teamsRemoveTeam')}
          remove={remove}
          onRemoved={onRemoved}
          onExpired={onExpired}
          onClose={() => setRemoving(false)}
        />
      )}
    </Modal>
  );
}
