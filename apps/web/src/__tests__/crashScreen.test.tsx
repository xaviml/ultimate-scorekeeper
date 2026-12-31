import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { CrashScreen } from '../components/CrashScreen';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { I18nProvider } from '../i18n';
import { GameProvider } from '../state/GameContext';
import { loadPersistedGame } from '../state/persistence';
import { readEntries, saveEntry } from '../state/tournamentEntries';
import { loadTournamentGame, saveTournamentGame } from '../state/tournamentGameStorage';

/** Which screen throws instead of being drawn. */
const broken = vi.hoisted(() => ({ game: false, guide: false, provider: false }));

vi.mock('../components/GameScreen', async (original) => {
  const { default: GameScreen } = await original<typeof import('../components/GameScreen')>();
  return {
    default: (props: Parameters<typeof GameScreen>[0]) => {
      if (broken.game) throw new Error('broken game screen');
      return <GameScreen {...props} />;
    },
  };
});
vi.mock('../components/GuideScreen', () => ({
  default: () => {
    if (broken.guide) throw new Error('broken guide');
    return <p>The guide</p>;
  },
}));
vi.mock('../hooks/useAssistQueue', async (original) => {
  const real = await original<typeof import('../hooks/useAssistQueue')>();
  return {
    ...real,
    useAssistQueue: (...args: Parameters<typeof real.useAssistQueue>) => {
      if (broken.provider) throw new Error('broken provider');
      return real.useAssistQueue(...args);
    },
  };
});

const HISTORY_KEY = 'ultimate-scorekeeper:game-history';

const reload = vi.fn();

/** The app as main.tsx mounts it. Mounting it again is what a reload does. */
function openApp() {
  cleanup();
  render(
    <I18nProvider>
      <ErrorBoundary fallback={<CrashScreen reload={reload} />}>
        <GameProvider>
          <App />
        </GameProvider>
      </ErrorBoundary>
    </I18nProvider>,
  );
}

const button = (name: string | RegExp) => screen.findByRole('button', { name });
const press = async (name: string | RegExp) => fireEvent.click(await button(name));
const crash = () => screen.findByRole('alert');

async function playAPoint() {
  openApp();
  fireEvent.change(screen.getByLabelText('Team 1'), { target: { value: 'OWLS' } });
  fireEvent.change(screen.getByLabelText('Team 2'), { target: { value: 'CROWS' } });
  await press('Start game');
  await press('Start game');
  await press(/pull thrown/i);
  await press('OWLS: 0');
  await button('OWLS: 1');
}

/** The game screen breaks the next time it is drawn. */
async function breakTheGame() {
  broken.game = true;
  await press(/pull thrown/i);
  return crash();
}

/** Makes the game in hand a tournament's, with its last events still to be sent. */
function makeItATournaments() {
  const { state, events } = loadPersistedGame()!;
  saveEntry({ gameId: state.id, token: 'abc', divisionId: 'd1' });
  saveTournamentGame(state.id, { events, confirmed: 1, stop: null });
  return state.id;
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  Object.assign(broken, { game: false, guide: false, provider: false });
  reload.mockClear();
  // React logs every error a boundary catches.
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('a screen that throws', () => {
  it('leaves a page that says so, and a reload rebuilds the game', async () => {
    await playAPoint();
    const page = await breakTheGame();
    expect(page).toHaveTextContent('Something went wrong');
    expect(page).toHaveTextContent('Your game is saved');

    await press('Reload');
    expect(reload).toHaveBeenCalledOnce();
    broken.game = false;
    openApp();
    expect(location.pathname).toBe('/game');
    expect(await button('OWLS: 1')).toBeVisible();
  });

  it('is caught in the game provider too', async () => {
    broken.provider = true;
    openApp();
    expect(await crash()).toHaveTextContent('Something went wrong');
  });

  it('goes back to the game when it was a page opened over it', async () => {
    await playAPoint();
    broken.guide = true;
    history.pushState({ idx: 2 }, '', '/guide');
    openApp();
    await crash();
    await press('Reload');
    expect(location.pathname).toBe('/game');
    openApp();
    expect(await button('OWLS: 1')).toBeVisible();
  });

  it('does not say the game is saved when the last of it could not be stored', async () => {
    await playAPoint();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    await press(/pull thrown/i);
    broken.game = true;
    await press('OWLS: 1');
    expect(await crash()).not.toHaveTextContent('Your game is saved');
  });

  it('with no game leads to setup without asking', async () => {
    broken.guide = true;
    history.replaceState(null, '', '/guide');
    openApp();
    expect(await crash()).not.toHaveTextContent('game is saved');
    await press('Go to game setup');
    expect(reload).toHaveBeenCalledOnce();
    expect(location.pathname).toBe('/');
  });
});

describe('opening the app without the game', () => {
  it('asks first', async () => {
    await playAPoint();
    await breakTheGame();
    await press('Open without this game');
    expect(screen.getByText(/score and clock will be lost/)).toBeVisible();
    await press('Cancel');
    expect(reload).not.toHaveBeenCalled();
    expect(loadPersistedGame()!.state.scores).toEqual({ A: 1, B: 0 });
  });

  it('opens setup, and leaves the rest of the phone’s data as it was', async () => {
    await playAPoint();
    localStorage.setItem(HISTORY_KEY, JSON.stringify([{ id: 'from another day' }]));
    const before = { ...localStorage };
    await breakTheGame();
    await press('Open without this game');
    await press('Leave');
    expect(reload).toHaveBeenCalledOnce();
    // All but the game itself, which setup would offer again.
    const kept = Object.keys(before).filter((key) => key.includes(':local-game:'));
    expect(kept).toHaveLength(1);
    delete before[kept[0]];
    expect({ ...localStorage }).toEqual(before);

    // The game screen is still broken: nothing may lead back to it.
    openApp();
    expect(await screen.findByLabelText('Team 1')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    expect(location.pathname).toBe('/');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('is not needed when the game breaks on going on with it from setup', async () => {
    await playAPoint();
    sessionStorage.clear();
    openApp();
    broken.game = true;
    await press('Continue');
    await crash();
    await press('Reload');
    openApp();
    expect(await screen.findByLabelText('Team 1')).toBeVisible();
    await press('Delete');
    fireEvent.click(within(screen.getByRole('dialog')).getByText('Delete game'));
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });

  it('keeps a tournament game and what it has to send', async () => {
    vi.stubEnv('VITE_TOURNAMENTS', 'true');
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    await playAPoint();
    const gameId = makeItATournaments();
    const sent = loadTournamentGame(gameId);
    const entries = readEntries();
    broken.game = true;
    openApp();
    await crash();
    await press('Open without this game');
    expect(screen.getByText(/stays on this phone/)).toBeVisible();
    await press('Leave');
    expect(loadTournamentGame(gameId)).toEqual(sent);
    expect(readEntries()).toEqual(entries);

    openApp();
    expect(await screen.findByLabelText('Team 1')).toBeVisible();
    expect(loadTournamentGame(gameId)).toEqual(sent);
    expect(readEntries()).toEqual(entries);
  });

  it('says that a game that ended stays in match history', async () => {
    await playAPoint();
    await press('Menu');
    await press('End game');
    await press('End game');
    await waitFor(() => expect(location.pathname).toBe('/report'));
    const filed = localStorage.getItem(HISTORY_KEY);
    broken.provider = true;
    openApp();
    await crash();
    await press('Open without this game');
    expect(screen.getByText(/stays in match history/)).toBeVisible();
    await press('Leave');
    expect(localStorage.getItem(HISTORY_KEY)).toBe(filed);
  });
});

it('a boundary inside the app keeps the rest of it on screen', () => {
  const Broken = () => {
    throw new Error('broken report');
  };
  render(
    <main>
      <p>The rest</p>
      <ErrorBoundary fallback={<p>Not this one</p>}>
        <Broken />
      </ErrorBoundary>
    </main>,
  );
  expect(within(screen.getByRole('main')).getByText('The rest')).toBeVisible();
  expect(screen.getByText('Not this one')).toBeVisible();
});
