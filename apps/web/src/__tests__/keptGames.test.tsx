import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_CATCH_UP_SECONDS } from '@scorekeeper/core';
import App from '../App';
import { whistle } from '../audio/whistle';
import { I18nProvider } from '../i18n';
import { GameProvider } from '../state/GameContext';
import { loadGameHistory } from '../state/gameHistory';
import { loadPersistedGame } from '../state/persistence';
import { saveEntry } from '../state/tournamentEntries';
import { saveTournamentGame } from '../state/tournamentGameStorage';
import { openRules } from './configFields';
import { FakeEventSource } from './fakeEventSource';
import { FakeLocks } from './fakeLocks';

/** A local game being played is kept when the app is closed, and setup offers to go on with it. */

vi.mock('../audio/whistle', () => ({ whistle: vi.fn() }));

const PREFIX = 'ultimate-scorekeeper:local-game:';
const T = new Date('2026-12-26T10:00:00').getTime();
const HOUR = 60 * 60 * 1000;

const locks = new FakeLocks();

function openApp(address = '/') {
  history.replaceState(null, '', address);
  render(
    <I18nProvider>
      <GameProvider>
        <App />
      </GameProvider>
    </I18nProvider>,
  );
}
/** The app closes, tab and all, and is opened again `ms` later. */
async function reopen(ms = 0, address = '/') {
  cleanup();
  locks.reset();
  sessionStorage.clear();
  vi.setSystemTime(Date.now() + ms);
  openApp(address);
  await settle();
}
/** Lets the locks answer. */
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done))));

const press = (name: string | RegExp) =>
  act(async () => void fireEvent.click(screen.getByRole('button', { name })));
const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);

async function start(a = 'OWLS', b = 'CROWS') {
  fireEvent.change(screen.getByLabelText('Team 1'), { target: { value: a } });
  fireEvent.change(screen.getByLabelText('Team 2'), { target: { value: b } });
  await press('Start game');
  await press('Start game');
}
async function goal(team = 'OWLS', from = 0) {
  await press(/pull thrown/i);
  wait(60_000);
  await press(`${team}: ${from}`);
}
async function endGame() {
  await press('Menu');
  await press('End game');
  await press('End game');
}

const offers = () => [...document.querySelectorAll<HTMLElement>('[data-kept-game]')];
const kept = () => Object.keys(localStorage).filter((key) => key.startsWith(PREFIX));
const inHand = () => loadPersistedGame()?.state;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  locks.reset();
  Object.defineProperty(navigator, 'locks', { configurable: true, value: locks });
  vi.useFakeTimers({ toFake: ['Date'], now: T });
  vi.mocked(whistle).mockClear();
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'locks');
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('closing the app during a game', () => {
  it('offers it on setup, with its teams and score, without opening it', async () => {
    openApp();
    await start();
    await goal();
    await reopen(5 * 60_000);
    expect(location.pathname).toBe('/');
    expect(screen.getByLabelText('Team 1')).toHaveValue('');
    expect(offers()).toHaveLength(1);
    expect(offers()[0]).toHaveTextContent(/1OWLS.*0CROWS/);
  });

  it('goes on with it as a reload does, the time away counted', async () => {
    openApp();
    await start();
    await goal();
    await goal('CROWS', 0);
    const before = loadPersistedGame()!;
    await reopen(10 * 60_000);
    vi.mocked(whistle).mockClear();
    await press('Continue');

    expect(location.pathname).toBe('/game');
    expect(loadPersistedGame()).toEqual(before);
    // Two points of a minute, and the ten away.
    expect(screen.getByText('12:00')).toBeVisible();
    // The pull's whistles all fell due meanwhile.
    expect(whistle).not.toHaveBeenCalled();

    // Undoing still works, and what follows is kept too.
    await press(/pull thrown/i);
    await goalUndone('CROWS: 1');
    expect(inHand()!.scores).toEqual({ A: 1, B: 0 });
    await reopen();
    expect(offers()[0]).toHaveTextContent(/1OWLS.*0CROWS/);
  });

  it('counts no more of a long absence than a reload does, and in a day stops offering it', async () => {
    openApp();
    await start();
    await goal();
    await reopen(20 * HOUR);
    await press('Continue');
    const minutes = MAX_CATCH_UP_SECONDS / 60 + 1;
    expect(screen.getByText(`${minutes}:00`)).toBeVisible();

    await reopen(5 * HOUR);
    expect(offers()).toEqual([]);
    expect(kept()).toEqual([]);
  });

  it('is not offered before it has kicked off', async () => {
    openApp();
    fireEvent.change(screen.getByLabelText('Team 1'), { target: { value: 'OWLS' } });
    fireEvent.change(screen.getByLabelText('Team 2'), { target: { value: 'CROWS' } });
    await press('Start game');
    await reopen();
    expect(offers()).toEqual([]);
  });

  it.each(['/game', '/report'])('leads from %s to setup, which offers it', async (address) => {
    openApp();
    await start();
    await reopen(0, address);
    expect(location.pathname).toBe('/');
    expect(offers()).toHaveLength(1);
    await press('Continue');
    expect(location.pathname).toBe('/game');
    expect(history.state).toMatchObject({ idx: 1 });
  });

  it('keeps it while another is played, and offers both, the latest first', async () => {
    openApp();
    await start();
    await reopen(1000);
    await start('BATS', 'WRENS');
    await goal('BATS');
    await reopen(1000);
    expect(offers().map((card) => card.textContent)).toEqual([
      expect.stringContaining('BATS'),
      expect.stringContaining('OWLS'),
    ]);
  });
});

/** A long press on a score panel, which takes the goal back. */
async function goalUndone(name: string) {
  const panel = screen.getByRole('button', { name });
  fireEvent.pointerDown(panel);
  await act(async () => void (await new Promise((done) => setTimeout(done, 900))));
  fireEvent.pointerUp(panel);
}

it('a reload goes on without asking', async () => {
  openApp();
  await start();
  await goal();
  cleanup();
  locks.reset();
  openApp('/game');
  await settle();
  expect(location.pathname).toBe('/game');
  expect(screen.getByRole('button', { name: 'OWLS: 1' })).toBeVisible();
  expect(offers()).toEqual([]);
});

describe('a game is no longer offered', () => {
  it('once discarded, which asks first', async () => {
    openApp();
    await start();
    await reopen();
    await press('Delete');
    const dialog = () => within(screen.getByRole('dialog'));
    expect(dialog().getByText(/OWLS 0 — 0 CROWS/)).toBeVisible();
    fireEvent.click(dialog().getByText('Cancel'));
    expect(offers()).toHaveLength(1);

    await press('Delete');
    fireEvent.click(dialog().getByText('Delete game'));
    expect(offers()).toEqual([]);
    await reopen();
    expect(offers()).toEqual([]);
  });

  it('once its last point is scored, and is again if that is undone', async () => {
    openApp();
    openRules();
    const [target] = screen.getAllByLabelText('Score');
    fireEvent.change(target, { target: { value: '1' } });
    fireEvent.blur(target);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Play a half-time' }));
    await start();
    expect(kept()).toHaveLength(1);
    await goal();
    expect(inHand()!.status).toBe('finished');
    expect(kept()).toEqual([]);
    expect(loadGameHistory()).toHaveLength(1);

    await goalUndone('OWLS: 1');
    expect(kept()).toHaveLength(1);
  });

  it('once left with End game, until it is resumed', async () => {
    openApp();
    await start();
    await goal();
    await endGame();
    await waitFor(() => expect(location.pathname).toBe('/report'));
    expect(kept()).toEqual([]);
    expect(loadGameHistory()).toHaveLength(1);

    await press('Back to the game');
    expect(kept()).toHaveLength(1);
  });

  it('once left for a new one', async () => {
    openApp();
    await start();
    await goal();
    await press('Menu');
    await press('Start new game');
    await press('Leave');
    await settle();
    expect(kept()).toEqual([]);
    expect(offers()).toEqual([]);
  });
});

describe('with another tab', () => {
  const back = () => act(async () => void document.dispatchEvent(new Event('visibilitychange')));

  it('does not offer the game it is scoring, until it is closed', async () => {
    openApp();
    await start();
    const { id } = inHand()!;
    cleanup();
    sessionStorage.clear();
    locks.reset();
    void locks.otherTabTakes(id);
    openApp();
    await settle();
    expect(offers()).toEqual([]);

    locks.reset();
    await back();
    expect(offers()).toHaveLength(1);
  });

  it('does not take the game from one that has opened it since', async () => {
    openApp();
    await start();
    const { id } = inHand()!;
    await reopen();
    void locks.otherTabTakes(id);
    await press('Continue');
    await settle();
    expect(location.pathname).toBe('/');
    expect(offers()).toEqual([]);
    expect(locks.takenFromOtherTab).toBe(false);
    expect(kept()).toHaveLength(1);
  });

  it('a duplicated one lets go of the game and leaves it stored', async () => {
    openApp();
    await start();
    const { id } = inHand()!;
    const stored = localStorage.getItem(PREFIX + id);
    cleanup();
    locks.reset();
    void locks.otherTabTakes(id);
    openApp('/game');
    await settle();
    await waitFor(() => expect(location.pathname).toBe('/'));
    expect(localStorage.getItem(PREFIX + id)).toBe(stored);
    expect(offers()).toEqual([]);
  });

  it('does not touch a game being scored there when another is scored here', async () => {
    openApp();
    await start();
    const { id } = inHand()!;
    const stored = localStorage.getItem(PREFIX + id);
    cleanup();
    sessionStorage.clear();
    openApp();
    await start('BATS', 'WRENS');
    await goal('BATS');
    await endGame();
    expect(localStorage.getItem(PREFIX + id)).toBe(stored);
  });

  it('brought back by the browser after the game went on, has it as it is now', async () => {
    openApp();
    await start();
    const then = { ...sessionStorage };
    await goal();
    cleanup();
    locks.reset();
    sessionStorage.clear();
    Object.entries(then).forEach(([key, value]) => sessionStorage.setItem(key, value as string));
    openApp('/game');
    expect(screen.getByRole('button', { name: 'OWLS: 1' })).toBeVisible();
  });

  it('without Web Locks lets go of the game once it is scored there', async () => {
    Reflect.deleteProperty(navigator, 'locks');
    openApp();
    await start();
    await reopen();
    await press('Continue');
    const [key] = kept();
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key, oldValue: '{}', newValue: '{}' }));
    });
    await waitFor(() => expect(location.pathname).toBe('/'));
    expect(kept()).toEqual([key]);
  });
});

describe('storage that cannot be used', () => {
  it('ignores a kept game it cannot read, and offers the rest', async () => {
    openApp();
    await start();
    const [key] = kept();
    const game = JSON.parse(localStorage.getItem(key)!) as { events: object[] };
    const newer = [{ ...game.events[0], v: 99 }];
    localStorage.setItem(`${PREFIX}broken`, '{"id":');
    localStorage.setItem(`${PREFIX}odd`, JSON.stringify({ id: 'odd', events: [null] }));
    localStorage.setItem(`${PREFIX}newer`, JSON.stringify({ id: 'newer', events: newer }));
    await reopen();
    expect(offers()).toHaveLength(1);
    // A newer version may still read its own.
    expect(kept().sort()).toEqual([key, `${PREFIX}newer`].sort());
  });

  it('plays on when there is no room to keep the game', async () => {
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (this === localStorage) throw new DOMException('full', 'QuotaExceededError');
      setItem.call(this, key, value);
    });
    openApp();
    await start();
    await goal();
    expect(inHand()!.scores).toEqual({ A: 1, B: 0 });
    await reopen();
    expect(screen.getByLabelText('Team 1')).toBeVisible();
    expect(offers()).toEqual([]);
  });
});

it('a tournament game is neither kept nor offered', async () => {
  vi.stubEnv('VITE_TOURNAMENTS', 'true');
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
  );
  vi.stubGlobal('EventSource', FakeEventSource);
  openApp();
  await start();
  const { state, events } = loadPersistedGame()!;
  const [key] = kept();
  const text = localStorage.getItem(key)!;
  saveEntry({ gameId: state.id, token: 'abc', divisionId: 'd1' });
  saveTournamentGame(state.id, { events, confirmed: 1, stop: null });
  cleanup();
  locks.reset();
  openApp('/game');
  await goal();
  expect(kept()).toEqual([]);

  // Not even one found there, as a build without tournaments would leave it.
  localStorage.setItem(key, text);
  await reopen();
  expect(offers()).toEqual([]);
});

it('a local game asks nothing of the server', async () => {
  vi.stubEnv('VITE_TOURNAMENTS', 'true');
  const fetch = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
  vi.stubGlobal('fetch', fetch);
  openApp();
  await start();
  await reopen();
  await press('Continue');
  await goal();
  expect(fetch).not.toHaveBeenCalled();
});
