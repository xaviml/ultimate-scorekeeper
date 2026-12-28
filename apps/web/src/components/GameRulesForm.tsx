import type { FieldDrafts } from '../hooks/useFieldDrafts';
import { useT } from '../i18n/useT';
import { isHalfScoreValid, type GameRules } from '../state/gameRules';
import { CheckField } from './CheckField';
import { DropIcon, FlagIcon, HalfIcon, TimeoutIcon } from './icons';
import { NumberField } from './NumberField';
import { Section } from './Section';
import { Segmented } from './Segmented';
import { errorText, fieldLabel, hintText, inputClass } from './ui';

export type OpenRuleSections = Record<'win' | 'half' | 'timeouts' | 'water', boolean>;

/** The water break scores' key in `drafts`. */
const SCORES_FIELD = 'waterBreakScores';

/**
 * A duration set in seconds, read back in minutes — "1m 30s", "7m" — under the
 * fields that count in seconds, so 420 doesn't have to be divided in your head.
 * Nothing under a minute, where the seconds already say it.
 */
function secondsInMinutes(seconds: number): string | null {
  if (seconds < 60) return null;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

/**
 * The rules of a game, in four foldable sections: win conditions, half-time, timeouts
 * and water breaks. It knows only the rules, not who plays or what is recorded.
 */
export function GameRulesForm({
  rules,
  onChange,
  drafts,
  open,
  onToggle,
  idPrefix = '',
  flat,
}: {
  rules: GameRules;
  /**
   * Takes an updater, like a state setter, so that quick consecutive changes build on
   * each other: `useState`'s own setter can be passed as it is.
   */
  onChange: (update: (rules: GameRules) => GameRules) => void;
  /** The caller's, to `clear` when it replaces the rules (see `useFieldDrafts`). */
  drafts: FieldDrafts;
  /** Which sections are unfolded: the caller's, so it can open one that needs attention. */
  open: OpenRuleSections;
  onToggle: (section: keyof OpenRuleSections) => void;
  /**
   * Set it wherever the setup screen may also be on the page (it stays mounted, hidden,
   * under the pages opened over it), so the two forms' element ids don't collide.
   */
  idPrefix?: string;
  /** Set it in a dialog: see `Section`. */
  flat?: boolean;
}) {
  const { t } = useT();
  const set = (patch: Partial<GameRules>) => onChange((r) => ({ ...r, ...patch }));
  const setTimeouts = (patch: Partial<GameRules['timeouts']>) =>
    onChange((r) => ({ ...r, timeouts: { ...r.timeouts, ...patch } }));
  const setWaterBreaks = (patch: Partial<GameRules['waterBreaks']>) =>
    onChange((r) => ({ ...r, waterBreaks: { ...r.waterBreaks, ...patch } }));

  const timeoutAllowance = rules.timeouts.perHalf ?? rules.timeouts.perGame ?? 0;
  const setAllowance = (count: number, perHalf: boolean) =>
    setTimeouts({ perHalf: perHalf ? count : null, perGame: perHalf ? null : count });

  // The water-break trigger scores are a list, not a single number, so they are free
  // text ("4, 12") while being typed and only parsed on blur — re-sorting and
  // de-duplicating on every keystroke would fight the comma the user is halfway
  // through typing.
  const commitScores = () => {
    const parsed = (drafts.values[SCORES_FIELD] ?? '')
      .split(/[^0-9]+/)
      .map((n) => parseInt(n, 10))
      .filter((n) => Number.isFinite(n) && n > 0 && n < 100);
    setWaterBreaks({ atScores: [...new Set(parsed)].sort((a, b) => a - b) });
    drafts.drop(SCORES_FIELD);
  };

  const foldFor = (section: keyof OpenRuleSections, title: string) => ({
    open: open[section],
    onToggle: () => onToggle(section),
    label: t(open[section] ? 'collapseSection' : 'expandSection', { title }),
  });

  const halfScoreValid = isHalfScoreValid(rules);

  // The folded sections' one-line summaries.
  const duration = (seconds: number) => secondsInMinutes(seconds) ?? `${seconds} ${t('unitSec')}`;
  const minutes = (n: number) => `${n} ${t('unitMin')}`;
  const capText = (cap: GameRules['endCap']) =>
    cap.kind === 'none'
      ? t('sumCapNone')
      : cap.kind === 'cap'
        ? t('endCapPlus', { n: cap.plus })
        : t('sumCapCond', { n: cap.plus, x: cap.minDiff });
  const winSummary = !rules.winConditionsEnabled
    ? t('sumNoLimit')
    : [
        t('sumPoints', { n: rules.targetScore }),
        minutes(rules.timeLimitMinutes),
        capText(rules.endCap),
      ].join(' · ');
  const halfSummary = !rules.halfTimeEnabled ? (
    t('sumOff')
  ) : !halfScoreValid ? (
    <span className="text-signal">{t('halfScoreInvalid')}</span>
  ) : (
    [
      t('sumAt', { n: rules.halfScore }),
      minutes(rules.halfTimeLimitMinutes),
      rules.halfTimeBreakSeconds === 0
        ? t('sumNoBreak')
        : t('sumBreak', { d: duration(rules.halfTimeBreakSeconds) }),
      ...(rules.halfCap.kind === 'cap' ? [t('endCapPlus', { n: rules.halfCap.plus })] : []),
    ].join(' · ')
  );
  const timeoutsPerHalf = rules.halfTimeEnabled && rules.timeouts.perGame === null;
  const timeoutsSummary = !rules.timeouts.enabled
    ? t('sumOff')
    : [
        `${timeoutAllowance} ${t(
          timeoutsPerHalf ? 'timeoutsScopeHalf' : 'timeoutsScopeGame',
        ).toLowerCase()}`,
        duration(rules.timeouts.durationSeconds),
      ].join(' · ');
  const waterSummary = [
    rules.waterBreaks.enabled
      ? t('sumAt', { n: rules.waterBreaks.atScores.join(', ') })
      : t('sumAutoOff'),
    duration(rules.waterBreaks.durationSeconds),
  ].join(' · ');

  return (
    <>
      <Section
        flat={flat}
        title={t('winConditions')}
        icon={<FlagIcon size="w-4 h-4" />}
        fold={foldFor('win', t('winConditions'))}
        summary={winSummary}
        enabled={{
          checked: rules.winConditionsEnabled,
          // Coming back on, the half's time limit is held under the game's again: with
          // no game limit it could be set past it (see the half's time field).
          onChange: (v) =>
            onChange((r) => ({
              ...r,
              winConditionsEnabled: v,
              halfTimeLimitMinutes: v
                ? Math.min(r.halfTimeLimitMinutes, r.timeLimitMinutes)
                : r.halfTimeLimitMinutes,
            })),
          label: t('winConditionsEnabled'),
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={fieldLabel}>{t('targetScore')}</label>
            <NumberField
              drafts={drafts}
              name="targetScore"
              label={t('targetScore')}
              value={rules.targetScore}
              min={1}
              max={99}
              onCommit={(targetScore) => set({ targetScore })}
            />
          </div>
          <div>
            <label className={fieldLabel}>{t('fieldTime')}</label>
            <NumberField
              drafts={drafts}
              name="timeLimit"
              label={t('fieldTime')}
              value={rules.timeLimitMinutes}
              min={1}
              max={180}
              step={5}
              unit={t('unitMin')}
              // The half-time limit can't outlive the game, but it is only pulled
              // down once this field is finished: cascading per keystroke would
              // collapse a 55 to 4 on the way to typing 40, and leave it there.
              onCommit={(timeLimitMinutes, final) =>
                onChange((r) => ({
                  ...r,
                  timeLimitMinutes,
                  halfTimeLimitMinutes: final
                    ? Math.min(r.halfTimeLimitMinutes, timeLimitMinutes)
                    : r.halfTimeLimitMinutes,
                }))
              }
            />
          </div>
        </div>
        <Segmented
          label={t('endCapLabel')}
          equal={false}
          value={
            rules.endCap.kind === 'cap' ? (`cap${rules.endCap.plus}` as const) : rules.endCap.kind
          }
          options={[
            { value: 'none', label: t('endCapNoneShort') },
            { value: 'cap1', label: '+1' },
            { value: 'cap2', label: '+2' },
            { value: 'conditional', label: t('endCapCondShort') },
          ]}
          onChange={(v) => {
            if (v === 'none') set({ endCap: { kind: 'none' } });
            else if (v === 'cap1') set({ endCap: { kind: 'cap', plus: 1 } });
            else if (v === 'cap2') set({ endCap: { kind: 'cap', plus: 2 } });
            else set({ endCap: { kind: 'conditional', plus: 1, minDiff: 2 } });
          }}
          hint={
            rules.endCap.kind === 'none'
              ? t('endCapNone')
              : rules.endCap.kind === 'conditional'
                ? t('endCapCond', { n: rules.endCap.plus, x: rules.endCap.minDiff })
                : undefined
          }
        />
        {rules.endCap.kind === 'conditional' && (
          <div className="grid grid-cols-2 gap-3">
            <Segmented
              label="CAP +"
              value={String(rules.endCap.plus) as '1' | '2'}
              options={[
                { value: '1', label: '+1' },
                { value: '2', label: '+2' },
              ]}
              onChange={(v) =>
                set({
                  endCap: {
                    kind: 'conditional',
                    plus: Number(v) as 1 | 2,
                    minDiff: rules.endCap.kind === 'conditional' ? rules.endCap.minDiff : 2,
                  },
                })
              }
            />
            <Segmented
              label={t('capDiff')}
              value={String(rules.endCap.minDiff) as '1' | '2' | '3'}
              options={[
                { value: '1', label: '1' },
                { value: '2', label: '2' },
                { value: '3', label: '3' },
              ]}
              onChange={(v) =>
                set({
                  endCap: {
                    kind: 'conditional',
                    plus: rules.endCap.kind === 'conditional' ? rules.endCap.plus : 1,
                    minDiff: Number(v) as 1 | 2 | 3,
                  },
                })
              }
            />
          </div>
        )}
      </Section>

      <Section
        flat={flat}
        id={`${idPrefix}setup-half`}
        title={t('halfTimeTitle')}
        icon={<HalfIcon size="w-4 h-4" />}
        fold={foldFor('half', t('halfTimeTitle'))}
        summary={halfSummary}
        enabled={{
          checked: rules.halfTimeEnabled,
          onChange: (v) => set({ halfTimeEnabled: v }),
          label: t('halfTimeEnabled'),
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={fieldLabel}>{t('halfScore')}</label>
            <NumberField
              drafts={drafts}
              name="halfScore"
              label={t('halfScore')}
              value={rules.halfScore}
              min={1}
              max={99}
              onCommit={(halfScore) => set({ halfScore })}
            />
          </div>
          <div>
            <label className={fieldLabel}>{t('fieldTime')}</label>
            <NumberField
              drafts={drafts}
              name="halfTimeLimit"
              label={t('fieldTime')}
              value={rules.halfTimeLimitMinutes}
              min={1}
              // Without a game limit there is nothing for the half to outlast.
              max={rules.winConditionsEnabled ? rules.timeLimitMinutes : 180}
              step={5}
              unit={t('unitMin')}
              onCommit={(halfTimeLimitMinutes) => set({ halfTimeLimitMinutes })}
            />
          </div>
          <div className="relative">
            <label className={fieldLabel}>{t('fieldBreak')}</label>
            <NumberField
              drafts={drafts}
              name="halfTimeBreak"
              label={t('fieldBreak')}
              value={rules.halfTimeBreakSeconds}
              // 0 is a legal setting, not a slip: the Beach template ships with
              // no half-time break at all.
              min={0}
              max={1800}
              step={30}
              unit={t('unitSec')}
              note={secondsInMinutes(rules.halfTimeBreakSeconds)}
              onCommit={(halfTimeBreakSeconds) => set({ halfTimeBreakSeconds })}
            />
          </div>
        </div>
        {!halfScoreValid && <p className={errorText}>{t('halfScoreInvalid')}</p>}
        <CheckField
          variant="switch"
          label={t('halfCapPlus')}
          checked={rules.halfCap.kind === 'cap'}
          onChange={(v) => set({ halfCap: v ? { kind: 'cap', plus: 1 } : { kind: 'none' } })}
        />
      </Section>

      <Section
        flat={flat}
        title={t('timeoutsTitle')}
        icon={<TimeoutIcon size="w-4 h-4" />}
        fold={foldFor('timeouts', t('timeoutsTitle'))}
        summary={timeoutsSummary}
        enabled={{
          checked: rules.timeouts.enabled,
          onChange: (v) => setTimeouts({ enabled: v }),
          label: t('timeoutsEnabled'),
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={fieldLabel}>{t('timeoutsCount')}</label>
            <NumberField
              drafts={drafts}
              name="timeoutsCount"
              label={t('timeoutsCount')}
              value={timeoutAllowance}
              min={0}
              max={10}
              onCommit={(count) => setAllowance(count, rules.timeouts.perGame === null)}
            />
          </div>
          {/* With no half-time there is no second half to budget for, so per half and
              per game are the same allowance and the choice is hidden. What was
              picked is kept, and comes back with half-time. */}
          {rules.halfTimeEnabled && (
            <div className="col-span-2 order-last">
              <Segmented
                label={t('timeoutsScope')}
                value={rules.timeouts.perGame === null ? 'half' : 'game'}
                options={[
                  { value: 'half', label: t('timeoutsScopeHalf') },
                  { value: 'game', label: t('timeoutsScopeGame') },
                ]}
                onChange={(v) => setAllowance(timeoutAllowance, v === 'half')}
              />
            </div>
          )}
          <div className="relative">
            <label className={fieldLabel}>{t('fieldDuration')}</label>
            <NumberField
              drafts={drafts}
              name="timeoutDuration"
              label={t('fieldDuration')}
              value={rules.timeouts.durationSeconds}
              min={15}
              max={300}
              step={15}
              unit={t('unitSec')}
              note={secondsInMinutes(rules.timeouts.durationSeconds)}
              onCommit={(durationSeconds) => setTimeouts({ durationSeconds })}
            />
          </div>
          {/* Both full-width rows sit after the two numbers; order-last keeps the
              allowance (earlier in the markup, beside the count it qualifies)
              ahead of this switch. */}
          <div className="col-span-2 order-last">
            <CheckField
              variant="switch"
              label={t('timeoutLastFive')}
              // Worded as a permission, so the switch is the stored flag inverted.
              checked={!rules.timeouts.disallowLastFiveMinutes}
              onChange={(v) => setTimeouts({ disallowLastFiveMinutes: !v })}
            />
          </div>
        </div>
      </Section>

      {/* Hot-weather hydration breaks (WFDF Appendix B4.3). Folded like the other
          rules — most games never run the protocol — and the checkbox governs only the
          automatic ones: a break can always be called by hand from the game screen's
          raised-hand button, which is why the duration stays editable either way. */}
      <Section
        flat={flat}
        title={t('waterBreakTitle')}
        icon={<DropIcon size="w-4 h-4" />}
        fold={foldFor('water', t('waterBreakTitle'))}
        summary={waterSummary}
      >
        <p className={hintText}>{t('waterBreakHelp')}</p>
        <CheckField
          variant="switch"
          label={t('waterBreakEnabled')}
          checked={rules.waterBreaks.enabled}
          onChange={(v) => setWaterBreaks({ enabled: v })}
        />
        {/* Bottom-aligned: the scores label runs to two lines (three in some
            languages), and the two boxes should still sit level. */}
        <div className="grid grid-cols-2 gap-3 items-end">
          <div className={rules.waterBreaks.enabled ? '' : 'opacity-40'}>
            <label className={fieldLabel} htmlFor={`${idPrefix}water-break-scores`}>
              {t('waterBreakScores')}
            </label>
            <input
              id={`${idPrefix}water-break-scores`}
              className={inputClass}
              inputMode="numeric"
              disabled={!rules.waterBreaks.enabled}
              value={drafts.values[SCORES_FIELD] ?? rules.waterBreaks.atScores.join(', ')}
              onChange={(e) => drafts.set(SCORES_FIELD, e.target.value)}
              onBlur={commitScores}
            />
          </div>
          <div className="relative">
            <label className={fieldLabel} htmlFor={`${idPrefix}water-break-duration`}>
              {t('fieldDuration')}
            </label>
            <NumberField
              drafts={drafts}
              name="waterBreakDuration"
              label={t('fieldDuration')}
              value={rules.waterBreaks.durationSeconds}
              min={15}
              max={900}
              step={15}
              unit={t('unitSec')}
              id={`${idPrefix}water-break-duration`}
              note={secondsInMinutes(rules.waterBreaks.durationSeconds)}
              onCommit={(durationSeconds) => setWaterBreaks({ durationSeconds })}
            />
          </div>
        </div>
      </Section>
    </>
  );
}
