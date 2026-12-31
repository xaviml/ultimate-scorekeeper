import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { I18nProvider } from '../i18n';
import { GameProvider } from '../state/GameContext';
import { decodeGamePayload } from '../state/sharePayload';
import fixture from './gamesBeforeEvents.json';
import realGames from './realGames.json';

/**
 * Games saved by the last build before games were events (e2418c3) still open, from
 * match history and from a shared link, with the report that build showed.
 *
 * `report` and `log` in the fixture are what that build copied with the report's Copy
 * text and the full log's Copy. They are a record of the past: when one of these tests
 * fails, the app has changed how an old game reads, and the fixture is not what to fix.
 *
 * Two games were scored on that build for this test: one with everything recorded,
 * corrections included, and one left from the menu with nothing recorded but the score.
 * The other five are the real ones of realGames.test.ts.
 */
interface OldGame {
  name: string;
  /** The game as match history held it, undo stack and all, written as a payload. */
  archived: string;
  /** What the share server holds for it. */
  link: string;
  report: string[];
  log: string[];
}

const games: OldGame[] = [
  { name: 'left from the menu', ...fixture.made[0] },
  { name: 'with everything recorded', ...fixture.made[1] },
  ...realGames.map((payload, i) => ({
    name: `real game ${i + 1}`,
    archived: payload,
    link: payload,
    ...fixture.real[i],
  })),
];

/**
 * The app has moved since the fixture was made, so the last line of a report, the app's
 * address, is the one line that reads differently now. Every other line is as it was.
 */
function sinceTheMove(report: string[]) {
  expect(report[report.length - 1]).toBe('https://xaviml.github.io/ultimate-scorekeeper/');
  return [...report.slice(0, -1), 'https://ulti-scorekeeper.app/'];
}

async function stored(payload: string) {
  const decoded = await decodeGamePayload(payload);
  if (!decoded.ok) throw new Error(decoded.reason);
  return decoded.game;
}

let writeText: ReturnType<typeof vi.fn>;

/** Presses a copy button and returns what it copied, line by line. */
async function copied(button: HTMLElement): Promise<string[]> {
  writeText.mockClear();
  fireEvent.click(button);
  await waitFor(() => expect(writeText).toHaveBeenCalled());
  await act(async () => {}); // the button says "Copied"
  return (writeText.mock.calls[0][0] as string).split('\n');
}

/** Opens the app at a report's address and copies the report and its full log. */
async function openReport(address: string) {
  history.replaceState(null, '', address);
  render(
    <I18nProvider>
      <GameProvider>
        <App />
      </GameProvider>
    </I18nProvider>,
  );
  const report = await copied(await screen.findByRole('button', { name: 'Copy text' }));
  fireEvent.click(screen.getByRole('button', { name: 'Logs' }));
  const log = await copied(screen.getByRole('button', { name: 'Copy' }));
  return { report, log };
}

/** The share server, holding one game. Copying a report needs it to answer. */
function serve(payload: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.endsWith('/games/old')
        ? new Response(JSON.stringify({ payload }))
        : new Response(null, { status: 404 }),
    ),
  );
}

describe('games saved before games were events', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    // The time zone the fixture was made in: a report shows its start and finish times.
    vi.stubEnv('TZ', 'UTC');
    vi.stubEnv('VITE_SHARE_API_URL', 'https://share.test');
    writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(games)('$name opens from match history as it did', async (game) => {
    const archive = await Promise.all(games.map((g) => stored(g.archived)));
    localStorage.setItem('ultimate-scorekeeper:game-history', JSON.stringify(archive));
    serve(game.link);

    const { id } = await stored(game.archived);
    const opened = await openReport(`/history/${id}`);

    expect(opened).toEqual({ report: sinceTheMove(game.report), log: game.log });
    // The list is still mounted under the report, with every game in it.
    expect(document.querySelectorAll('[data-past-game]')).toHaveLength(games.length);
  });

  it.each(games)('$name opens from its shared link as it did', async (game) => {
    serve(game.link);
    // As it was sent then, when the app's addresses were hashes.
    const opened = await openReport('/#/s/old');
    expect(opened).toEqual({ report: sinceTheMove(game.report), log: game.log });
  });
});
