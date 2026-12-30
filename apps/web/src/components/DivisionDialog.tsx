import {
  DIVISION_NAME_MAX,
  type DivisionDetails,
  type DivisionRules,
  type DivisionStats,
  type TournamentDivision,
} from '@scorekeeper/contracts';
import { useState } from 'react';
import { useT } from '../i18n/useT';
import { isHalfScoreValid } from '../state/gameRules';
import { GRASS_TEMPLATE, divisionRulesFrom } from '../state/templates';
import { refusalKey } from '../state/tournaments';
import type { Answer } from '../state/tournamentsApi';
import type { OpenRuleSections } from './GameRulesForm';
import { GameSettingsFields } from './GameSettingsFields';
import { ChevronRightIcon } from './icons';
import { Modal } from './Modal';
import {
  dialogFooter,
  errorText,
  fieldLabel,
  inputClass,
  primaryButton,
  secondaryButton,
} from './ui';

/** The setup screen stays mounted, hidden, under this page: see `GameRulesForm`. */
const ID_PREFIX = 'division-';

/**
 * A division's name and rules, to add it or to edit them. As with the tournament's
 * details, nothing is kept until our server has taken it.
 */
export function DivisionDialog({
  division,
  save,
  onSaved,
  onGone,
  onExpired,
  onClose,
}: {
  /** The one being edited. Without it, the dialog adds one. */
  division?: TournamentDivision;
  save: (details: DivisionDetails) => Promise<Answer<TournamentDivision>>;
  onSaved: (saved: TournamentDivision) => void;
  /** The one being edited is no longer on our server. */
  onGone: () => void;
  onExpired: () => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const [name, setName] = useState(division?.name ?? '');
  // A new division starts from Grass, like the setup screen.
  const [rules, setRules] = useState<DivisionRules>(
    () => division?.rules ?? divisionRulesFrom(GRASS_TEMPLATE),
  );
  const [open, setOpen] = useState<OpenRuleSections>({
    win: false,
    half: false,
    timeouts: false,
    water: false,
  });
  const [stats, setStats] = useState<DivisionStats>(
    () =>
      division?.stats ?? { goals: false, turnovers: false, turnoverPlayers: false, passes: false },
  );
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<number | null>(null);
  const halfScoreValid = isHalfScoreValid(rules);

  const submit = async () => {
    setBusy(true);
    setRefused(null);
    const answer = await save({ name: name.trim(), rules, stats });
    setBusy(false);
    if (answer.ok) return onSaved(answer.data);
    setRefused(answer.status);
    if (answer.status === 401) onExpired();
    if (division && answer.status === 404) onGone();
  };

  const showHalf = () => {
    setOpen((o) => ({ ...o, half: true }));
    requestAnimationFrame(() =>
      document.getElementById(`${ID_PREFIX}setup-half`)?.scrollIntoView?.({ block: 'start' }),
    );
  };

  return (
    <Modal
      title={t(division ? 'divisionEditTitle' : 'divisionNewTitle')}
      onClose={onClose}
      showClose
      keepOnBackdrop
    >
      <label className="block">
        <span className={fieldLabel}>{t('divisionName')}</span>
        <input
          autoFocus
          maxLength={DIVISION_NAME_MAX}
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>

      <GameSettingsFields
        rules={rules}
        setRules={setRules}
        stats={stats}
        setStats={setStats}
        // A new division starts from Grass, like the setup screen.
        initialTemplate={division ? null : 'grass'}
        open={open}
        setOpen={setOpen}
        idPrefix={ID_PREFIX}
      />

      <div className={dialogFooter}>
        {!halfScoreValid && (
          <button
            type="button"
            className="flex items-center gap-1 text-left text-xs text-signal"
            onClick={showHalf}
          >
            {t('divisionFix', { section: t('halfTimeTitle') })}
            <ChevronRightIcon size="w-3 h-3" />
          </button>
        )}
        {refused !== null && (
          <p role="alert" className={errorText}>
            {t(division && refused === 404 ? 'divisionGone' : refusalKey(refused))}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={secondaryButton} onClick={onClose}>
            {t('btnCancel')}
          </button>
          <button
            type="button"
            className={primaryButton}
            disabled={busy || name.trim() === '' || !halfScoreValid}
            onClick={() => void submit()}
          >
            {t(division ? 'btnSave' : 'divisionCreate')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
