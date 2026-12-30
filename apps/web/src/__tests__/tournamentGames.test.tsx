import type { OrganizerGame } from '@scorekeeper/contracts';
import {
  defaultConfig,
  emptyReplay,
  gameSummary,
  recordAction,
  type GameReplay,
  type RecordableAction,
} from '@scorekeeper/core';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeEventSource } from './fakeEventSource';
import { BEACH_TEMPLATE, divisionRulesFrom, GRASS_TEMPLATE } from '../state/templates';
import { realGame } from './realGameEvents';

const MINUTE = 60_000;
const MIXED = { id: 'd1', name: 'Mixed' };
const OPEN = { id: 'd2', name: 'Open' };

/** A game under way since `minutesAgo`, with as many goals of A's as asked for. */
function scored(id: string, minutesAgo: number, goals: number, names = ['RAVENS', 'FOXES']) {
  const start = Date.now() - minutesAgo * MINUTE;
  const teams = {
    A: { name: names[0], color: '#111111' },
    B: { name: names[1], color: '#eeeeee' },
  };
  const taps: RecordableAction[] = [
    { type: 'START_GAME', config: { ...defaultConfig, fieldNumber: '3', teams } },
    { type: 'BEGIN_PLAY' },
    ...Array.from({ length: goals }, (): RecordableAction[] => [
      { type: 'PULL_THROWN' },
      { type: 'GOAL', team: 'A' },
    ]).flat(),
  ];
  return taps.reduce(
    (game: GameReplay, action, i) =>
      recordAction(game, action, { atMs: start + i * 100, control: 1, id: `e${i}` }),
    emptyReplay(id),
  );
}

const listed = (game: GameReplay, more: Partial<OrganizerGame> = {}): OrganizerGame => ({
  id: game.state.id,
  division: MIXED,
  summary: gameSummary(game.state),
  readable: true,
  lastEvent: null,
  streamUrl: null,
  scorekeeper: null,
  prepared: null,
  ...more,
});

/** Our server, with somebody signed in. */
const server = {
  games: [] as OrganizerGame[],
  /** What it answers for the games instead. */
  status: 200,
  signedIn: true,
  requests: [] as string[],
  /** What it answers to a change of a game, and what it has been sent. */
  put: 204,
  sent: [] as unknown[],
  /** The working link of the prepared game, `new1`. */
  token: null as string | null,
};
const SCORE_ONLY = { goals: false, turnovers: false, turnoverPlayers: false, passes: false };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

async function answer(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const path = new URL(String(input), location.origin).pathname;
  const method = init?.method ?? 'GET';
  server.requests.push(`${method} ${path}`);
  if (path === '/api/sign-in-methods') return json({ google: false, email: true });
  if (path === '/api/auth/get-session')
    return json(
      server.signedIn ? { session: { id: 's' }, user: { id: 'u', email: 'a@b.c' } } : null,
    );
  const games = /^\/api\/tournaments\/t1\/games(?:\/(\w+))?$/.exec(path);
  if (games) {
    if (server.status !== 200) return json(null, server.status);
    if (method === 'POST') {
      server.sent.push(JSON.parse(init!.body as string));
      return json({ id: 'new1' }, 201);
    }
    if (method === 'PUT') {
      server.sent.push(JSON.parse(init!.body as string));
      return new Response(null, { status: server.put });
    }
    if (method !== 'DELETE') return json(server.games);
    server.games = server.games.filter((game) => game.id !== games[1]);
    return new Response(null, { status: 204 });
  }
  if (path === '/api/tournaments/t1/divisions')
    return json([
      { id: 'd1', name: 'Mixed', rules: divisionRulesFrom(GRASS_TEMPLATE), stats: SCORE_ONLY },
    ]);
  if (path === '/api/tournaments/t1/divisions/d1/teams')
    return json([
      { id: 'f', name: 'FOXES', color: '#00aa00', players: [] },
      { id: 'r', name: 'RAVENS', color: '#111111', players: [] },
    ]);
  if (path === '/api/tournaments/t1/games/new1/link') {
    if (method === 'DELETE') server.token = null;
    if (method === 'POST') server.token = 'next';
    if (method !== 'GET') return new Response(null, { status: 204 });
    return json({ link: server.token ? { token: server.token } : null });
  }
  if (path === '/api/tournaments/t1')
    return json({
      id: 't1',
      slug: 'cup',
      name: 'Cup',
      startsOn: '2027-04-10',
      endsOn: '2027-04-11',
      venue: null,
    });
  if (path.endsWith('/organizers')) return json({ organizers: [], invitations: [] });
  return json([]);
}

async function openApp(path: string) {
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

const PANEL = '/organize/t1/games';
const row = (id: string) => document.querySelector<HTMLElement>(`[data-game="${id}"]`);
const rows = () =>
  [...document.querySelectorAll('[data-game]')].map((each) => each.getAttribute('data-game'));
const stream = () => FakeEventSource.last;
const send = (type: string, data: unknown) =>
  act(() => stream().send(type, typeof data === 'string' ? data : JSON.stringify(data)));

/** Opens the panel, and waits for its connection. */
async function openPanel() {
  await openApp(PANEL);
  await waitFor(() => expect(stream()?.url).toBe('/api/tournaments/t1/games/live'));
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  FakeEventSource.all = [];
  Object.assign(server, {
    games: [],
    status: 200,
    signedIn: true,
    requests: [],
    put: 204,
    sent: [],
    token: 'first',
  });
  vi.stubGlobal('fetch', vi.fn(answer));
  vi.stubGlobal('EventSource', FakeEventSource);
  vi.stubEnv('VITE_TOURNAMENTS', 'true');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('a tournament’s games', () => {
  it('are reached from its page, and lead back to it', async () => {
    await openApp('/organize/t1');
    fireEvent.click(await screen.findByRole('button', { name: /^Games/ }));
    expect(location.pathname).toBe(PANEL);
    expect(await screen.findByText(/No games yet/)).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(location.pathname).toBe('/organize/t1'));
  });

  it('are nowhere until tournament mode is ready', async () => {
    vi.stubEnv('VITE_TOURNAMENTS', '');
    await openApp(PANEL);
    expect(location.pathname).toBe('/');
    expect(server.requests).toEqual([]);
  });

  it('go by division, those being played first', async () => {
    const { real } = await realGame(1);
    const over = { ...emptyReplay('over'), state: { ...real, id: 'over' } };
    server.games = [
      listed(over),
      listed(emptyReplay('empty'), { summary: null }),
      listed(scored('late', 5, 0)),
      listed(scored('early', 50, 2), { scorekeeper: 'Grace' }),
      listed(scored('open', 20, 1), { division: OPEN }),
    ];
    await openPanel();

    expect(rows()).toEqual(['early', 'late', 'empty', 'over', 'open']);
    expect(row('early')).toHaveTextContent(/50:\d\dIn progress/);
    expect(row('early')).toHaveTextContent('Field 3');
    expect(row('early')).toHaveTextContent('Scorekeeper: Grace');
    expect(row('late')).not.toHaveTextContent('Scorekeeper');
    expect(row('empty')).toHaveTextContent('Not startedNothing recorded yet');
    expect(row('over')!.querySelector('[data-progress]')).toHaveAttribute(
      'data-progress',
      real.status === 'finished' ? 'finished' : 'left',
    );
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings.filter((h) => h === 'Mixed' || h === 'Open')).toEqual(['Mixed', 'Open']);
  });

  it('say so when one cannot be read', async () => {
    server.games = [
      listed(scored('half', 5, 1), { readable: false }),
      listed(emptyReplay('none'), { summary: null, readable: false }),
    ];
    await openPanel();
    expect(row('half')).toHaveTextContent('RAVENS');
    expect(row('half')).toHaveTextContent("can't be read");
    expect(row('none')).toHaveTextContent("can't be read");
    expect(row('none')).not.toHaveTextContent('Nothing recorded');
  });

  it('change, appear and go by themselves, over one connection', async () => {
    server.games = [listed(scored('g1', 5, 1)), listed(scored('g2', 9, 0))];
    await openPanel();
    send('games', server.games);

    send('game', listed(scored('g1', 5, 2)));
    expect(row('g1')).toHaveTextContent('2RAVENS');
    send('game', listed(emptyReplay('g3'), { summary: null }));
    expect(rows()).toEqual(['g2', 'g1', 'g3']);
    send('gone', 'g2');
    expect(rows()).toEqual(['g1', 'g3']);
    expect(FakeEventSource.all).toHaveLength(1);
  });

  it('keep their clocks running, on the server’s time', async () => {
    server.games = [listed(scored('g1', 5, 1))];
    await openPanel();
    vi.useFakeTimers({ now: Date.now(), toFake: ['Date'] });
    // This device is two minutes behind.
    send('clock', String(Date.now() + 2 * MINUTE));
    const clock = () => row('g1')!.querySelector('[data-clock]')!.textContent;
    expect(clock()).toMatch(/^07:/);
    const before = clock();
    // A second is counted when the page is looked at again, too.
    vi.setSystemTime(Date.now() + MINUTE);
    fireEvent(document, new Event('visibilitychange'));
    expect(clock()).toMatch(/^08:/);
    expect(clock()).not.toBe(before);
  });

  it('say that the connection is lost, and that it is back', async () => {
    server.games = [listed(scored('g1', 5, 1))];
    await openPanel();
    act(() => stream().fail({ forGood: false }));
    expect(screen.getByRole('status')).toHaveTextContent('Connection lost');
    expect(row('g1')).toBeVisible();
    send('games', server.games);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('ask to sign in when the session is over, and lead back', async () => {
    await openPanel();
    server.status = 401;
    server.signedIn = false;
    // What the stream is answered is asked for with a request.
    vi.mocked(fetch).mockImplementationOnce(async () => new Response(null, { status: 401 }));
    await act(async () => stream().fail({ forGood: true }));
    expect(await screen.findByLabelText('Email')).toBeVisible();
    expect(location.pathname).toBe(PANEL);
  });

  it('of someone else’s tournament are refused', async () => {
    server.status = 404;
    await openApp(PANEL);
    expect(await screen.findByText(/does not exist, or you are not/)).toBeVisible();
    expect(FakeEventSource.all).toEqual([]);
  });
});

describe('deleting a game', () => {
  const deleteButton = () => screen.getByRole('button', { name: 'Delete RAVENS 1 — 0 FOXES' });

  it('asks first, naming the teams and the score as they are now', async () => {
    server.games = [listed(scored('g1', 5, 1)), listed(scored('g2', 9, 0, ['OWLS', 'LYNX']))];
    await openPanel();
    send('games', server.games);

    fireEvent.click(deleteButton());
    const dialog = screen.getByRole('heading', { name: 'Delete this game?' }).parentElement!
      .parentElement!;
    expect(dialog).toHaveTextContent('Delete RAVENS 1 — 0 FOXES, with its report?');
    expect(dialog).toHaveTextContent('This cannot be undone.');
    send('game', listed(scored('g1', 5, 2)));
    expect(dialog).toHaveTextContent('Delete RAVENS 2 — 0 FOXES');
    expect(server.requests.some((request) => request.startsWith('DELETE'))).toBe(false);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete game' }));
    await waitFor(() => expect(rows()).toEqual(['g2']));
    expect(server.requests).toContain('DELETE /api/tournaments/t1/games/g1');
    expect(screen.queryByRole('heading', { name: 'Delete this game?' })).toBeNull();
  });

  it('can be cancelled', async () => {
    server.games = [listed(scored('g1', 5, 1))];
    await openPanel();
    fireEvent.click(deleteButton());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(rows()).toEqual(['g1']);
  });
});

describe('a game opened from the panel', () => {
  const sendEvents = (game: GameReplay, from = 0) =>
    act(() => {
      for (const event of game.events.slice(from)) stream().send('message', JSON.stringify(event));
    });

  it('is shown live as it goes, with nothing to change or share', async () => {
    vi.stubEnv('VITE_SHARE_API_URL', 'https://share.example');
    const game = scored('g1', 5, 1);
    server.games = [listed(game)];
    await openPanel();
    const panel = stream();
    fireEvent.click(row('g1')!);

    expect(location.pathname).toBe(`${PANEL}/g1`);
    expect(panel.readyState).toBe(FakeEventSource.CLOSED);
    expect(stream().url).toBe('/api/tournaments/t1/games/g1/events?from=1');
    expect(screen.getByRole('status')).toHaveTextContent('Loading the game');

    sendEvents(game);
    const card = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('[data-score-card]');
      expect(found).not.toBeNull();
      return found!;
    });
    expect(card).toHaveTextContent(/05:\d\dIn progress/);
    const score = () =>
      [...card.querySelectorAll('[data-score]')].map((number) => number.textContent).join('-');
    expect(score()).toBe('1-0');
    expect(screen.queryByRole('button', { name: 'New game' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back to the game' })).toBeNull();
    expect(document.querySelector('[data-report-actions]')).toBeNull();
    expect(server.requests.some((request) => request.includes('share'))).toBe(false);

    sendEvents(scored('g1', 5, 2), game.events.length);
    await waitFor(() => expect(score()).toBe('2-0'));

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(location.pathname).toBe(PANEL));
    expect(row('g1')).toBeVisible();
    expect(stream().url).toBe('/api/tournaments/t1/games/live');
  });

  it('opens by its address, over the panel and the tournament', async () => {
    server.games = [listed(scored('g1', 5, 1))];
    await openApp(`${PANEL}/g1`);
    await waitFor(() => expect(stream()?.url).toContain('/games/g1/events'));
    fireEvent.click(await screen.findByRole('button', { name: 'Back' }));
    await waitFor(() => expect(location.pathname).toBe(PANEL));
    await waitFor(() => expect(row('g1')).toBeVisible());
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(location.pathname).toBe('/organize/t1'));
  });

  it('says that it has been deleted', async () => {
    const game = scored('g1', 5, 1);
    await openApp(`${PANEL}/g1`);
    await waitFor(() => expect(stream()?.url).toContain('/games/g1/events'));
    sendEvents(game);
    await waitFor(() => expect(document.querySelector('[data-score-card]')).not.toBeNull());
    send('gone', 'g1');
    expect(await screen.findByText('This game has been deleted.')).toBeVisible();
    expect(document.querySelector('[data-score-card]')).toBeNull();
  });

  it('that cannot be read does not take the app with it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const [first] = scored('g1', 5, 1).events;
    await openApp(`${PANEL}/g1`);
    await waitFor(() => expect(stream()?.url).toContain('/games/g1/events'));
    send('message', { ...first, action: { type: 'START_GAME', config: {} } });
    expect(await screen.findByText(/can't be shown on this version/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Back' })).toBeVisible();
    vi.mocked(console.error).mockRestore();
  });
});

describe('a game’s streaming link', () => {
  const popup = () =>
    screen.queryByRole('heading', { name: 'Streaming link' })?.closest<HTMLElement>('.fixed') ??
    null;
  const open = async (streamUrl: string | null = null) => {
    server.games = [listed(scored('g1', 5, 1), { streamUrl })];
    await openPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Streaming link for RAVENS — FOXES' }));
    return within(popup()!);
  };
  const type = (dialog: ReturnType<typeof within>, value: string) =>
    fireEvent.change(dialog.getByLabelText('Link'), { target: { value } });
  const save = (dialog: ReturnType<typeof within>) =>
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));

  it('is saved for the game, and marks its row once the server says so', async () => {
    const dialog = await open();
    type(dialog, '  https://youtu.be/final ');
    save(dialog);
    await waitFor(() => expect(popup()).toBeNull());
    expect(server.requests).toContain('PUT /api/tournaments/t1/games/g1');
    expect(server.sent).toEqual([{ streamUrl: 'https://youtu.be/final' }]);
    send('game', listed(scored('g1', 5, 1), { streamUrl: 'https://youtu.be/final' }));
    expect(screen.getByRole('link', { name: /^Watch stream of/ })).toHaveAttribute(
      'href',
      'https://youtu.be/final',
    );
  });

  it('is taken off by saving it empty', async () => {
    const dialog = await open('https://youtu.be/final');
    expect(dialog.getByLabelText('Link')).toHaveValue('https://youtu.be/final');
    type(dialog, '');
    save(dialog);
    await waitFor(() => expect(server.sent).toEqual([{ streamUrl: null }]));
  });

  it('is not sent unless it is a web address', async () => {
    const dialog = await open();
    type(dialog, 'javascript:alert(1)');
    save(dialog);
    expect(dialog.getByRole('alert')).toHaveTextContent('starting with https://');
    expect(server.sent).toEqual([]);
  });

  it('keeps what was typed when the server does not take it', async () => {
    server.put = 500;
    const dialog = await open();
    type(dialog, 'https://youtu.be/final');
    save(dialog);
    expect(await dialog.findByRole('alert')).toBeVisible();
    expect(dialog.getByLabelText('Link')).toHaveValue('https://youtu.be/final');
  });
});

describe('a prepared game', () => {
  const prepared = () =>
    listed(emptyReplay('new1'), {
      summary: null,
      prepared: { field: '4', teams: { A: 'RAVENS', B: 'FOXES' } },
    });
  const press = async (name: string | RegExp) =>
    fireEvent.click(await screen.findByRole('button', { name }));
  const choose = (label: string, value: string) =>
    fireEvent.change(screen.getByRole('combobox', { name: label }), { target: { value } });

  it('is created with the division’s settings, and its link is given at once', async () => {
    await openPanel();
    await press('Prepare a game');
    await screen.findByRole('combobox', { name: 'Team 1' });
    expect(screen.getByRole('button', { name: 'Create game' })).toBeDisabled();
    choose('Team 1', 'r');
    choose('Team 2', 'f');
    await press('Create game');

    const link = await screen.findByText(`${location.origin}/join/first`);
    expect(link).toBeVisible();
    expect(server.sent).toEqual([
      {
        divisionId: 'd1',
        teams: { A: 'r', B: 'f' },
        field: '',
        rules: divisionRulesFrom(GRASS_TEMPLATE),
        stats: SCORE_ONLY,
      },
    ]);
  });

  it('can have settings of its own', async () => {
    await openPanel();
    await press('Prepare a game');
    await screen.findByRole('combobox', { name: 'Team 1' });
    choose('Team 1', 'r');
    choose('Team 2', 'f');
    await press('Expand Rules and statistics');
    fireEvent.click(screen.getByRole('radio', { name: 'Beach' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Turnovers' }));
    await press('Create game');
    await waitFor(() => expect(server.sent).toHaveLength(1));
    expect(server.sent[0]).toMatchObject({
      rules: divisionRulesFrom(BEACH_TEMPLATE),
      stats: { ...SCORE_ONLY, turnovers: true },
    });
  });

  it('shows who plays before it starts, and a tap gives its link', async () => {
    server.games = [prepared()];
    await openPanel();
    expect(row('new1')).toHaveTextContent('Not started');
    expect(row('new1')).toHaveTextContent('Field 4');
    expect(row('new1')).toHaveTextContent('RAVENSFOXESPrepared');

    fireEvent.click(row('new1')!);
    await screen.findByText(`${location.origin}/join/first`);
    expect(location.pathname).toBe(PANEL);
  });

  it('once started, has a link that lets someone take it over', async () => {
    const started = prepared();
    server.games = [
      { ...started, summary: { ...listed(scored('new1', 5, 1)).summary!, status: 'inProgress' } },
    ];
    await openPanel();
    await press(/^Scorekeeper link of/);
    expect(await screen.findByText(/take control of it/)).toBeInTheDocument();
  });

  it('has its link replaced or revoked after asking', async () => {
    server.games = [prepared()];
    await openPanel();
    await press('Scorekeeper link of RAVENS — FOXES');
    await press('New link');
    await press('New link');
    await screen.findByText(`${location.origin}/join/next`);
    await press('Revoke');
    await press('Revoke');
    await screen.findByRole('button', { name: 'Create link' });
    expect(server.token).toBeNull();
  });
});
