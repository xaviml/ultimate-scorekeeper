import type { GameListing } from '@scorekeeper/contracts';
import {
  defaultConfig,
  emptyReplay,
  gameSummary,
  recordAction,
  type GameEvent,
  type GameReplay,
  type RecordableAction,
} from '@scorekeeper/core';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeEventSource } from './fakeEventSource';

const HOUR = 3_600_000;
const MIXED = { id: 'd1', name: 'Mixed' };
const OPEN = { id: 'd2', name: 'Open' };

interface Played {
  /** When it started, one hour ago unless said. */
  atMs?: number;
  goals?: number;
  over?: boolean;
  names?: [string, string];
  timeZone?: string;
}

/** A game with some goals of the first team's, finished by reaching the target if it is over. */
function scored(id: string, { atMs, goals = 1, over, names, timeZone }: Played = {}) {
  const start = atMs ?? Date.now() - HOUR;
  const [a, b] = names ?? ['RAVENS', 'FOXES'];
  const teams = { A: { name: a, color: '#111111' }, B: { name: b, color: '#eeeeee' } };
  const rules = { halfTimeEnabled: false, targetScore: over ? goals : 15 };
  const taps: RecordableAction[] = [
    { type: 'START_GAME', config: { ...defaultConfig, ...rules, teams }, timeZone },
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

/** One more thing that happens in a game. */
const then = (game: GameReplay, action: RecordableAction) => {
  const { atMs } = game.events[game.events.length - 1];
  return recordAction(game, action, {
    atMs: atMs + 100,
    control: 1,
    id: `then${game.events.length}`,
  });
};

const listed = (game: GameReplay, division = MIXED): GameListing => {
  const summary = gameSummary(game.state);
  const over = summary !== null && summary.status !== 'inProgress';
  const lastEvent = over ? game.events.length : null;
  return { id: game.state.id, division, summary, readable: true, lastEvent, streamUrl: null };
};

const CUP = {
  slug: 'spring-cup',
  name: 'Spring Cup',
  startsOn: '2027-04-10',
  endsOn: '2027-04-11',
  venue: 'Beach',
};
const server = {
  /** What it answers instead of the tournament; 0 is no answer. */
  status: 200,
  /** Stored events, by the end of their address. */
  stored: {} as Record<string, readonly GameEvent[]>,
  requests: [] as string[],
};

async function answer(input: RequestInfo | URL): Promise<Response> {
  const path = new URL(String(input), location.origin).pathname;
  server.requests.push(path);
  if (server.status === 0) throw new TypeError('Failed to fetch');
  if (server.status !== 200) return new Response(null, { status: server.status });
  const base = '/api/public/tournaments/spring-cup';
  if (path === base) return new Response(JSON.stringify(CUP));
  const events = server.stored[path.slice(`${base}/games/`.length)];
  return events ? new Response(JSON.stringify(events)) : new Response(null, { status: 404 });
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

const PAGE = '/t/spring-cup';
const LIST = '/api/public/tournaments/spring-cup/games/live';
const stream = () => FakeEventSource.last;
const send = (type: string, data: unknown) =>
  act(() => stream().send(type, typeof data === 'string' ? data : JSON.stringify(data)));

/** Opens a page of the tournament, whose list of games is this one. */
async function openWith(games: GameListing[], path = PAGE) {
  await openApp(path);
  await waitFor(() => expect(stream()?.url).toBe(LIST));
  send('games', games);
}

/** The games on screen, card by card. */
const cards = () =>
  [...document.querySelectorAll<HTMLElement>('[data-games]')].map((card) => ({
    title: within(card).getByRole('heading').textContent,
    games: [...card.querySelectorAll('[data-game]')].map((row) => row.getAttribute('data-game')),
  }));
const row = (id: string) => document.querySelector<HTMLElement>(`[data-game="${id}"]`)!;
const scoreCard = () => document.querySelector('[data-score-card]');
/** The score of a game that is on, "1-0": the live view has each number in its team's half. */
const liveScore = () =>
  [...document.querySelectorAll('[data-score]')].map((number) => number.textContent).join('-');
/** By role, since the setup form underneath, hidden, has a division too. */
const filterBy = (label: string) =>
  screen.getByRole<HTMLSelectElement>('combobox', { name: label });
const choose = (label: string, option: string) => {
  const select = filterBy(label);
  const found = within(select).getByRole<HTMLOptionElement>('option', { name: option });
  fireEvent.change(select, { target: { value: found.value } });
};
const optionsOf = (label: string) =>
  within(filterBy(label))
    .getAllByRole('option')
    .map((option) => option.textContent);

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  FakeEventSource.all = [];
  Object.assign(server, { status: 200, stored: {}, requests: [] });
  vi.stubGlobal('fetch', vi.fn(answer));
  vi.stubGlobal('EventSource', FakeEventSource);
  vi.stubEnv('VITE_TOURNAMENTS', 'true');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('a tournament’s public page', () => {
  it('says which tournament it is, without asking who is reading', async () => {
    await openWith([]);
    expect(screen.getByText('10/04/2027 – 11/04/2027 · Beach')).toBeVisible();
    expect(screen.getByText(/No games yet/)).toBeVisible();
    // The reader is anyone at all, not the organizer who prepares games.
    expect(screen.queryByText(/prepare/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(server.requests).toEqual(['/api/public/tournaments/spring-cup']);
  });

  it('is nowhere until tournament mode is ready', async () => {
    vi.stubEnv('VITE_TOURNAMENTS', '');
    await openApp(PAGE);
    expect(location.pathname).toBe('/');
    expect(server.requests).toEqual([]);
  });

  it('says when there is no such tournament, with nothing to try again', async () => {
    server.status = 404;
    await openApp(`${PAGE}/games/g1`);
    expect(await screen.findByText(/no tournament at this address/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(FakeEventSource.all).toEqual([]);
  });

  it('says when there is no connection, and loads by itself once it is back', async () => {
    server.status = 0;
    await openApp(PAGE);
    expect(await screen.findByText(/Couldn't reach the server/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
    server.status = 200;
    fireEvent(window, new Event('online'));
    expect(await screen.findByText(/· Beach/)).toBeVisible();
  });

  it('has the games being played first, and then all of them by day, the latest first', async () => {
    const now = Date.now();
    await openWith([
      listed(scored('old', { atMs: now - 72 * HOUR, over: true })),
      listed(scored('older', { atMs: now - 73 * HOUR, over: true }), OPEN),
      listed(emptyReplay('empty')),
      listed(scored('live', { atMs: now - 60_000 })),
    ]);
    const [playing, ...days] = cards();
    expect(playing).toEqual({ title: 'In progress', games: ['live'] });
    expect(days.flatMap(({ games }) => games)).toEqual(['live', 'old', 'older', 'empty']);
    expect(days[days.length - 1]).toEqual({ title: 'Not started', games: ['empty'] });
    expect(row('older')).toHaveTextContent(/Open · Field 1 · \d\d:\d\d1RAVENS/);
  });

  it('puts a game on the day it had where it was played', async () => {
    // Nine in the morning of the 11th in Sydney, still the 10th in Europe.
    const atMs = Date.parse('2027-04-10T23:00:00Z');
    vi.stubEnv('TZ', 'Europe/London');
    await openWith([listed(scored('g1', { atMs, over: true, timeZone: 'Australia/Sydney' }))]);
    expect(cards()[0].title).toBe('Sunday, 11 April 2027');
    expect(row('g1')).toHaveTextContent('09:00, Sydney time');
  });

  it('follows its games over one connection, and says when it is lost', async () => {
    await openWith([listed(scored('g1'))]);
    send('game', listed(scored('g1', { goals: 2 })));
    expect(row('g1')).toHaveTextContent('2RAVENS');
    act(() => stream().fail({ forGood: false }));
    expect(screen.getByRole('status')).toHaveTextContent('Connection lost');
    send('gone', 'g1');
    expect(cards()).toEqual([]);
    expect(FakeEventSource.all).toHaveLength(1);
  });
});

describe('the filters', () => {
  const games = () => [
    listed(scored('mixed1', { over: true })),
    listed(scored('mixed2', { over: true, names: ['OWLS', 'FOXES'] })),
    listed(scored('open1', { over: true, names: ['RAVENS', 'LYNX'] }), OPEN),
  ];
  const shown = () =>
    cards()
      .flatMap((card) => card.games)
      .sort();

  it('go by division and by team, together', async () => {
    await openWith(games());
    choose('Division', 'Mixed');
    expect(shown()).toEqual(['mixed1', 'mixed2']);
    expect(optionsOf('Team')).toEqual(['All', 'FOXES', 'OWLS', 'RAVENS']);
    choose('Team', 'RAVENS');
    expect(shown()).toEqual(['mixed1']);
    // The Ravens of the other division are another team.
    choose('Division', 'Open');
    expect(shown()).toEqual(['open1']);
    expect(filterBy('Team')).toHaveDisplayValue('All');
  });

  it('tell apart two teams with the same name', async () => {
    await openWith(games());
    const open = screen.getByRole('group', { name: 'Open' });
    const ravens = within(open).getByRole<HTMLOptionElement>('option', { name: 'RAVENS' });
    fireEvent.change(filterBy('Team'), { target: { value: ravens.value } });
    expect(shown()).toEqual(['open1']);
    choose('Division', 'Open');
    expect(filterBy('Team')).toHaveDisplayValue('RAVENS');
  });

  it('let go of a team whose last game is deleted', async () => {
    await openWith(games());
    choose('Team', 'OWLS');
    expect(shown()).toEqual(['mixed2']);
    send('gone', 'mixed2');
    expect(shown()).toEqual(['mixed1', 'open1']);
  });

  /** Noon on each day where the reader is, since a game with no time zone is shown on theirs. */
  const on = (day: string) => Date.parse(`${day}T12:00:00`);
  const SATURDAY = 'Saturday, 10 April 2027';
  const SUNDAY = 'Sunday, 11 April 2027';
  const twoDays = () => [
    listed(scored('sat1', { atMs: on('2027-04-10'), over: true })),
    listed(scored('sat2', { atMs: on('2027-04-10'), over: true, names: ['OWLS', 'LYNX'] }), OPEN),
    listed(scored('sun1', { atMs: on('2027-04-11'), over: true, names: ['OWLS', 'FOXES'] })),
    listed(emptyReplay('empty')),
  ];

  it('go by day too, the first one first, hiding the games without a time', async () => {
    await openWith(twoDays());
    expect(optionsOf('Day')).toEqual(['All', SATURDAY, SUNDAY]);
    choose('Day', SATURDAY);
    expect(cards()).toEqual([{ title: SATURDAY, games: ['sat1', 'sat2'] }]);
    choose('Day', 'All');
    expect(shown()).toEqual(['empty', 'sat1', 'sat2', 'sun1']);
  });

  it('go by day, division and team together, and say when nothing is left', async () => {
    await openWith(twoDays());
    choose('Day', SATURDAY);
    choose('Division', 'Mixed');
    expect(shown()).toEqual(['sat1']);
    choose('Team', 'OWLS');
    expect(shown()).toEqual([]);
    expect(screen.getByText('No games match these filters.')).toBeVisible();
    // The team stays chosen from one day to the next.
    choose('Day', SUNDAY);
    expect(shown()).toEqual(['sun1']);
    expect(filterBy('Team')).toHaveDisplayValue('OWLS');
    expect(screen.queryByText('No games match these filters.')).toBeNull();
  });

  it('take the games being played by the day too', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: on('2027-04-11') });
    await openWith([
      listed(scored('live', { atMs: on('2027-04-11') - 60_000 })),
      listed(scored('old', { atMs: on('2027-04-10'), over: true })),
    ]);
    choose('Day', SATURDAY);
    expect(cards()).toEqual([{ title: SATURDAY, games: ['old'] }]);
    choose('Day', SUNDAY);
    expect(cards()).toEqual([
      { title: 'In progress', games: ['live'] },
      { title: SUNDAY, games: ['live'] },
    ]);
  });

  it('take the day a game had where it was played', async () => {
    vi.stubEnv('TZ', 'Europe/London');
    // Eight in the morning of the 11th in Sydney, still the 10th in London.
    const atMs = Date.parse('2027-04-10T22:00:00Z');
    await openWith([
      listed(scored('sydney', { atMs, over: true, timeZone: 'Australia/Sydney' })),
      listed(scored('london', { atMs, over: true, timeZone: 'Europe/London' })),
    ]);
    expect(optionsOf('Day')).toEqual(['All', SATURDAY, SUNDAY]);
    choose('Day', SUNDAY);
    expect(cards()).toEqual([{ title: SUNDAY, games: ['sydney'] }]);
    choose('Day', SATURDAY);
    expect(cards()).toEqual([{ title: SATURDAY, games: ['london'] }]);
  });

  it('go back to all days when the chosen one loses its last game', async () => {
    await openWith([...twoDays(), listed(scored('mon1', { atMs: on('2027-04-12'), over: true }))]);
    choose('Day', SUNDAY);
    send('gone', 'sun1');
    expect(filterBy('Day')).toHaveDisplayValue('All');
    expect(shown()).toEqual(['empty', 'mon1', 'sat1', 'sat2']);
  });

  it('offer no choice of one day, and hide nothing once it is the only one', async () => {
    await openWith(twoDays());
    choose('Day', SATURDAY);
    send('gone', 'sun1');
    expect(screen.queryByRole('combobox', { name: 'Day' })).toBeNull();
    expect(shown()).toEqual(['empty', 'sat1', 'sat2']);
  });

  it('offer no choice of one division', async () => {
    await openWith(games().slice(0, 2));
    expect(screen.queryByRole('combobox', { name: 'Division' })).toBeNull();
    expect(filterBy('Team')).toBeVisible();
  });
});

describe('a game of the public page', () => {
  const sendEvents = (game: GameReplay, from = 0) =>
    act(() => {
      for (const event of game.events.slice(from)) stream().send('message', JSON.stringify(event));
    });
  const EVENTS = '/api/public/tournaments/spring-cup/games/g1/events';

  it('is followed live over its own connection while it goes on, and once it ends', async () => {
    const game = scored('g1');
    await openWith([listed(game)]);
    const list = stream();
    fireEvent.click(row('g1'));
    expect(location.pathname).toBe(`${PAGE}/games/g1`);
    await waitFor(() => expect(stream().url).toBe(`${EVENTS}?from=1`));
    expect(list.readyState).toBe(FakeEventSource.CLOSED);
    sendEvents(game);
    await waitFor(() => expect(liveScore()).toBe('1-0'));
    expect(screen.getByRole('heading', { level: 1, name: 'Live' })).toBeVisible();

    // Over, it is a report, without leaving the page.
    sendEvents(then(game, { type: 'END_GAME' }), game.events.length);
    await waitFor(() => expect(scoreCard()).toHaveTextContent('Unfinished'));
    expect(scoreCard()).toHaveTextContent('1—0');
    expect(screen.getByRole('heading', { level: 1, name: 'Report' })).toBeVisible();
    expect(FakeEventSource.all).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(location.pathname).toBe(PAGE));
    await waitFor(() => expect(stream().url).toBe(LIST));
    expect(row('g1')).toBeVisible();
  });

  it('that is over comes at once from its own address, which a correction changes', async () => {
    const game = scored('g1', { goals: 3, over: true });
    const noted = then(game, {
      type: 'SET_GOAL_PLAYERS',
      team: 'A',
      scorerId: null,
      assistId: null,
      callahan: true,
    });
    const [last, next] = [game.events.length, noted.events.length];
    expect(next).toBe(last + 1);
    server.stored = { [`g1/events/${last}`]: game.events, [`g1/events/${next}`]: noted.events };
    // Straight from a link to the game, too.
    await openWith([listed(game)], `${PAGE}/games/g1`);
    await waitFor(() => expect(scoreCard()).toHaveTextContent('3—0'));
    expect(scoreCard()).toHaveTextContent('Finished');

    send('game', listed(noted));
    await waitFor(() => expect(server.requests).toContain(`${EVENTS}/${next}`));
    expect(await screen.findByText(/Callahan/)).toBeInTheDocument();
    expect(FakeEventSource.all.map(({ url }) => url)).toEqual([LIST]);
  });

  it('that goes on again is followed from there, without leaving the screen', async () => {
    const game = scored('g1', { goals: 3, over: true });
    const undone = then(game, { type: 'UNDO_GOAL', team: 'A' });
    server.stored = { [`g1/events/${game.events.length}`]: game.events };
    await openWith([listed(game)], `${PAGE}/games/g1`);
    await waitFor(() => expect(scoreCard()).toHaveTextContent('3—0'));

    send('game', listed(undone));
    await waitFor(() => expect(stream().url).toBe(`${EVENTS}?from=${game.events.length + 1}`));
    expect(scoreCard()).toHaveTextContent('3—0');
    sendEvents(undone, game.events.length);
    await waitFor(() => expect(liveScore()).toBe('2-0'));
    expect(scoreCard()).toHaveTextContent('In progress');
  });

  it('that is on has its latest point on top, and the report the first', async () => {
    const order = () =>
      [...document.querySelectorAll('[data-point-row]')].map((point) =>
        point.getAttribute('data-point-row'),
      );
    const on = then(scored('g1', { goals: 2 }), { type: 'PULL_THROWN' });
    await openWith([listed(on)]);
    fireEvent.click(row('g1'));
    await waitFor(() => expect(stream().url).toContain('/games/g1/events'));
    sendEvents(on);
    await waitFor(() => expect(order()).toEqual(['3', '2', '1']));
    // The one being played is open, and folds by hand like any other.
    const [current] = document.querySelectorAll('[data-point-row]');
    const toggle = within(current as HTMLElement).getByRole('button');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(document.querySelector('[data-live-now]')).toHaveTextContent('Disc in play');

    sendEvents(then(on, { type: 'END_GAME' }), on.events.length);
    await waitFor(() => expect(order()).toEqual(['1', '2', '3']));
  });

  it('that is deleted goes away, whatever a cache still has', async () => {
    const game = scored('g1', { over: true });
    server.stored = { [`g1/events/${game.events.length}`]: game.events };
    await openWith([listed(game)], `${PAGE}/games/g1`);
    await waitFor(() => expect(scoreCard()).not.toBeNull());
    send('gone', 'g1');
    expect(screen.getByText(/This game does not exist/)).toBeVisible();
    expect(scoreCard()).toBeNull();
  });

  it('tells a missing game from a lost connection', async () => {
    await openApp(`${PAGE}/games/nothing`);
    await waitFor(() => expect(stream()?.url).toBe(LIST));
    act(() => stream().fail({ forGood: false }));
    expect(screen.getAllByText(/Connection lost/)[0]).toBeVisible();
    send('games', []);
    expect(screen.getByText(/This game does not exist/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(location.pathname).toBe(PAGE));
  });

  it('is asked for again when its events do not arrive', async () => {
    const game = scored('g1', { over: true });
    await openWith([listed(game)]);
    server.status = 503;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fireEvent.click(row('g1'));
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(screen.getAllByText(/Connection lost/)[0]).toBeVisible();
    server.status = 200;
    server.stored = { [`g1/events/${game.events.length}`]: game.events };
    await act(() => vi.advanceTimersByTimeAsync(5_100));
    expect(scoreCard()).toHaveTextContent('1—0');
  });
});

describe('a team renamed by the organizers', () => {
  it('changes its name in an open game that is on, and not its colour', async () => {
    const game = scored('g1');
    await openWith([listed(game)]);
    fireEvent.click(row('g1'));
    await waitFor(() => expect(stream().url).toContain('/games/g1/events'));
    act(() => {
      for (const event of game.events) stream().send('message', JSON.stringify(event));
    });
    await waitFor(() => expect(scoreCard()).toHaveTextContent('RAVENS'));
    const colours = () =>
      [...scoreCard()!.querySelectorAll('[style]')].map((part) => part.getAttribute('style'));
    const before = colours();

    send('names', { A: 'CROWS', B: null });
    await waitFor(() => expect(scoreCard()).toHaveTextContent('CROWS'));
    expect(scoreCard()).toHaveTextContent('FOXES');
    expect(scoreCard()).not.toHaveTextContent('RAVENS');
    expect(colours()).toEqual(before);
  });

  it('changes its name in the report of one that is over, as the list says', async () => {
    const game = scored('g1', { goals: 3, over: true });
    server.stored = { [`g1/events/${game.events.length}`]: game.events };
    const called = (name: string) => {
      const listing = listed(game);
      const { summary } = listing;
      const teams = { ...summary!.teams, A: { ...summary!.teams.A, name } };
      return { ...listing, summary: { ...summary!, teams } };
    };
    await openWith([called('CROWS')], `${PAGE}/games/g1`);
    await waitFor(() => expect(scoreCard()).toHaveTextContent('CROWS'));
    send('game', called('WOLVES'));
    await waitFor(() => expect(scoreCard()).toHaveTextContent('WOLVES'));
    expect(scoreCard()).not.toHaveTextContent('RAVENS');
  });
});

describe('a game that is streamed', () => {
  const URL = 'https://youtu.be/final';
  const watch = () => screen.queryByRole('link', { name: 'Watch stream' });
  const streamed = (game: GameReplay) => ({ ...listed(game), streamUrl: URL });

  it('is marked in the list, and only it', async () => {
    await openWith([streamed(scored('g1')), listed(scored('g2'))]);
    const cameras = screen.getAllByRole('link', { name: 'Watch stream of RAVENS — FOXES' });
    // One under the games in progress, and one under its day: the same game.
    expect(cameras).toHaveLength(2);
    for (const camera of cameras) {
      expect(camera).toHaveAttribute('href', URL);
      expect(camera).toHaveAttribute('target', '_blank');
      expect(camera.previousElementSibling).toHaveAttribute('data-game', 'g1');
    }
  });

  it('has none of the colours of the teams in the list', async () => {
    await openWith([listed(scored('g1'))]);
    expect(row('g1').querySelector('[style]')).toBeNull();
  });

  it('has a button to watch it in a new tab, which follows its own stream', async () => {
    const game = scored('g1');
    await openWith([listed(game)]);
    fireEvent.click(row('g1'));
    await waitFor(() => expect(stream().url).toContain('/games/g1/events'));
    act(() => {
      for (const event of game.events) stream().send('message', JSON.stringify(event));
    });
    await waitFor(() => expect(liveScore()).toBe('1-0'));
    expect(watch()).toBeNull();

    send('stream', JSON.stringify(URL));
    await waitFor(() => expect(watch()).toHaveAttribute('href', URL));
    expect(watch()).toHaveAttribute('target', '_blank');
    expect(watch()).toHaveAttribute('rel', 'noopener noreferrer');

    send('stream', 'null');
    await waitFor(() => expect(watch()).toBeNull());
  });

  it('keeps the button up to date from the list once it is over', async () => {
    const game = scored('g1', { goals: 3, over: true });
    server.stored = { [`g1/events/${game.events.length}`]: game.events };
    await openWith([streamed(game)], `${PAGE}/games/g1`);
    await waitFor(() => expect(scoreCard()).toHaveTextContent('3—0'));
    expect(watch()).toHaveAttribute('href', URL);
    send('game', listed(game));
    expect(watch()).toBeNull();
  });

  it('has the button before anything has happened in it', async () => {
    await openWith([streamed(emptyReplay('g1'))]);
    fireEvent.click(row('g1'));
    await waitFor(() => expect(watch()).toHaveAttribute('href', URL));
  });
});
