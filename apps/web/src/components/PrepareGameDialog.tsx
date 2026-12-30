import {
  FIELD_NAME_MAX,
  type DivisionStats,
  type TournamentDivision,
} from '@scorekeeper/contracts';
import type { TeamId } from '@scorekeeper/core';
import { useCallback, useState } from 'react';
import { useAnswer } from '../hooks/useAnswer';
import { useT } from '../i18n/useT';
import { isHalfScoreValid } from '../state/gameRules';
import { refusalKey } from '../state/tournaments';
import { fetchDivisions, fetchTeams, prepareGame } from '../state/tournamentsApi';
import type { OpenRuleSections } from './GameRulesForm';
import { GameSettingsFields } from './GameSettingsFields';
import { Modal } from './Modal';
import { Section } from './Section';
import { Refusal } from './tournamentParts';
import {
  bodyText,
  dialogFooter,
  errorText,
  fieldLabel,
  hintText,
  inputClass,
  primaryButton,
  secondaryButton,
} from './ui';

/** The setup screen stays mounted, hidden, under this page: see `GameRulesForm`. */
const ID_PREFIX = 'prepare-';
const SIDES: TeamId[] = ['A', 'B'];

interface Props {
  tournamentId: string;
  /** `match` names it, as in "RAVENS — FOXES". */
  onPrepared: (gameId: string, match: string) => void;
  onExpired: () => void;
  onClose: () => void;
}

/** A game set up in advance: its division, teams and field, and its own settings. */
export function PrepareGameDialog(props: Props) {
  const { tournamentId, onExpired, onClose } = props;
  const { t } = useT();
  const load = useCallback(() => fetchDivisions(tournamentId), [tournamentId]);
  const { answer, retry } = useAnswer(load, onExpired);
  const [chosen, setChosen] = useState<string | null>(null);
  const divisions = answer?.ok ? answer.data : [];
  const division = divisions.find((d) => d.id === chosen) ?? divisions[0];

  return (
    <Modal title={t('prepareTitle')} onClose={onClose} showClose keepOnBackdrop>
      <p className={bodyText}>{t('prepareHint')}</p>
      {!answer ? (
        <p className={bodyText}>{t('divisionsLoading')}</p>
      ) : !answer.ok ? (
        <Refusal status={answer.status} onRetry={retry} />
      ) : !division ? (
        <p className={bodyText}>{t('prepareNoDivisions')}</p>
      ) : (
        <>
          <label className="block">
            <span className={fieldLabel}>{t('division')}</span>
            <select
              className={inputClass}
              value={division.id}
              onChange={(e) => setChosen(e.target.value)}
            >
              {divisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          {/* Another division, other teams and settings. */}
          <PreparedGameFields key={division.id} division={division} {...props} />
        </>
      )}
    </Modal>
  );
}

function PreparedGameFields({
  tournamentId,
  division,
  onPrepared,
  onExpired,
  onClose,
}: Props & { division: TournamentDivision }) {
  const { t } = useT();
  const load = useCallback(
    () => fetchTeams(tournamentId, division.id),
    [tournamentId, division.id],
  );
  const { answer, retry } = useAnswer(load, onExpired);
  const [chosen, setChosen] = useState<Record<TeamId, string>>({ A: '', B: '' });
  const [field, setField] = useState('');
  const [rules, setRules] = useState(division.rules);
  const [stats, setStats] = useState<DivisionStats>(division.stats);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [open, setOpen] = useState<OpenRuleSections>({
    win: false,
    half: false,
    timeouts: false,
    water: false,
  });
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<number | null>(null);

  const teams = answer?.ok ? answer.data : [];
  const teamName = (side: TeamId) => teams.find((team) => team.id === chosen[side])?.name;
  const halfScoreValid = isHalfScoreValid(rules);

  const submit = async () => {
    setBusy(true);
    setRefused(null);
    const made = await prepareGame(tournamentId, {
      divisionId: division.id,
      teams: chosen,
      field: field.trim(),
      rules,
      stats,
    });
    setBusy(false);
    if (made.ok) return onPrepared(made.data.id, `${teamName('A')} — ${teamName('B')}`);
    setRefused(made.status);
    if (made.status === 401) onExpired();
  };

  if (!answer) return <p className={bodyText}>{t('prepareLoadingTeams')}</p>;
  if (!answer.ok) return <Refusal status={answer.status} onRetry={retry} />;
  if (teams.length < 2) return <p className={bodyText}>{t('prepareFewTeams')}</p>;

  return (
    <>
      {SIDES.map((side) => (
        <label key={side} className="block">
          <span className={fieldLabel}>{t(side === 'A' ? 'teamA' : 'teamB')}</span>
          <select
            className={inputClass}
            value={chosen[side]}
            onChange={(e) => setChosen((c) => ({ ...c, [side]: e.target.value }))}
          >
            <option value="" disabled>
              {t('prepareTeam')}
            </option>
            {teams.map((team) => (
              <option
                key={team.id}
                value={team.id}
                disabled={team.id === chosen[side === 'A' ? 'B' : 'A']}
              >
                {team.name}
              </option>
            ))}
          </select>
        </label>
      ))}
      <label className="block">
        <span className={fieldLabel}>{t('fieldNumber')}</span>
        <input
          className={inputClass}
          maxLength={FIELD_NAME_MAX}
          value={field}
          onChange={(e) => setField(e.target.value)}
        />
      </label>

      <Section
        title={t('prepareSettings')}
        flat
        fold={{
          open: settingsOpen,
          onToggle: () => setSettingsOpen((o) => !o),
          label: t(settingsOpen ? 'collapseSection' : 'expandSection', {
            title: t('prepareSettings'),
          }),
        }}
        summary={
          rules.winConditionsEnabled
            ? `${t('sumPoints', { n: rules.targetScore })} · ${rules.timeLimitMinutes} ${t('unitMin')}`
            : t('sumNoLimit')
        }
      >
        <p className={hintText}>{t('prepareSettingsHint')}</p>
        <GameSettingsFields
          rules={rules}
          setRules={setRules}
          stats={stats}
          setStats={setStats}
          open={open}
          setOpen={setOpen}
          idPrefix={ID_PREFIX}
        />
      </Section>

      <div className={dialogFooter}>
        {!halfScoreValid && (
          <button
            type="button"
            className="text-left text-xs text-signal"
            onClick={() => {
              setSettingsOpen(true);
              setOpen((o) => ({ ...o, half: true }));
            }}
          >
            {t('divisionFix', { section: t('halfTimeTitle') })}
          </button>
        )}
        {refused !== null && (
          <p role="alert" className={errorText}>
            {t(refused === 404 || refused === 409 ? 'prepareGone' : refusalKey(refused))}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={secondaryButton} onClick={onClose}>
            {t('btnCancel')}
          </button>
          <button
            type="button"
            className={primaryButton}
            disabled={busy || !chosen.A || !chosen.B || !halfScoreValid}
            onClick={() => void submit()}
          >
            {t('prepareCreate')}
          </button>
        </div>
      </div>
    </>
  );
}
