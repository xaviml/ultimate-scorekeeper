import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ConfigScreen from '../components/ConfigScreen';
import PastGamesScreen from '../components/PastGamesScreen';
import ReportScreen from '../components/ReportScreen';
import { I18nProvider } from '../i18n';
import { dicts, type Lang, type TFunc } from '../i18n/useT';
import { formatInGameZone, formatTime } from '../state/dateFormat';
import { GameProvider } from '../state/GameContext';
import { groupGamesByDate, loadGameHistory, saveGameToHistory } from '../state/gameHistory';
import { StateCtx } from '../state/gameHooks';
import { reviveGameState } from '../state/persistence';
import { reportMeta, shareMessage } from '../state/reportCard';
import { decodeGamePayload, encodeGamePayload } from '../state/sharePayload';
import { createInitialState, defaultConfig } from '@scorekeeper/core';
import type { GameState } from '@scorekeeper/core';
import { storedGame } from './gameStorage';
import realGames from './realGames.json';
import { stubShareServer } from './shareServerStub';

const SYDNEY = 'Australia/Sydney';
const MADRID = 'Europe/Madrid';

/** 09:00 on Sunday 22 November in Sydney, still 23:00 on Saturday in Madrid. */
const START = Date.UTC(2026, 10, 21, 22, 0);
const HOUR = 3_600_000;

/** The zone of the phone reading, whatever machine the tests run on. */
const readFrom = (zone: string) => vi.stubEnv('TZ', zone);

const translate =
  (lang: Lang): TFunc =>
  (key, vars) =>
    dicts[lang][key].replace(/\{(\w+)\}/g, (_, name: string) => String(vars?.[name] ?? ''));
const t = translate('en');

function playedIn(timeZone: string | undefined, atMs = START): GameState {
  const state = createInitialState(structuredClone(defaultConfig));
  return {
    ...state,
    phase: 'report',
    status: 'finished',
    timeZone,
    config: { ...state.config, fieldNumber: '3' },
    log: [
      { id: 1, atMs, gameSeconds: 0, type: 'gameStart' },
      { id: 2, atMs: atMs + HOUR, gameSeconds: 3600, type: 'gameEnd' },
    ],
  };
}

async function copiedText(state: GameState): Promise<string> {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  stubShareServer();
  render(
    <I18nProvider>
      <GameProvider>
        <StateCtx.Provider value={state}>
          <ReportScreen />
        </StateCtx.Provider>
      </GameProvider>
    </I18nProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Copy text' }));
  await screen.findByText('Copied!');
  return writeText.mock.calls[0][0] as string;
}

/** Match history as it reads: each day's heading and the start times under it. */
function historyOf(...games: GameState[]) {
  games.forEach(saveGameToHistory);
  const { container } = render(
    <I18nProvider>
      <GameProvider>
        <PastGamesScreen openId={null} />
      </GameProvider>
    </I18nProvider>,
  );
  return {
    days: screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent),
    times: [...container.querySelectorAll('[data-past-game] .font-clock.text-sm')].map(
      (e) => e.textContent,
    ),
  };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('a game read from another time zone', () => {
  beforeEach(() => void readFrom(MADRID));

  it('says when it was played there, and where, on the report and the shared message', () => {
    const game = playedIn(SYDNEY);
    expect(reportMeta(game, t)).toEqual(['Field 3', '22/11/2026 09:00, Sydney time', '60 min']);
    expect(shareMessage(game, t, 'https://x')).toContain(
      '\nField 3 · 22/11/2026 09:00, Sydney time\n',
    );
  });

  it('does so in the copied text', async () => {
    const text = await copiedText(playedIn(SYDNEY));
    expect(text).toContain('\nStarted: 09:00:00, Sydney time\nFinished: 10:00:00, Sydney time\n');
  });

  it('is filed in match history under the day it was there', () => {
    expect(historyOf(playedIn(SYDNEY))).toEqual({
      days: ['Sunday, 22 November 2026'],
      times: ['09:00, Sydney time'],
    });
  });

  it('keeps one heading per day when games of two zones alternate', () => {
    // In Sydney it is Sunday already; the game in between is on Saturday in Madrid.
    const games = [
      playedIn(SYDNEY, START - HOUR),
      playedIn(MADRID, START),
      playedIn(SYDNEY, START + HOUR / 2),
    ];
    games.forEach(saveGameToHistory);
    const groups = groupGamesByDate(loadGameHistory());
    expect(groups.map((g) => [g.key, g.games.length])).toEqual([
      ['2026-11-22', 2],
      ['2026-11-21', 1],
    ]);
  });

  it('keeps its zone through a shared link', async () => {
    const decoded = await decodeGamePayload(await encodeGamePayload(playedIn(SYDNEY)));
    if (!decoded.ok) throw new Error(decoded.reason);
    expect(reportMeta(reviveGameState(decoded.game), t)[1]).toBe('22/11/2026 09:00, Sydney time');
  });

  it.each([
    ['en', '19:00, Buenos Aires time'],
    ['es', '19:00, hora de Buenos Aires'],
    ['ca', '19:00, hora a Buenos Aires'],
  ] as const)('names the place in %s', (lang, text) => {
    const zone = 'America/Argentina/Buenos_Aires';
    expect(formatInGameZone(formatTime, START, zone, translate(lang))).toBe(text);
  });

  it('names a fixed offset the way it is read, not the way its id is signed', () => {
    expect(formatInGameZone(formatTime, START, 'Etc/GMT+5', t)).toBe('17:00, GMT-5 time');
  });
});

describe.each([
  ['read in the time zone it was played in', SYDNEY],
  ['read where the clocks say the same', 'Australia/Melbourne'],
  ['from before games kept their zone', undefined],
  ['with a zone this browser does not know', 'Mars/Olympus_Mons'],
])('a game %s', (_, zone) => {
  beforeEach(() => void readFrom(SYDNEY));

  it('shows its times with no label', async () => {
    const game = playedIn(zone);
    expect(reportMeta(game, t)).toEqual(['Field 3', '22/11/2026 09:00', '60 min']);
    expect(shareMessage(game, t, 'https://x')).toContain('\nField 3 · 22/11/2026 09:00\n');
    expect(await copiedText(game)).toContain('\nStarted: 09:00:00\nFinished: 10:00:00\n');
  });

  it('is in match history with no label', () => {
    expect(historyOf(playedIn(zone))).toEqual({
      days: ['Sunday, 22 November 2026'],
      times: ['09:00'],
    });
  });
});

it('shows a game shared by the previous version in the time of whoever reads it', async () => {
  const decoded = await decodeGamePayload(realGames[0]);
  if (!decoded.ok) throw new Error(decoded.reason);
  const game = reviveGameState(decoded.game);
  const start = game.log.find((e) => e.type === 'gameStart')!;
  start.atMs = START;

  readFrom(SYDNEY);
  expect(reportMeta(game, t)).toContain('22/11/2026 09:00');
  readFrom(MADRID);
  expect(reportMeta(game, t)).toContain('21/11/2026 23:00');
});

it('keeps the time zone of the phone that starts the game', () => {
  readFrom(SYDNEY);
  render(
    <I18nProvider>
      <GameProvider>
        <ConfigScreen />
      </GameProvider>
    </I18nProvider>,
  );
  fireEvent.change(screen.getByLabelText('Team 1'), { target: { value: 'Ravens' } });
  fireEvent.change(screen.getByLabelText('Team 2'), { target: { value: 'Foxes' } });
  fireEvent.click(screen.getByRole('button', { name: 'Start game' }));

  // A reload elsewhere rebuilds the game from its events: the zone is in them.
  readFrom(MADRID);
  expect(storedGame().timeZone).toBe(SYDNEY);
});
