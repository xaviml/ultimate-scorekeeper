import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n';
import { GameProvider } from '../state/GameContext';
import { createInitialState } from '@scorekeeper/core';
import type { GameState } from '@scorekeeper/core';
import GameScreen from '../components/GameScreen';
import { SHORT_SCREEN } from '../hooks/useShortScreen';

/**
 * The score board itself: the header, the chips on the seam and the two panels.
 */
function game(overrides: Partial<GameState> = {}, trackTurnovers = true): GameState {
  const state = createInitialState();
  state.phase = 'game';
  state.status = 'live';
  state.possessionTeam = 'B';
  state.offenseTeam = 'B';
  state.pullingTeam = 'A';
  state.config = { ...state.config, statsMode: 'teams', trackTurnovers };
  return { ...state, ...overrides };
}

function mount(state: GameState) {
  sessionStorage.setItem('ultimate-scorekeeper:game-state', JSON.stringify(state));
  return render(
    <I18nProvider>
      <GameProvider>
        <GameScreen />
      </GameProvider>
    </I18nProvider>,
  );
}

const holders = () =>
  Array.from(document.querySelectorAll('[data-holding]')).map(
    (dot) => dot.closest('button')?.getAttribute('aria-label') ?? '',
  );

beforeEach(() => sessionStorage.clear());

describe('the score board', () => {
  it('shows no target in the header', () => {
    mount(game());
    expect(document.querySelector('header')).not.toHaveTextContent(/target|game at/i);
  });

  it('puts the menu at the right-hand end of the header', () => {
    mount(game());
    const header = document.querySelector('header') as HTMLElement;
    expect(header.lastElementChild).toHaveAttribute('aria-label', 'Menu');
  });

  // jsdom lays nothing out, so the class is the contract: without it a long field
  // name pushes the half into the clock at 360 px.
  it('keeps a long field name inside its own side of the header', () => {
    mount(game());
    expect(document.querySelector('header > span')).toHaveClass('max-w-full');
  });

  it('marks the team holding the disc beside its name', () => {
    const state = game();
    mount(state);
    expect(holders()).toEqual([`${state.config.teams.B.name}: 0`]);
  });

  it('marks nobody between points', () => {
    mount(game({ status: 'awaitingPull', possessionTeam: null }));
    expect(holders()).toEqual([]);
  });

  it('marks nobody when the game records no turnovers', () => {
    mount(game({}, false));
    expect(holders()).toEqual([]);
  });

  it('keeps the team colour at full strength between points and dims only the number', () => {
    const state = game({ status: 'awaitingPull', possessionTeam: null });
    mount(state);
    const panel = screen.getByLabelText(`${state.config.teams.A.name}: 0`);
    expect(panel.className.split(/\s+/)).not.toContain('opacity-70');
    expect(panel.lastElementChild?.className).toContain('opacity-75');
  });

  // The panels pad their top by the chip stack's height, so the pull chip coming and
  // going with every point moved the name and number at each goal and each pull. It
  // keeps its place while the disc is live, hidden, so the stack never changes height.
  it.each([
    ['awaitingPull', 'shown'],
    ['live', 'reserved'],
    ['timeout', 'reserved'],
  ] as const)('keeps the pull chip in the stack while %s (%s)', (status, expected) => {
    mount(game({ status, possessionTeam: status === 'awaitingPull' ? null : 'B' }));
    const chip = document.querySelector('[data-pull-chip]') as HTMLElement;
    expect(chip).toHaveAttribute('data-pull-chip', expected);
    expect(chip.classList.contains('invisible')).toBe(expected === 'reserved');
  });

  // Messages run from one line to five depending on the moment and the language, and
  // the bar sits under the score panels: a bar that grew with them pushed the whole
  // board up mid-game. It is one height, and long messages shrink to fit instead.
  it('keeps the message bar at one fixed height, whatever it says', () => {
    mount(game());
    const bar = document.querySelector('[data-assistance-bar]') as HTMLElement;
    expect(bar.className.split(/\s+/)).toContain('h-[82px]');
    expect(bar.className).not.toMatch(/min-h-/);
  });
});

// jsdom lays nothing out, so the screen's size is only what matchMedia says it is.
describe('the score board on a short screen', () => {
  const original = window.matchMedia;
  afterEach(() => {
    window.matchMedia = original;
  });

  function shortScreen() {
    window.matchMedia = (media) => ({ ...original(media), matches: media === SHORT_SCREEN });
  }

  /** Mid-point, with the line for it still to be registered. */
  function lineDue(): GameState {
    const state = game({ pointStartSeconds: 0 });
    state.config = {
      ...state.config,
      statsMode: 'players',
      trackedTeam: 'A',
      lines: { ...state.config.lines, enabled: true },
    };
    return state;
  }

  const stats = () => screen.queryByRole('group', { name: 'Live statistics' });
  const prompt = () => document.querySelector('[data-prompt="line"]') as HTMLElement;

  it('gives the live statistics’ place to a prompt, rather than adding a row', () => {
    shortScreen();
    mount(lineDue());
    expect(stats()).not.toBeInTheDocument();
    expect(prompt().closest('[class*="min-h-[72px]"]')).not.toBeNull();
  });

  it('puts a prompt beside the slot’s button between points', () => {
    shortScreen();
    mount({ ...lineDue(), status: 'awaitingPull', pointStartSeconds: null });
    const slot = screen.getByRole('button', { name: 'Pull thrown' }).parentElement!;
    expect(slot).toContainElement(prompt());
    // The button keeps two thirds of the row.
    expect(prompt().closest('.w-1\\/3')).not.toBeNull();
  });

  it('keeps the live statistics when nothing is waiting to be answered', () => {
    shortScreen();
    mount(game({ pointStartSeconds: 0 }));
    expect(stats()).toBeInTheDocument();
  });

  it('keeps both on a taller screen', () => {
    mount(lineDue());
    expect(stats()).toBeInTheDocument();
    expect(prompt().closest('[class*="min-h-[72px]"]')).toBeNull();
  });
});
