import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { defaultConfig } from '@scorekeeper/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { GameRulesForm, type OpenRuleSections } from '../components/GameRulesForm';
import { useFieldDrafts } from '../hooks/useFieldDrafts';
import { I18nProvider } from '../i18n';
import type { GameRules } from '../state/gameRules';
import { choose, openRules } from './configFields';

const RULES: GameRules = {
  winConditionsEnabled: true,
  targetScore: 15,
  timeLimitMinutes: 100,
  endCap: { kind: 'cap', plus: 1 },
  halfTimeEnabled: true,
  halfScore: 8,
  halfTimeLimitMinutes: 55,
  halfTimeBreakSeconds: 420,
  halfCap: { kind: 'none' },
  timeouts: { ...defaultConfig.timeouts, enabled: true, perHalf: null, perGame: 2 },
  waterBreaks: { enabled: true, atScores: [4, 12], durationSeconds: 180 },
};

let rules: GameRules;

/** The least a screen needs to edit a set of rules: no game, no teams. */
function RulesScreen() {
  const [value, setValue] = useState(RULES);
  const drafts = useFieldDrafts();
  const [open, setOpen] = useState<OpenRuleSections>({
    win: false,
    half: false,
    timeouts: false,
    water: false,
  });
  rules = value;
  return (
    <>
      <GameRulesForm
        rules={value}
        onChange={setValue}
        drafts={drafts}
        open={open}
        onToggle={(section) => setOpen((o) => ({ ...o, [section]: !o[section] }))}
        idPrefix="other-"
      />
      <button
        onClick={() => {
          drafts.clear();
          setValue(RULES);
        }}
      >
        Reset
      </button>
    </>
  );
}

/** "Score" and "Time" each name two fields: the game's, then the half's. */
const field = (name: string, index = 0) =>
  screen.getAllByRole<HTMLInputElement>('textbox', { name })[index];

beforeEach(() => {
  render(
    <I18nProvider>
      <RulesScreen />
    </I18nProvider>,
  );
});

describe('the rules form on its own', () => {
  it('sums the rules up while folded, and flags a half that is not below the target', () => {
    expect(screen.getByText('15 pts · 100 min · CAP +1')).toBeInTheDocument();
    openRules();
    fireEvent.change(field('Score'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Half-time' }));
    expect(
      screen.getByText('Half-time score must be lower than the target score'),
    ).toBeInTheDocument();
  });

  it('edits each group of rules, leaving the rest as they were', () => {
    openRules();
    fireEvent.click(screen.getAllByRole('button', { name: 'Increase Score' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Break' }));
    choose('Allowance', 'half');
    const scores = screen.getByLabelText('When the first team reaches');
    fireEvent.change(scores, { target: { value: '10, 4, 4' } });
    fireEvent.blur(scores);

    expect(rules).toEqual({
      ...RULES,
      targetScore: 16,
      halfTimeBreakSeconds: 390,
      timeouts: { ...RULES.timeouts, perHalf: 2, perGame: null },
      waterBreaks: { ...RULES.waterBreaks, atScores: [4, 10] },
    });
  });

  it("holds the half's time limit under the game's only once the time is finished", () => {
    openRules();
    fireEvent.change(field('Time'), { target: { value: '4' } });
    expect(rules.halfTimeLimitMinutes).toBe(55);
    fireEvent.change(field('Time'), { target: { value: '40' } });
    fireEvent.blur(field('Time'));
    expect(rules).toMatchObject({ timeLimitMinutes: 40, halfTimeLimitMinutes: 40 });
  });

  it('drops half-typed values when its owner replaces the rules', () => {
    openRules();
    fireEvent.change(field('Score'), { target: { value: '' } });
    const scores = screen.getByLabelText('When the first team reaches');
    fireEvent.change(scores, { target: { value: '9, ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(field('Score')).toHaveValue('15');
    expect(scores).toHaveValue('4, 12');
  });
});
