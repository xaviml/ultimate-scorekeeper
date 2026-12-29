import type { DivisionRules, DivisionStats } from '@scorekeeper/contracts';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { useFieldDrafts } from '../hooks/useFieldDrafts';
import { useT, type Dict } from '../i18n/useT';
import {
  BEACH_TEMPLATE,
  GRASS_TEMPLATE,
  divisionRulesFrom,
  loadSavedTemplates,
} from '../state/templates';
import { CheckField } from './CheckField';
import { GameRulesForm, type OpenRuleSections } from './GameRulesForm';
import { StatsIcon } from './icons';
import { NumberField } from './NumberField';
import { Section } from './Section';
import { Segmented } from './Segmented';
import { fieldLabel, hintText, pillClass } from './ui';

/**
 * The rules and statistics of a tournament's games, in a dialog: what a division sets, and
 * what a game prepared from it can change. Remount it (`key`) to replace the rules from
 * outside, or half-typed numbers stay.
 */
export function GameSettingsFields({
  rules,
  setRules,
  stats,
  setStats,
  initialTemplate = null,
  open,
  setOpen,
  idPrefix,
}: {
  rules: DivisionRules;
  setRules: Dispatch<SetStateAction<DivisionRules>>;
  stats: DivisionStats;
  setStats: Dispatch<SetStateAction<DivisionStats>>;
  /** The template `rules` come from, if they are one's. */
  initialTemplate?: string | null;
  open: OpenRuleSections;
  setOpen: Dispatch<SetStateAction<OpenRuleSections>>;
  /** The setup screen stays mounted, hidden, under the page: see `GameRulesForm`. */
  idPrefix: string;
}) {
  const { t } = useT();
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
  const [template, setTemplate] = useState(initialTemplate);
  const drafts = useFieldDrafts();
  const set = (patch: Partial<DivisionRules>) => setRules((r) => ({ ...r, ...patch }));
  const statSwitch = (key: keyof DivisionStats, label: keyof Dict, hint: keyof Dict) => (
    <CheckField
      variant="switch"
      label={t(label)}
      hint={t(hint)}
      checked={stats[key]}
      onChange={(on) => setStats((s) => ({ ...s, [key]: on }))}
    />
  );

  return (
    <>
      <div>
        <span id={`${idPrefix}template-label`} className={fieldLabel}>
          {t('templateSelectLabel')}
        </span>
        <div
          role="radiogroup"
          aria-labelledby={`${idPrefix}template-label`}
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
        idPrefix={idPrefix}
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
    </>
  );
}
