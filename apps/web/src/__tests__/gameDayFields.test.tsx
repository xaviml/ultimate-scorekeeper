import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultConfig, type GameConfig } from '@scorekeeper/core';
import { CoinTossSection } from '../components/CoinTossSection';
import { VenueFields } from '../components/VenueFields';
import { useStartingTime } from '../hooks/useStartingTime';
import { I18nProvider } from '../i18n';
import { choose, chosen } from './configFields';

let config: GameConfig;

/** The least a screen needs to ask for a game's on-field decisions: no saved teams. */
function GameDayScreen({ division }: { division: GameConfig['division'] }) {
  const [value, setValue] = useState<GameConfig>({
    ...defaultConfig,
    division,
    mixedRule: 'A',
    startingTime: { enabled: false, time: '11:00' },
  });
  const start = useStartingTime(value.startingTime);
  const onChange = (patch: Partial<GameConfig>) => setValue((v) => ({ ...v, ...patch }));
  config = value;
  return (
    <>
      <VenueFields venue={value} onChange={onChange} start={start} />
      <CoinTossSection
        toss={value}
        onChange={onChange}
        teams={[
          { value: 'A', label: 'Foxes' },
          { value: 'B', label: 'Wolves' },
        ]}
        division={value.division}
        mixedRule={value.mixedRule}
      />
      <button disabled={!start.ready}>Go</button>
    </>
  );
}

const renderScreen = (division: GameConfig['division'] = 'mixed') =>
  render(
    <I18nProvider>
      <GameDayScreen division={division} />
    </I18nProvider>,
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 0, 1, 10, 0, 0));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the on-field decisions on their own', () => {
  it('edits the coin toss', () => {
    renderScreen();
    choose('Team receiving the first pull (offense)', 'B');
    choose('Team starting on the left side', 'B');
    choose('Starting gender ratio', 'male');
    expect(config).toMatchObject({
      startingOffense: 'B',
      startingSide: 'B',
      startingRatio: 'male',
    });
    expect(chosen('Team receiving the first pull (offense)')).toBe('B');
  });

  it('asks for no ratio outside mixed', () => {
    renderScreen('open');
    expect(screen.queryByText('Starting gender ratio')).not.toBeInTheDocument();
  });

  it('counts down to the start, and holds the game back once it has passed', () => {
    renderScreen();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Game has a scheduled starting time' }));
    expect(screen.getByText('Starts in 1 h')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(61 * 60_000);
    });
    expect(
      screen.getByText('Starting time must be later than the current time'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go' })).toBeDisabled();
  });
});
