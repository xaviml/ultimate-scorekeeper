import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handle, type Env } from '../../../../worker/src/handler';
import App from '../App';
import ReportScreen from '../components/ReportScreen';
import { I18nProvider } from '../i18n';
import { GameProvider } from '../state/GameContext';
import { loadGameHistory } from '../state/gameHistory';
import { createInitialState, defaultConfig } from '../state/gameReducer';
import { loadSharedLink, saveSharedLink } from '../state/sharedLinks';
import { encodeGamePayload } from '../state/sharePayload';
import type { GameState, LogEntry } from '../state/types';

const GAME_KEY = 'ultimate-scorekeeper:game-state';
const API = 'https://share.test';

/**
 * The real Worker, in memory, standing in for the network: what the app sends is
 * what the server would receive, and the answers are the server's own.
 */
let kv: Map<string, string>;
let requests: { method: string; path: string }[];
let networkDown: boolean;

function installServer() {
  kv = new Map();
  requests = [];
  networkDown = false;
  const env: Env = {
    GAMES: {
      get: async (k) => kv.get(k) ?? null,
      put: async (k, v) => void kv.set(k, v),
      delete: async (k) => void kv.delete(k),
    },
    WRITES: { limit: async () => ({ success: true }) },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      if (networkDown) throw new TypeError('Failed to fetch');
      const req = new Request(url, init);
      requests.push({ method: req.method, path: new URL(req.url).pathname });
      return handle(req, env);
    }),
  );
}

const writes = () => requests.filter((r) => r.method !== 'GET');

function entry(type: LogEntry['type'], atMs: number, id: number): LogEntry {
  return { id, wallClock: '10:00:00', atMs, gameSeconds: 0, type };
}

function finishedGame(): GameState {
  const state = createInitialState(structuredClone(defaultConfig));
  state.phase = 'report';
  state.status = 'finished';
  state.config.fieldNumber = '3';
  state.config.teams = {
    A: { name: 'RAVENS', color: '#ff0000' },
    B: { name: 'FOXES', color: '#0000ff' },
  };
  state.scores = { A: 15, B: 12 };
  const at = new Date(2026, 10, 22, 10, 0).getTime();
  state.log = [entry('gameStart', at, 1), entry('gameEnd', at + 3_600_000, 2)];
  return state;
}

function renderReport(state: GameState = finishedGame()) {
  sessionStorage.setItem(GAME_KEY, JSON.stringify(state));
  return render(
    <I18nProvider>
      <GameProvider>
        <ReportScreen />
      </GameProvider>
    </I18nProvider>,
  );
}

/** Lets the payload finish encoding, as it does on a real phone long before a tap. */
const settle = () => act(() => new Promise((r) => setTimeout(r, 30)));

const bar = () => document.querySelector('[data-report-actions]') as HTMLElement | null;
/** The bar's buttons, by name, left to right — none when there is no bar. */
const buttonNames = () => {
  const el = bar();
  return el
    ? within(el)
        .getAllByRole('button')
        .map((b) => b.textContent?.trim())
    : [];
};

let share: ReturnType<typeof vi.fn>;
let writeText: ReturnType<typeof vi.fn>;

function setOnline(online: boolean) {
  Object.defineProperty(navigator, 'onLine', { value: online, configurable: true });
  act(() => {
    window.dispatchEvent(new Event(online ? 'online' : 'offline'));
  });
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.stubEnv('VITE_SHARE_API_URL', API);
  installServer();
  share = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'share', { value: share, configurable: true });
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  // @ts-expect-error -- removing the stub put on navigator above
  delete navigator.share;
});

describe('sharing a report', () => {
  it('creates the link on the first share and sends the result, field, start and link', async () => {
    const game = finishedGame();
    renderReport(game);
    await settle();

    fireEvent.click(within(bar()!).getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));

    const { text } = share.mock.calls[0][0] as { text: string };
    const [score, details, blank, link] = text.split('\n');
    expect(score).toBe('RAVENS 15 — 12 FOXES');
    expect(details).toBe('Field 3 · 22/11/2026 10:00');
    expect(blank).toBe('');
    const linkId = loadSharedLink(game.id)!.linkId;
    expect(link).toBe(`${location.origin}${location.pathname}#/s/${linkId}`);
    expect(writes()).toEqual([{ method: 'POST', path: '/games' }]);
  });

  it('sends the same link again without uploading, inside the tap', async () => {
    renderReport();
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    await settle();

    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    // Synchronously: the share sheet is only allowed while the tap is still live.
    expect(share).toHaveBeenCalledTimes(2);
    expect(share.mock.calls[1][0]).toEqual(share.mock.calls[0][0]);
    expect(writes()).toHaveLength(1);
    await settle();
  });

  it('updates the same link when the game has changed since it was shared', async () => {
    const game = finishedGame();
    const created = await handleCreate(game);
    saveSharedLink(game.id, { ...created, fingerprint: 'an older version' });
    renderReport(game);
    await settle();

    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));

    expect(writes()).toEqual([
      { method: 'POST', path: '/games' },
      { method: 'PUT', path: `/games/${created.linkId}` },
    ]);
    expect(loadSharedLink(game.id)!.linkId).toBe(created.linkId);
  });

  it('asks for a second tap when the phone refuses the share sheet after the upload', async () => {
    share.mockRejectedValueOnce(new DOMException('no activation', 'NotAllowedError'));
    renderReport();
    await settle();

    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    const again = await screen.findByRole('button', { name: 'Ready — tap to share' });

    fireEvent.click(again);
    expect(share).toHaveBeenCalledTimes(2);
    expect(writes()).toHaveLength(1);
    await settle();
  });

  it('copies the same text and link where there is no share sheet', async () => {
    // @ts-expect-error -- a browser without Web Share
    delete navigator.share;
    renderReport();
    await settle();

    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    await screen.findByRole('button', { name: 'Copied!' });

    const text = writeText.mock.calls[0][0] as string;
    expect(text.split('\n')[0]).toBe('RAVENS 15 — 12 FOXES');
    expect(text).toMatch(/#\/s\/[0-9A-Za-z]{10}$/);
  });

  it('offers Share with a share sheet, and Copy link in its place without one, beside Copy', async () => {
    const { unmount } = renderReport();
    await settle();
    expect(buttonNames()).toEqual(['Share', 'Copy text']);
    unmount();

    // @ts-expect-error -- a browser without Web Share
    delete navigator.share;
    renderReport();
    await settle();
    expect(buttonNames()).toEqual(['Copy link', 'Copy text']);
  });

  it('is hidden while the share server does not answer, though the browser says online', async () => {
    // Airplane mode on a laptop whose virtual network is still up: online, no internet.
    networkDown = true;
    renderReport();
    await settle();
    expect(buttonNames()).toEqual([]);

    // Asked again when the app comes back to the foreground.
    networkDown = false;
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await settle();
    expect(buttonNames()).toEqual(['Share', 'Copy text']);
  });

  it('goes away when a share fails because the connection just went', async () => {
    renderReport();
    await settle();
    networkDown = true;

    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(buttonNames()).toEqual([]));
    expect(share).not.toHaveBeenCalled();
  });

  it('is not offered without a connection, and comes back with one', async () => {
    renderReport();
    await settle();
    setOnline(false);
    expect(buttonNames()).toEqual([]);
    setOnline(true);
    await settle();
    expect(buttonNames()).toEqual(['Share', 'Copy text']);
  });

  it('is offered for a game left from the menu, but never during play', async () => {
    const left = finishedGame();
    left.status = 'paused';
    const { unmount } = renderReport(left);
    await settle();
    expect(buttonNames()).toEqual(['Share', 'Copy text']);
    unmount();
    requests = [];

    const playing = finishedGame();
    playing.phase = 'game';
    playing.status = 'live';
    sessionStorage.setItem(GAME_KEY, JSON.stringify(playing));
    render(
      <I18nProvider>
        <GameProvider>
          <ReportScreen mode="live" onBack={() => {}} />
        </GameProvider>
      </I18nProvider>,
    );
    await settle();
    expect(buttonNames()).toEqual([]);
    // Nothing is asked of the server while the game is being played.
    expect(requests).toEqual([]);
  });
});

describe('keeping a shared link up to date', () => {
  /** A game this phone shared before it was corrected: the link holds an older version. */
  async function sharedThenChanged(game = finishedGame()) {
    const created = await handleCreate(game);
    saveSharedLink(game.id, { ...created, fingerprint: 'an older version' });
    requests = [];
    return { game, ...created };
  }

  it('updates the link by itself when the report opens on a corrected game', async () => {
    const { game, linkId } = await sharedThenChanged();
    renderReport(game);

    await waitFor(() => expect(writes()).toEqual([{ method: 'PUT', path: `/games/${linkId}` }]));
    expect(share).not.toHaveBeenCalled();
    // Up to date now, so the next Share goes straight out.
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    expect(share).toHaveBeenCalledTimes(1);
    expect(writes()).toHaveLength(1);
    await settle();
  });

  it('leaves an unchanged link alone', async () => {
    const game = finishedGame();
    const { unmount } = renderReport(game);
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    unmount();
    requests = [];

    renderReport(game);
    await settle();
    expect(writes()).toEqual([]);
  });

  it('uploads nothing for a game that was never shared', async () => {
    renderReport();
    await settle();
    expect(writes()).toEqual([]);
  });

  it('waits for a connection, then updates', async () => {
    const { game, linkId } = await sharedThenChanged();
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    renderReport(game);
    await settle();
    expect(writes()).toEqual([]);

    setOnline(true);
    await waitFor(() => expect(writes()).toEqual([{ method: 'PUT', path: `/games/${linkId}` }]));
  });

  it('never replaces a link the server no longer has without a tap', async () => {
    const { game, linkId } = await sharedThenChanged();
    kv.delete(`game:${linkId}`);
    renderReport(game);

    await waitFor(() => expect(writes()).toEqual([{ method: 'PUT', path: `/games/${linkId}` }]));
    await settle();
    expect(writes().some((r) => r.method === 'POST')).toBe(false);
    expect(loadSharedLink(game.id)!.linkId).toBe(linkId);
  });
});

/** Creates a game on the fake server directly, as an earlier share from this phone would have. */
async function handleCreate(game: GameState) {
  const res = await fetch(`${API}/games`, { method: 'POST', body: await encodeGamePayload(game) });
  const { id, token } = (await res.json()) as { id: string; token: string };
  return { linkId: id, token };
}

function openLink(linkId: string) {
  history.replaceState(null, '', `#/s/${linkId}`);
  return render(
    <I18nProvider>
      <GameProvider>
        <App />
      </GameProvider>
    </I18nProvider>,
  );
}

describe('opening a shared link', () => {
  it('shows the report on a page of its own, with the menu and no way back', async () => {
    const { linkId } = await handleCreate(finishedGame());
    openLink(linkId);

    await screen.findByText('Point by point');
    const card = document.querySelector('[data-score-card]') as HTMLElement;
    expect(within(card).getByText('RAVENS')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Back/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'New game' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start new game' }));
    expect(await screen.findByRole('button', { name: 'Start game' })).toBeVisible();
  });

  it('shares on the link it was opened from, without creating another', async () => {
    const { linkId } = await handleCreate(finishedGame());
    requests = [];
    openLink(linkId);
    await screen.findByText('Point by point');
    await settle();

    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    expect(share).toHaveBeenCalledTimes(1);
    expect((share.mock.calls[0][0] as { text: string }).text).toMatch(new RegExp(`#/s/${linkId}$`));
    expect(writes()).toEqual([]);
    await settle();
  });

  it('reads the game without keeping it on this phone', async () => {
    const { linkId } = await handleCreate(finishedGame());
    openLink(linkId);
    await screen.findByText('Point by point');

    expect(screen.queryByRole('button', { name: /match history/i })).toBeNull();
    expect(loadGameHistory()).toEqual([]);
  });

  it('shows a not-found page for a link that leads nowhere', async () => {
    openLink('AAAAAAAAAA');

    expect(await screen.findByRole('heading', { name: 'Game not found' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start new game' }));
    expect(await screen.findByRole('button', { name: 'Start game' })).toBeVisible();
  });

  it('asks to update the app when the game cannot be drawn, rather than calling it missing', async () => {
    // Shaped like a game, so the server takes it, but the report cannot draw it — what
    // an old cached copy of the app meets in a game saved by a newer one.
    const broken = { ...finishedGame(), points: [null] } as unknown as GameState;
    const { linkId } = await handleCreate(broken);
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    openLink(linkId);

    expect(await screen.findByText(/can't be shown on this version of the app/)).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Game not found' })).toBeNull();
    quiet.mockRestore();
  });

  it('tells a lost connection apart from a missing game, and tries again', async () => {
    const { linkId } = await handleCreate(finishedGame());
    networkDown = true;
    openLink(linkId);

    expect(await screen.findByText(/Couldn't load the game/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Game not found' })).toBeNull();

    networkDown = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Point by point')).toBeVisible();
  });
});
