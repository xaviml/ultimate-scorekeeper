import {
  DIVISION_NAME_MAX,
  type DivisionDetails,
  type DivisionRules,
  type DivisionStats,
  type TournamentDivision,
} from '@scorekeeper/contracts';
import { useState } from 'react';
import { useFieldDrafts } from '../hooks/useFieldDrafts';
import { useT, type Dict } from '../i18n/useT';
import { isHalfScoreValid } from '../state/gameRules';
import {
  BEACH_TEMPLATE,
  GRASS_TEMPLATE,
  divisionRulesFrom,
  loadSavedTemplates,
} from '../state/templates';
import { refusalKey } from '../state/tournaments';
import type { Answer } from '../state/tournamentsApi';
import { CheckField } from './CheckField';
import { GameRulesForm, type OpenRuleSections } from './GameRulesForm';
import { ChevronRightIcon, StatsIcon } from './icons';
import { Modal } from './Modal';
import { NumberField } from './NumberField';
import { Section } from './Section';
import { Segmented } from './Segmented';
import {
  dialogFooter,
  errorText,
  fieldLabel,
  hintText,
  inputClass,
  pillClass,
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
  // The templates of the setup screen, this browser's own ones included.
  const [templates] = useState(() => [
    { key: 'grass', name: t('templateGrassName'), settings: GRASS_TEMPLATE },
    { key: 'beach', name: t('templateBeachName'), settings: BEACH_TEMPLATE },
    ...loadSavedTemplates().map((saved) => ({
      key: `custom:${saved.name}`,
      name: saved.name,
      settings: saved.settings,
    })),
  ]);
  const [template, setTemplate] = useState(division ? null : 'grass');
  const drafts = useFieldDrafts();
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
  const statSwitch = (key: keyof DivisionStats, label: keyof Dict, hint: keyof Dict) => (
    <CheckField
      variant="switch"
      label={t(label)}
      hint={t(hint)}
      checked={stats[key]}
      onChange={(on) => setStats((s) => ({ ...s, [key]: on }))}
    />
  );
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<number | null>(null);
  const halfScoreValid = isHalfScoreValid(rules);
  const set = (patch: Partial<DivisionRules>) => setRules((r) => ({ ...r, ...patch }));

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

      <div>
        <span id={`${ID_PREFIX}template-label`} className={fieldLabel}>
          {t('templateSelectLabel')}
        </span>
        <div
          role="radiogroup"
          aria-labelledby={`${ID_PREFIX}template-label`}
          className="flex flex-wrap gap-2"
        >
          {templates.map(({ key, name, settings }) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={template === key}
              className={`${pillClass(template === key)} h-9 font-board font-semibold`}
              onClick={() => {
                setTemplate(key);
                // Half-typed numbers are about the rules being replaced.
                drafts.clear();
                setRules(divisionRulesFrom(settings));
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      <Segmented
        label={t('divisionCategory')}
        value={rules.division}
        options={[
          { value: 'open', label: t('divisionOpen') },
          { value: 'women', label: t('divisionWomen') },
          { value: 'mixed', label: t('divisionMixed') },
        ]}
        onChange={(category) => set({ division: category })}
      />
      {rules.division === 'mixed' && (
        <CheckField
          variant="switch"
          label={t('ratioAbbaLabel')}
          hint={t(rules.mixedRule === 'A' ? 'ratioAbbaOnHint' : 'ratioAbbaOffHint')}
          checked={rules.mixedRule === 'A'}
          onChange={(on) => set({ mixedRule: on ? 'A' : 'B' })}
        />
      )}
      <div>
        <span className={fieldLabel}>{t('lineSizeLabel')}</span>
        <NumberField
          drafts={drafts}
          name="lineSize"
          label={t('lineSizeLabel')}
          value={rules.lineSize}
          min={1}
          max={15}
          onCommit={(lineSize) => set({ lineSize })}
        />
      </div>

      <GameRulesForm
        rules={rules}
        onChange={(update) => setRules((r) => ({ ...r, ...update(r) }))}
        drafts={drafts}
        open={open}
        onToggle={(section) => setOpen((o) => ({ ...o, [section]: !o[section] }))}
        idPrefix={ID_PREFIX}
        flat
      />

      <Section title={t('statsTitle')} icon={<StatsIcon size="w-4 h-4" />} flat>
        <p className={hintText}>{t('divisionStatsHint')}</p>
        {statSwitch('goals', 'trackGoalPlayersLabel', 'trackGoalPlayersHint')}
        {statSwitch('turnovers', 'trackTurnoversLabel', 'trackTurnoversHint')}
        {stats.turnovers && (
          <div className="space-y-3 pl-6">
            {statSwitch('turnoverPlayers', 'trackTurnoverPlayersLabel', 'trackTurnoverPlayersHint')}
            {statSwitch('passes', 'trackPassesLabel', 'divisionPassesHint')}
          </div>
        )}
      </Section>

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
