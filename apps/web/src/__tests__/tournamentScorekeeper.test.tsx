import type {
  DivisionRules,
  DivisionStats,
  GameRegistration,
  ScorekeeperEntry,
} from '@scorekeeper/contracts';
import { replayGame, type GameEvent } from '@scorekeeper/core';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { divisionRulesFrom, GRASS_TEMPLATE } from '../state/templates';
import { FakeEventServer } from './fakeEventServer';
import { FakeEventSource } from './fakeEventSource';
import { FakeLocks } from './fakeLocks';
import { loadEntries } from '../state/tournamentEntries';

const RULES: DivisionRules = {
  ...divisionRulesFrom(GRASS_TEMPLATE),
  waterBreaks: { enabled: true, atScores: [4, 12], durationSeconds: 180 },
};
const TEAMS = [
  { id: 'f', name: 'FOXES', color: '#00aa00', players: [] },
  { id: 'r', name: 'RAVENS', color: '#111111', players: [] },
];
const SCORE_ONLY: DivisionStats = {
  goals: false,
  turnovers: false,
  turnoverPlayers: false,
  passes: false,
};

/** Our server, as far as a scorekeeper goes. */
const server = {
  rules: RULES,
  stats: SCORE_ONLY,
  teams: TEAMS as NonNullable<ScorekeeperEntry['setup']>['teams'],
  revoked: false,
  /** Whether the link is no more, as a game's own is once the game is removed. */
  gone: false,
  /** A token that was revoked while another works. */
  dead: '',
  down: false,
  /** The prepared game the link is for, if it is one's. */
  game: null as ScorekeeperEntry['game'],
  /** What it answers to a registration instead of storing it. */
  changed: false,
  games: new Map<string, FakeEventServer>(),
  registrations: [] as GameRegistration[],
  requests: [] as string[],
  /** Whether it has heard lately from the phone that is scoring. */
  online: true,
};

const json = (body: unknown) => new Response(JSON.stringify(body));

async function answer(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const path = new URL(String(input), location.origin).pathname;
  server.requests.push(path);
  if (server.down) throw new TypeError('Failed to fetch');
  const [, token, gameId, part] =
    /^\/api\/public\/links\/([^/]+)(?:\/games\/([^/]+)(?:\/([a-z]+))?)?$/.exec(path) ?? [];
  if (!token) return new Response(null, { status: 404 });
  if (!gameId) {
    const entry: ScorekeeperEntry = {
      tournament: 'Spring Cup',
      slug: 'spring-cup',
      division: 'Mixed',
      revoked: server.revoked,
      game: server.revoked ? null : server.game,
      setup: server.revoked
        ? null
        : { divisionId: 'd1', rules: server.rules, stats: server.stats, teams: server.teams },
    };
    return json(entry);
  }
  if (server.gone) return new Response(null, { status: 404 });
  if (server.revoked || token === server.dead) return new Response(null, { status: 410 });
  const scored = server.games.get(gameId);
  if (part === 'control') {
    if (init?.method !== 'POST') return json({ online: server.online });
    const control = ++scored!.control;
    return json({ ok: true, control, divisionId: 'd1', events: scored!.events });
  }
  if (part === 'alive') return new Response(null, { status: 204 });
  if (part === 'link') return json({ link: { token: 'own' } });
  const body = JSON.parse(String(init!.body)) as GameRegistration & { events: GameEvent[] };
  if (part === 'events') return json(scored!.append(body.events));
  if (server.changed) return json({ ok: false, reason: 'changed' });
  server.registrations.push(body);
  const game = new FakeEventServer();
  game.append([body.start as GameEvent]);
  server.games.set(gameId, game);
  return json({ ok: true });
}

async function openApp(path: string) {
  cleanup();
  vi.resetModules();
  const { default: App } = await import('../App');
  const { I18nProvider } = await import('../i18n');
  const { GameProvider } = await import('../state/GameContext');
  history.replaceState(null, '', path);
  render(
    <I18nProvider>
      <GameProvider>
        <App />
      </GameProvider>
    </I18nProvider>,
  );
}

const button = (name: string | RegExp) => screen.findByRole('button', { name });
const press = async (name: string | RegExp) => fireEvent.click(await button(name));
const select = (label: string) => screen.getByRole<HTMLSelectElement>('combobox', { name: label });
const nameBox = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Your name' });

async function fillIn() {
  await screen.findByRole('textbox', { name: 'Your name' });
  fireEvent.change(nameBox(), { target: { value: 'Robin' } });
  fireEvent.change(select('Team 1'), { target: { value: 'r' } });
  fireEvent.change(select('Team 2'), { target: { value: 'f' } });
}

/** Sends a watched game's events down its stream, as our server does. */
async function stream(gameId: string) {
  await waitFor(() => expect(watching(gameId)).toBeDefined());
  await act(async () => {
    for (const event of server.games.get(gameId)!.events)
      watching(gameId)!.send('message', JSON.stringify(event));
  });
}
const streams = () => FakeEventSource.all.filter((source) => source.readyState !== 2);
const watching = (gameId: string) =>
  streams().find((source) => source.url.includes(`/games/${gameId}/events?from=1`));
/** What the server says down the stream of the phone that is scoring. */
const handOver = (control: number) =>
  act(async () => {
    for (const source of streams())
      if (source.url.includes('from=2147483647')) source.send('control', String(control));
  });

/** Another phone takes the game over while this one, offline, scores a point. */
async function scoreWhileTakenOver() {
  server.down = true;
  await score();
  stored()[1].control = 2;
  server.down = false;
  await act(async () => void window.dispatchEvent(new Event('online')));
}

/** The start of the setup, which the hidden local one has too. */
const startButton = () =>
  screen.getAllByRole<HTMLButtonElement>('button', { name: 'Start game' }).slice(-1)[0]!;

async function startGame() {
  await fillIn();
  fireEvent.click(startButton());
  await waitFor(() => expect(location.pathname).toBe('/game'));
}

const stored = () => [...server.games.entries()][0]!;
const onServerGame = () => stored()[1];
const onServer = () => {
  const [gameId, game] = stored();
  return replayGame(gameId, game.events).state;
};

/** Plays the first point, which the first team wins. */
async function score() {
  fireEvent.click(await button('Start game'));
  await press(/pull thrown/i);
  await press('RAVENS: 0');
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  Object.assign(server, {
    rules: RULES,
    stats: SCORE_ONLY,
    teams: TEAMS,
    revoked: false,
    gone: false,
    dead: '',
    down: false,
    changed: false,
    game: null,
    games: new Map(),
    registrations: [],
    requests: [],
    online: true,
  });
  FakeEventSource.all = [];
  vi.stubGlobal('EventSource', FakeEventSource);
  vi.stubGlobal('fetch', vi.fn(answer));
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.stubEnv('VITE_TOURNAMENTS', 'true');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('starting a game from a division’s link', () => {
  it('asks only for what is decided on the field, and registers the game', async () => {
    await openApp('/join/abc');
    await fillIn();
    expect(screen.queryByText('Template')).not.toBeVisible();
    fireEvent.click(startButton());
    await waitFor(() => expect(location.pathname).toBe('/game'));

    expect(server.registrations).toMatchObject([
      { scorekeeper: 'Robin', teams: { A: 'r', B: 'f' } },
    ]);
    const { config } = onServer();
    expect(config).toMatchObject(RULES);
    expect(config.teams).toEqual({
      A: { name: 'RAVENS', color: '#111111' },
      B: { name: 'FOXES', color: '#00aa00' },
    });
    expect(config.statsMode).toBe('none');
  });

  it('sends each thing that happens', async () => {
    await openApp('/join/abc');
    await startGame();
    await score();
    await waitFor(() => expect(onServer().scores).toEqual({ A: 1, B: 0 }));
  });

  it('leaves the phone’s saved teams alone', async () => {
    await openApp('/join/abc');
    await startGame();
    expect(localStorage.getItem('ultimate-scorekeeper:saved-teams')).toBeNull();
  });

  it('cannot start without a name and two teams', async () => {
    await openApp('/join/abc');
    await screen.findByRole('textbox', { name: 'Your name' });
    expect(startButton()).toBeDisabled();
    expect(screen.getByText('Enter your name')).toBeInTheDocument();
    fireEvent.change(nameBox(), { target: { value: 'Robin' } });
    expect(screen.getByText('Choose the two teams')).toBeInTheDocument();
  });

  it('can drop the water break the division has', async () => {
    await openApp('/join/abc');
    await fillIn();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Water breaks' }));
    fireEvent.click(startButton());
    await waitFor(() => expect(location.pathname).toBe('/game'));
    expect(onServer().config.waterBreaks.enabled).toBe(false);
  });

  it('says nothing of water breaks the division does not have', async () => {
    server.rules = { ...RULES, waterBreaks: { ...RULES.waterBreaks, enabled: false } };
    await openApp('/join/abc');
    await fillIn();
    expect(screen.queryByRole('checkbox', { name: 'Water breaks' })).toBeNull();
  });

  it('needs a connection', async () => {
    await openApp('/join/abc');
    await fillIn();
    server.down = true;
    fireEvent.click(startButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('needs a connection');
    expect(location.pathname).toBe('/join/abc');

    server.down = false;
    fireEvent.click(startButton());
    await waitFor(() => expect(location.pathname).toBe('/game'));
    expect(server.games.size).toBe(1);
  });

  it('keeps what was chosen when the division has changed', async () => {
    await openApp('/join/abc');
    await fillIn();
    server.changed = true;
    fireEvent.click(startButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('changed the division');
    expect(select('Team 1').value).toBe('r');
  });
});

describe('the statistics the organizers chose', () => {
  const turn = () => screen.queryByRole('button', { name: /^Turnover/ });

  it('are not offered to the scorekeeper, and a score-only game has no button for them', async () => {
    await openApp('/join/abc');
    await fillIn();
    expect(screen.queryByText('Record statistics')).not.toBeVisible();
    fireEvent.click(startButton());
    await waitFor(() => expect(location.pathname).toBe('/game'));
    expect(turn()).toBeNull();
  });

  it('are what the game records, with its teams’ rosters', async () => {
    server.stats = { goals: true, turnovers: true, turnoverPlayers: false, passes: true };
    server.teams = TEAMS.map((team) => ({
      ...team,
      players: [{ id: `${team.id}1`, number: '7', name: `${team.name} ALEX` }],
    }));
    await openApp('/join/abc');
    await startGame();
    expect(onServer().config).toMatchObject({
      statsMode: 'players',
      trackedTeam: null,
      trackTurnovers: true,
      trackGoalPlayers: true,
      trackTurnoverPlayers: false,
      trackPasses: true,
      lines: { enabled: false },
      players: { A: [{ id: 'r1' }], B: [{ id: 'f1' }] },
    });

    await score();
    expect(turn()).toBeInTheDocument();
    await press('Scorer 1-0');
    expect(await button('#7 RAVENS ALEX')).toBeInTheDocument();
  });
});

describe('a game already started', () => {
  it('is there to go on with after the tab is closed, with what was not sent', async () => {
    await openApp('/join/abc');
    await startGame();
    server.down = true;
    await score();

    sessionStorage.clear();
    server.down = false;
    await openApp('/join/abc');
    await press('Continue game');
    expect(await button('RAVENS: 1')).toBeInTheDocument();
    await waitFor(() => expect(onServer().scores).toEqual({ A: 1, B: 0 }));
    expect(server.games.size).toBe(1);
  });

  it('can be gone on with when there is no connection', async () => {
    await openApp('/join/abc');
    await startGame();
    await score();

    sessionStorage.clear();
    server.down = true;
    await openApp('/join/abc');
    await press('Continue game');
    expect(await button('RAVENS: 1')).toBeInTheDocument();
  });

  it('asks before it replaces a local game being played', async () => {
    await openApp('/join/abc');
    await startGame();
    await score();

    sessionStorage.clear();
    await openApp('/');
    fireEvent.change(screen.getByLabelText('Team 1'), { target: { value: 'OWLS' } });
    fireEvent.change(screen.getByLabelText('Team 2'), { target: { value: 'CROWS' } });
    await press('Start game');
    fireEvent.click(await button('Start game'));
    await openApp('/join/abc');
    await press('Continue game');
    expect(location.pathname).toBe('/join/abc');
    await press('Leave');
    expect(await button('RAVENS: 1')).toBeInTheDocument();
  });

  it('survives a reload', async () => {
    await openApp('/join/abc');
    await startGame();
    await score();
    await openApp('/game');
    expect(await button('RAVENS: 1')).toBeInTheDocument();
  });

  it('is sent with the link that replaced its own', async () => {
    await openApp('/join/abc');
    await startGame();
    server.down = true;
    await score();

    sessionStorage.clear();
    server.down = false;
    server.dead = 'abc';
    await openApp('/join/next');
    await press('Continue game');
    await waitFor(() => expect(server.requests.slice(-1)[0]).toContain('/links/next/games/'));
    await waitFor(() => expect(onServer().scores).toEqual({ A: 1, B: 0 }));
  });

  it('sends nothing more, and is not gone back into, once the link is revoked', async () => {
    await openApp('/join/abc');
    await startGame();
    server.revoked = true;
    await score();

    await openApp('/join/abc');
    expect(await screen.findByRole('alert')).toHaveTextContent('has been revoked');
    expect(screen.queryByRole('button', { name: 'Continue game' })).toBeNull();
    expect(stored()[1].events).toHaveLength(1);
  });

  it('leads back to its link for the next one, leaving the local setup clean', async () => {
    await openApp('/join/abc');
    await startGame();
    await score();
    await press('Menu');
    await press('Start new game');
    await press('Leave');

    await waitFor(() => expect(location.pathname).toBe('/join/abc'));
    expect(screen.queryByRole('button', { name: 'Continue game' })).toBeNull();
    await act(async () => history.back());
    await waitFor(() => expect(location.pathname).toBe('/'));
    expect(screen.queryByDisplayValue('RAVENS')).toBeNull();
  });
});

/** Plays a point and leaves the game, which files it. */
async function playAndLeave() {
  await score();
  await press('Menu');
  await press('End game');
  await press('End game');
  await waitFor(() => expect(location.pathname).toBe('/report'));
}

describe('match history', () => {
  const row = () => document.querySelector<HTMLElement>('[data-tournament-game]')!;

  async function playTournamentGame() {
    await openApp('/join/abc');
    await startGame();
    await playAndLeave();
  }

  const allSent = () => waitFor(() => expect(onServer().phase).toBe('report'));

  it('says a tournament game is shared, and copies its public address', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    vi.stubGlobal('isSecureContext', true);
    await playTournamentGame();
    await allSent();

    await openApp('/history');
    expect(screen.getByText('Tournament')).toBeInTheDocument();
    expect(within(row()).getByText('Shared')).toBeInTheDocument();
    await press('Copy link');
    expect(await button('Copied!')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(`${location.origin}/t/spring-cup/games/${stored()[0]}`);
  });

  it('says it is waiting until the server has confirmed everything', async () => {
    await openApp('/join/abc');
    await startGame();
    server.down = true;
    await playAndLeave();

    await openApp('/history');
    expect(within(row()).getByText('Waiting to be sent')).toBeInTheDocument();

    server.down = false;
    act(() => void window.dispatchEvent(new Event('online')));
    expect(await within(row()).findByText('Shared')).toBeInTheDocument();
  });

  it.each([
    [
      'the link is revoked',
      () => (server.revoked = true),
      'Not sent · Link revoked',
      /Ask the organizers for the new one/,
    ],
    [
      'the game is removed',
      () => (onServerGame().removed = true),
      'Not sent · Game removed',
      /have removed this game/,
    ],
    [
      'our server refuses an event',
      () => (onServerGame().unreadable = 2),
      'Not sent · Refused',
      /did not accept these actions/,
    ],
    [
      'another phone has control',
      () => (onServerGame().control = 2),
      'Not sent · On another phone',
      /Another phone took control/,
    ],
  ])('says why it is not sent, and what to do, once %s', async (_, trouble, state, todo) => {
    await openApp('/join/abc');
    await startGame();
    server.down = true;
    await playAndLeave();
    sessionStorage.clear();
    server.down = false;
    trouble();

    await openApp('/history');
    expect(await screen.findByText(state)).toBeInTheDocument();
    expect(within(row()).getByText(todo)).toBeInTheDocument();

    // Still said after a reload, without a connection too.
    server.down = true;
    await openApp('/history');
    expect(within(row()).getByText(state)).toBeInTheDocument();

    await press(/not sent · Show/);
    expect(document.querySelectorAll('[data-unsent] li').length).toBeGreaterThan(0);
    expect(screen.getAllByText(todo)).toHaveLength(2);
  });

  it('is shared once the link that replaced a revoked one is opened', async () => {
    await openApp('/join/abc');
    await startGame();
    server.revoked = true;
    await playAndLeave();
    sessionStorage.clear();
    await openApp('/history');
    expect(await screen.findByText('Not sent · Link revoked')).toBeInTheDocument();

    server.revoked = false;
    server.dead = 'abc';
    await openApp('/join/next');
    await button('Continue game');
    await waitFor(() => expect(onServer().scores).toEqual({ A: 1, B: 0 }));
    await openApp('/history');
    expect(within(row()).getByText('Shared')).toBeInTheDocument();
  });

  it('still knows it once the stored events have been cleared away', async () => {
    await playTournamentGame();
    await allSent();
    const key = `ultimate-scorekeeper:tournament-game:${stored()[0]}`;
    await waitFor(() => {
      const game = JSON.parse(localStorage.getItem(key)!);
      expect(game.confirmed).toBe(game.events.length);
    });
    localStorage.removeItem(key);
    sessionStorage.clear();

    await openApp('/history');
    expect(within(row()).getByText('Shared')).toBeInTheDocument();
  });

  it('deletes it from the phone alone, and still sends what was waiting', async () => {
    await openApp('/join/abc');
    await startGame();
    server.down = true;
    await playAndLeave();
    sessionStorage.clear();

    await openApp('/history');
    await press(/^Delete RAVENS/);
    expect(screen.getByText(/not from the tournament.*is kept/)).toBeInTheDocument();
    await press('Delete game');
    expect(screen.getByText(/No games saved yet/)).toBeInTheDocument();

    sessionStorage.clear();
    server.down = false;
    await openApp('/');
    await allSent();
    expect(onServer().scores).toEqual({ A: 1, B: 0 });
  });

  it('shows a local game as it always did', async () => {
    await openApp('/');
    fireEvent.change(screen.getByLabelText('Team 1'), { target: { value: 'RAVENS' } });
    fireEvent.change(screen.getByLabelText('Team 2'), { target: { value: 'FOXES' } });
    await press('Start game');
    await playAndLeave();

    await openApp('/history');
    expect(await button(/^Delete RAVENS/)).toBeInTheDocument();
    expect(row()).toBeNull();
    expect(screen.queryByText('Tournament')).toBeNull();
  });
});

describe('a local game', () => {
  it('never reaches our server', async () => {
    await openApp('/');
    fireEvent.change(screen.getByLabelText('Team 1'), { target: { value: 'RAVENS' } });
    fireEvent.change(screen.getByLabelText('Team 2'), { target: { value: 'FOXES' } });
    await press('Start game');
    await score();
    expect(await button('RAVENS: 1')).toBeInTheDocument();
    expect(server.requests).toEqual([]);
  });
});

describe('a prepared game’s link', () => {
  const ID = '11111111-2222-4333-8444-555555555555';
  /** As the server has it: team A first, which is not the list's order. */
  const prepare = (more: Partial<NonNullable<ScorekeeperEntry['game']>> = {}) =>
    Object.assign(server, {
      game: { id: ID, field: '7', started: false, ...more },
      teams: [TEAMS[1]!, TEAMS[0]!],
    });

  it('asks only for the name, the start time, the coin toss and the colours', async () => {
    prepare();
    await openApp('/join/abc');
    await screen.findByRole('textbox', { name: 'Your name' });
    expect(screen.queryByRole('combobox', { name: 'Team 1' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Water break' })).toBeNull();
    expect(screen.getByText('Field 7')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Colour — RAVENS' })).toBeVisible();

    fireEvent.change(nameBox(), { target: { value: 'Robin' } });
    fireEvent.click(startButton());
    await waitFor(() => expect(location.pathname).toBe('/game'));

    expect([...server.games.keys()]).toEqual([ID]);
    expect(server.registrations).toMatchObject([{ teams: { A: 'r', B: 'f' } }]);
    expect(onServer().config).toMatchObject({
      fieldNumber: '7',
      waterBreaks: RULES.waterBreaks,
      teams: { A: { name: 'RAVENS' }, B: { name: 'FOXES' } },
    });

    // The same link goes back to it, and offers no other game.
    await score();
    await openApp('/join/abc');
    await button('Continue game');
    expect(screen.queryByRole('button', { name: 'Start another game' })).toBeNull();
  });

  it('files its game in match history as a tournament’s, and goes on once deleted there', async () => {
    prepare();
    await openApp('/join/abc');
    fireEvent.change(await screen.findByRole('textbox', { name: 'Your name' }), {
      target: { value: 'Robin' },
    });
    fireEvent.click(startButton());
    await waitFor(() => expect(location.pathname).toBe('/game'));
    await playAndLeave();
    await waitFor(() => expect(onServer().phase).toBe('report'));
    server.game!.started = true;

    await openApp('/history');
    expect(screen.getByText('Tournament')).toBeInTheDocument();
    expect(await screen.findByText('Shared')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
    await press(/^Delete RAVENS/);
    await press('Delete game');

    await openApp('/join/abc');
    expect(await button('Continue game')).toBeInTheDocument();
  });

  // Its link is removed with it, so the server can only say that there is no such link.
  it('says that its game has been removed', async () => {
    prepare();
    await openApp('/join/abc');
    fireEvent.change(await screen.findByRole('textbox', { name: 'Your name' }), {
      target: { value: 'Robin' },
    });
    fireEvent.click(startButton());
    await waitFor(() => expect(location.pathname).toBe('/game'));
    server.gone = true;
    await score();
    expect(await button(/not sent · game removed/i)).toBeInTheDocument();
  });

  it('lists what was not sent once someone else has control', async () => {
    prepare();
    await openApp('/join/abc');
    fireEvent.change(await screen.findByRole('textbox', { name: 'Your name' }), {
      target: { value: 'Robin' },
    });
    fireEvent.click(startButton());
    await waitFor(() => expect(location.pathname).toBe('/game'));
    expect(document.querySelector('[data-sync]')).toHaveTextContent('Spring Cup· Mixed');
    await scoreWhileTakenOver();
    await waitFor(() => expect(location.pathname).toBe(`/join/abc/${ID}`));

    server.game!.started = true;
    await openApp('/join/abc');
    await stream(ID);
    await press('3 not sent · Show');
    expect(document.querySelectorAll('[data-unsent] li')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Start another game' })).toBeNull();
  });

  it('shows the game live once another phone has started it', async () => {
    prepare();
    await openApp('/join/abc');
    fireEvent.change(await screen.findByRole('textbox', { name: 'Your name' }), {
      target: { value: 'Robin' },
    });
    fireEvent.click(startButton());
    await waitFor(() => expect(location.pathname).toBe('/game'));
    cleanup();
    localStorage.clear();
    sessionStorage.clear();

    server.game!.started = true;
    await openApp('/join/abc');
    await stream(ID);
    await button('Take control');
    expect(screen.queryByRole('textbox', { name: 'Your name' })).toBeNull();
  });

  it('says that a team of the game has been removed', async () => {
    prepare();
    server.teams = [TEAMS[0]!];
    await openApp('/join/abc');
    await screen.findByText(/has been removed/);
  });
});

describe('without a connection', () => {
  const bar = () => document.querySelector('[data-sync]');
  const connection = (online: boolean) =>
    act(async () => {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
      window.dispatchEvent(new Event(online ? 'online' : 'offline'));
    });

  afterEach(() => vi.restoreAllMocks());

  it('says whose game it is', async () => {
    await openApp('/join/abc');
    await startGame();
    expect(bar()).toHaveTextContent('Live ·Spring Cup· Mixed');
  });

  it('counts what is pending, and sends it in order when the connection returns', async () => {
    await openApp('/join/abc');
    await startGame();
    server.down = true;
    await connection(false);
    await score();
    // Start, pull and goal: what the app records by itself does not count.
    await waitFor(() => expect(bar()).toHaveTextContent('Offline · 3 pending'));

    server.down = false;
    await connection(true);
    await waitFor(() => expect(bar()).toHaveAttribute('data-sync', 'live'));
    expect(onServer().scores).toEqual({ A: 1, B: 0 });
    const orders = stored()[1].events.map((event) => event.order);
    expect(orders).toEqual(orders.map((_, i) => i + 1));
  });

  it('switches to watching once someone else has control, and lists what was not sent', async () => {
    await openApp('/join/abc');
    await startGame();
    const [gameId, game] = stored();
    await scoreWhileTakenOver();

    await waitFor(() => expect(location.pathname).toBe(`/join/abc/${gameId}`));
    await stream(gameId);
    expect(await screen.findByText(/Another phone is scoring/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'RAVENS: 0' })).toBeNull();
    await press('3 not sent · Show');
    expect(screen.getByText(/Another phone took control/)).toBeInTheDocument();
    const lines = [...document.querySelectorAll('[data-unsent] li')].map((li) => li.textContent);
    expect(lines).toEqual([
      expect.stringContaining('Game start'),
      expect.stringContaining('Pull thrown'),
      expect.stringContaining('Goal — RAVENS (1-0)'),
    ]);
    expect(game.events).toHaveLength(1);
  });

  it('keeps that list at the link of the division', async () => {
    await openApp('/join/abc');
    await startGame();
    const [gameId] = stored();
    await scoreWhileTakenOver();
    await waitFor(() => expect(location.pathname).toBe(`/join/abc/${gameId}`));

    await openApp('/join/abc');
    await press('3 not sent · Show');
    expect(document.querySelectorAll('[data-unsent] li')).toHaveLength(3);
    await press('Close');
    await press('Watch live');
    expect(location.pathname).toBe(`/join/abc/${gameId}`);
  });

  it('has no such line in a local game', async () => {
    await openApp('/');
    fireEvent.change(screen.getByLabelText('Team 1'), { target: { value: 'RAVENS' } });
    fireEvent.change(screen.getByLabelText('Team 2'), { target: { value: 'FOXES' } });
    await press('Start game');
    expect(bar()).toBeNull();
  });
});

describe('taking control', () => {
  /** A game another phone started and is scoring. */
  async function elsewhere() {
    await openApp('/join/abc');
    await startGame();
    await score();
    await waitFor(() => expect(onServer().scores).toEqual({ A: 1, B: 0 }));
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
    return stored();
  }

  /** The button, and then the same one in the question it asks. */
  const confirm = async () => {
    await press('Take control');
    fireEvent.click(screen.getAllByRole('button', { name: 'Take control' }).slice(-1)[0]!);
  };

  it('shows the game live, asks for no name, and goes on from where it was', async () => {
    const [gameId, game] = await elsewhere();
    await openApp(`/join/abc/${gameId}`);
    await stream(gameId);
    expect(screen.queryByRole('textbox', { name: 'Your name' })).toBeNull();
    expect(screen.queryByText(/is offline/)).toBeNull();

    await confirm();
    await waitFor(() => expect(location.pathname).toBe('/game'));
    expect(await button('RAVENS: 1')).toBeInTheDocument();
    // Match history gets the game's public address here too.
    expect(loadEntries(gameId)).toMatchObject([{ gameId, slug: 'spring-cup', control: 2 }]);
    await press(/pull thrown/i);
    await press('FOXES: 0');
    await waitFor(() => expect(onServer().scores).toEqual({ A: 1, B: 1 }));
    expect(game.control).toBe(2);
    expect(game.events.slice(-1)[0]!.control).toBe(2);
  });

  it('warns that an offline phone may have actions it has not sent', async () => {
    const [gameId] = await elsewhere();
    server.online = false;
    await openApp(`/join/abc/${gameId}`);
    await stream(gameId);
    expect(await screen.findByText(/is offline/)).toBeInTheDocument();
    await press('Take control');
    expect(screen.getAllByText(/is offline/)).toHaveLength(2);
  });

  it('switches the previous phone over without waiting for it to score', async () => {
    await openApp('/join/abc');
    await startGame();
    const [gameId, game] = stored();
    game.control = 2;
    await handOver(2);
    await waitFor(() => expect(location.pathname).toBe(`/join/abc/${gameId}`));
    expect(screen.queryByRole('button', { name: /not sent/ })).toBeNull();
  });

  it('can be taken back, and what was not sent stays listed', async () => {
    await openApp('/join/abc');
    await startGame();
    const [gameId, game] = stored();
    await scoreWhileTakenOver();
    await waitFor(() => expect(location.pathname).toBe(`/join/abc/${gameId}`));
    await stream(gameId);

    await confirm();
    await waitFor(() => expect(location.pathname).toBe('/game'));
    expect(await button('RAVENS: 0')).toBeInTheDocument();
    await score();
    await waitFor(() => expect(onServer().scores).toEqual({ A: 1, B: 0 }));
    expect(game.control).toBe(3);

    await press('Menu');
    await press('Not sent');
    expect(document.querySelectorAll('[data-unsent] li')).toHaveLength(3);
  });

  it('gives the game’s own link to share', async () => {
    await openApp('/join/abc');
    await startGame();
    await press('Menu');
    await press('Share game link');
    await waitFor(() =>
      expect(document.querySelector('[data-link]')).toHaveTextContent('/join/own'),
    );
  });
});

describe('two tabs of one phone', () => {
  const locks = new FakeLocks();
  beforeEach(() => {
    locks.reset();
    Object.defineProperty(navigator, 'locks', { configurable: true, value: locks });
  });
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'locks');
  });

  it('lets go of the game when another tab goes on with it', async () => {
    await openApp('/join/abc');
    await startGame();
    const [gameId] = stored();
    await act(async () => locks.otherTabTakes(gameId));
    await waitFor(() => expect(location.pathname).toBe(`/join/abc/${gameId}`));
    expect(screen.getByText(/open in another tab/)).toBeInTheDocument();

    await press('Continue game');
    await waitFor(() => expect(location.pathname).toBe('/game'));
    await press('Start game');
    expect(locks.takenFromOtherTab).toBe(true);
  });

  it('does not score in a copy of a tab whose game another one has', async () => {
    await openApp('/join/abc');
    await startGame();
    const [gameId] = stored();
    locks.reset();
    await locks.otherTabTakes(gameId);
    await openApp('/game');
    await waitFor(() => expect(location.pathname).toBe(`/join/abc/${gameId}`));
    expect(screen.queryByRole('button', { name: 'RAVENS: 0' })).toBeNull();
  });
});
