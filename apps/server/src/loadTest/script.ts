// k6 gets this pair for itself, whichever is installed. xk6-sse v0.2.0, the last one k6 can
// download, does not work with k6 2.4.
'use k6 = v2.3.0';
'use k6 with k6/x/sse = v0.2.0';

import {
  MAX_EVENTS_PER_REQUEST,
  type DivisionLink,
  type GameListing,
  type Tournament,
  type TournamentTeam,
} from '@scorekeeper/contracts';
import type { GameEvent } from '@scorekeeper/core';
import { sleep } from 'k6';
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';
import http, { type RefinedResponse } from 'k6/http';
import { Counter, Trend } from 'k6/metrics';
import type { Options } from 'k6/options';
import sse from 'k6/x/sse';
import { MAX_SCOREKEEPERS, playedGame, RULES, schedule, STATS, team, type LoadGame } from './games';

/*
 * The load test of tournament mode, for k6: scorekeepers with a division's link and
 * viewers of the public page, at the same time. docs/load-test.md says how to run it.
 *
 * It does what the app does and through the same addresses. It signs in as an organizer
 * to make a tournament of its own, and deletes its games and divisions when it ends.
 */

const setting = (name: string, normal: number) => Number(__ENV[name] || normal);
const SECONDS = setting('MINUTES', 60) * 60;
const SCOREKEEPERS = setting('SCOREKEEPERS', 40);
const VIEWERS = setting('VIEWERS', 1000);
if (SCOREKEEPERS > MAX_SCOREKEEPERS)
  throw new Error(`One address may not have over ${MAX_SCOREKEEPERS} scorekeepers.`);

const DIVISIONS = Math.min(4, SCOREKEEPERS);
/** Games already over when the test starts, for viewers to open their reports. */
const PLAYED = Math.min(12, SCOREKEEPERS);
const RAMP_SECONDS = Math.min(300, SECONDS / 5);
/** What the app does: `ALIVE_MS` in ScorerConnection.tsx, `RETRY_MS` in liveStream.ts. */
const ALIVE_SECONDS = 10;
const RETRY_SECONDS = 2;
const NO_EVENTS_FROM = 2 ** 31 - 1;

/** From the scorekeeper's tap to the viewer's phone. Both are on this machine's clock. */
const eventDelivery = new Trend('event_delivery', true);
/** From opening the public page's stream to having the list of games. */
const listOpening = new Trend('list_opening', true);
const eventsStored = new Counter('events_stored');
const eventsRefused = new Counter('events_refused');
const streamsOpened = new Counter('streams_opened');
/** Turned away, or no answer. */
const streamsRefused = new Counter('streams_refused');
/** Ended by something other than the viewer. */
const streamsCut = new Counter('streams_cut');
const rateLimited = new Counter('rate_limited');

/** Kept once for every user. The first ones are those already over. */
const games = new SharedArray<LoadGame>('games', () => [
  ...Array.from({ length: PLAYED }, (_, s) => playedGame(s, 0, `load game ${s} before`)),
  ...schedule(SCOREKEEPERS, SECONDS),
]);

const perScorekeeper = {
  executor: 'per-vu-iterations',
  vus: SCOREKEEPERS,
  iterations: 1,
  maxDuration: `${SECONDS}s`,
  gracefulStop: '0s',
} as const;

export const options: Options = {
  scenarios: {
    scorekeepers: { ...perScorekeeper, exec: 'scorekeeper' },
    // The stream each scorekeeper's phone keeps open meanwhile, which holds up a user.
    control: { ...perScorekeeper, exec: 'control' },
    viewers: {
      executor: 'ramping-vus',
      exec: 'viewer',
      stages: [
        { duration: `${RAMP_SECONDS}s`, target: VIEWERS },
        { duration: `${SECONDS - RAMP_SECONDS}s`, target: VIEWERS },
      ],
      gracefulStop: '0s',
      gracefulRampDown: '0s',
    },
  },
  setupTimeout: '5m',
  teardownTimeout: '5m',
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
  // Without the address, which is another for each game.
  systemTags: ['status', 'method', 'name', 'scenario', 'error_code'],
  thresholds: {
    // Over 0, or a run in which nobody saw an event live would pass.
    event_delivery: ['med>0', 'p(95)<1000', 'p(99)<3000'],
    list_opening: ['p(95)<2000'],
    'http_req_duration{name:events}': ['p(95)<500', 'p(99)<2000'],
    'http_req_failed{name:events}': ['rate<0.001'],
    events_refused: ['count==0'],
    rate_limited: ['count==0'],
    streams_refused: ['count==0'],
    streams_cut: ['count==0'],
  },
};

interface Data {
  base: string;
  cookie: string;
  /** How the ids of this test's games start. */
  run: string;
  tournament: Tournament;
  divisions: string[];
  /** Each division's link. */
  tokens: string[];
  /** The ids of each scorekeeper's teams. */
  teams: { A: string; B: string }[];
  startsAt: number;
}

const gameId = (data: Data, game: number) =>
  `${data.run}-0000-4000-8000-${String(game).padStart(12, '0')}`;
const linkOf = (data: Data, game: number) =>
  `${data.base}/api/public/links/${data.tokens[games[game]!.scorekeeper % DIVISIONS]}`;
const linkGame = (data: Data, game: number) => `${linkOf(data, game)}/games/${gameId(data, game)}`;

const sleepUntil = (atMs: number) => sleep(Math.max(0, atMs - Date.now()) / 1000);

function noteLimit(response: { status: number }) {
  if (response.status === 429) rateLimited.add(1);
}

function send(method: 'POST' | 'PUT', url: string, name: string, body: unknown, cookie = '') {
  const response = http.request(method, url, JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
    tags: { name },
    timeout: '20s',
  });
  noteLimit(response);
  return response;
}

/** The answer's body, for what the test cannot go on without. */
function needed<T>(response: RefinedResponse<'text'>, what: string): T {
  if (response.status < 200 || response.status > 299)
    throw new Error(`Could not ${what}: ${response.status} ${response.error}`);
  return (response.body ? response.json() : null) as T;
}

/** Signs in with the link of the email. The address it leads to is the one to test. */
function signIn() {
  const link = __ENV.SIGN_IN_LINK;
  const base = link?.match(/^https?:\/\/[^/]+/)?.[0];
  if (!link || !base) throw new Error('SIGN_IN_LINK is missing: see docs/load-test.md.');
  http.get(link, { redirects: 0, tags: { name: 'sign-in' } });
  const cookie = Object.entries(http.cookieJar().cookiesForURL(`${base}/`))
    .map(([name, [value]]) => `${name}=${value}`)
    .join('; ');
  if (!cookie.includes('session_token')) throw new Error('The sign-in link no longer works.');
  return { base, cookie };
}

function register(data: Data, game: number, atMs: number) {
  const { scorekeeper, events } = games[game]!;
  const response = send('PUT', linkGame(data, game), 'register', {
    scorekeeper: `Load ${scorekeeper + 1}`,
    teams: data.teams[scorekeeper],
    start: { ...events[0]!, atMs },
  });
  return response.status === 200 && response.json('ok') === true;
}

function sendEvents(data: Data, game: number, events: GameEvent[]) {
  const response = send('POST', `${linkGame(data, game)}/events`, 'events', { events });
  if (response.status !== 200) return 'failed';
  if (response.json('ok') !== true) {
    eventsRefused.add(events.length);
    console.error(`Events refused: ${response.body}`);
    return 'refused';
  }
  eventsStored.add(events.length);
  return 'stored';
}

export function setup(): Data {
  const { base, cookie } = signIn();
  const day = new Date().toISOString().slice(0, 10);
  const api = `${base}/api/tournaments`;
  const post = <T>(path: string, body: unknown) =>
    needed<T>(send('POST', api + path, 'setup', body, cookie), 'prepare the tournament');

  const tournament = post<Tournament>('', {
    name: 'Load test',
    startsOn: day,
    endsOn: day,
    venue: null,
  });
  const data: Data = {
    base,
    cookie,
    run: Math.floor(Math.random() * 2 ** 32)
      .toString(16)
      .padStart(8, '0'),
    tournament,
    divisions: [],
    tokens: [],
    teams: [],
    startsAt: 0,
  };
  console.log(`The test's tournament is ${base}/t/${tournament.slug}`);
  try {
    for (let d = 0; d < DIVISIONS; d++) {
      const body = { name: `Load ${d + 1}`, rules: RULES, stats: STATS };
      const { id } = post<{ id: string }>(`/${tournament.id}/divisions`, body);
      data.divisions.push(id);
      post(`/${tournament.id}/links/${id}`, null);
    }
    for (let s = 0; s < SCOREKEEPERS; s++) {
      const path = `/${tournament.id}/divisions/${data.divisions[s % DIVISIONS]}/teams`;
      const add = (side: 'A' | 'B') => {
        const { name, color, players } = team(s, side);
        const roster = players.map(({ number, name }) => ({ number, name }));
        return post<TournamentTeam>(path, { name, color, players: roster }).id;
      };
      data.teams.push({ A: add('A'), B: add('B') });
    }
    const links = needed<DivisionLink[]>(
      http.get(`${api}/${tournament.id}/links`, {
        headers: { Cookie: cookie },
        tags: { name: 'setup' },
      }),
      'read the links',
    );
    data.tokens = data.divisions.map(
      (id) => links.find(({ division }) => division.id === id)!.link!.token!,
    );
    for (let game = 0; game < PLAYED; game++) {
      const { events, endsAt } = games[game]!;
      const kickoff = Date.now() - (endsAt + 600) * 1000;
      const real = events.map((event) => ({ ...event, atMs: event.atMs + kickoff }));
      if (!register(data, game, kickoff)) throw new Error('A game was not registered.');
      for (let from = 1; from < real.length; from += MAX_EVENTS_PER_REQUEST)
        if (sendEvents(data, game, real.slice(from, from + MAX_EVENTS_PER_REQUEST)) !== 'stored')
          throw new Error('The events of a game were not stored.');
    }
  } catch (error) {
    // Without a setup there is no teardown.
    teardown(data);
    throw error;
  }
  data.startsAt = Date.now() + 1000;
  return data;
}

/** A scorekeeper: opens the link, starts a game and sends each tap, one game after another. */
export function scorekeeper(data: Data) {
  const me = exec.scenario.iterationInTest;
  for (let game = PLAYED; game < games.length; game++) {
    const { scorekeeper, startsAt, events } = games[game]!;
    if (scorekeeper !== me) continue;
    const kickoff = data.startsAt + startsAt * 1000;
    sleepUntil(kickoff);
    noteLimit(http.get(linkOf(data, game), { tags: { name: 'link' } }));
    while (!register(data, game, kickoff)) sleep(RETRY_SECONDS);

    let aliveAt = 0;
    let sent = 1;
    while (sent < events.length) {
      if (Date.now() >= aliveAt) {
        aliveAt = Date.now() + ALIVE_SECONDS * 1000;
        send('POST', `${linkGame(data, game)}/alive`, 'alive', { control: 1 });
      }
      const waiting: GameEvent[] = [];
      for (const event of events.slice(sent, sent + MAX_EVENTS_PER_REQUEST)) {
        const atMs = kickoff + event.atMs;
        if (atMs <= Date.now()) waiting.push({ ...event, atMs });
      }
      if (waiting.length > 0) {
        const outcome = sendEvents(data, game, waiting);
        if (outcome === 'refused') return;
        if (outcome === 'failed') sleep(RETRY_SECONDS);
        else sent += waiting.length;
      } else sleepUntil(Math.min(aliveAt, kickoff + events[sent]!.atMs));
    }
  }
}

interface Watched {
  url: () => string;
  untilMs: number;
  name: string;
  onMessage: (type: string, data: string) => void;
}

/** Holds a stream open until then, connecting again as the app does. */
function watch(data: Data, { url, untilMs, name, onMessage }: Watched) {
  const testEndsMs = data.startsAt + SECONDS * 1000;
  while (Date.now() < untilMs) {
    let left = false;
    const { status } = sse.open(url(), { tags: { name } }, (client) => {
      client.on('event', (event) => {
        onMessage(event.name, event.data);
        // The server is never silent for longer than its heartbeat.
        if (Date.now() < untilMs) return;
        left = true;
        client.close();
      });
      client.on('error', () => client.close());
    });
    // One that the end of the test closes is nobody's fault.
    if (Date.now() > testEndsMs - 5000) return;
    noteLimit({ status });
    if (status !== 200) streamsRefused.add(1);
    else {
      streamsOpened.add(1);
      if (!left) streamsCut.add(1);
    }
    if (!left) sleep(RETRY_SECONDS);
  }
}

/** What a scorekeeper's phone keeps open to hear that another takes the game over. */
export function control(data: Data) {
  const me = exec.scenario.iterationInTest;
  for (let game = PLAYED; game < games.length; game++) {
    const { scorekeeper, startsAt, endsAt } = games[game]!;
    if (scorekeeper !== me) continue;
    // The game has to be registered by then.
    sleepUntil(data.startsAt + startsAt * 1000 + 3000);
    watch(data, {
      url: () => `${linkGame(data, game)}/events?from=${NO_EVENTS_FROM}`,
      untilMs: data.startsAt + endsAt * 1000,
      name: 'control stream',
      onMessage: () => {},
    });
  }
}

const between = (from: number, to: number) => from + Math.random() * (to - from);

/** Someone on the public page: looks at the list for a while, and then at a game. */
export function viewer(data: Data) {
  const page = `${data.base}/api/public/tournaments/${data.tournament.slug}`;
  http.get(page, { tags: { name: 'public page' } });

  let listed: GameListing[] = [];
  const openedAt = Date.now();
  watch(data, {
    url: () => `${page}/games/live`,
    untilMs: Date.now() + between(10, 600) * 1000,
    name: 'list stream',
    onMessage(type, text) {
      if (type !== 'games') return;
      if (listed.length === 0) listOpening.add(Date.now() - openedAt);
      listed = JSON.parse(text) as GameListing[];
    },
  });

  const over = listed.filter((game) => game.lastEvent !== null);
  const going = listed.filter((game) => game.lastEvent === null);
  const from = going.length === 0 || Math.random() < 0.25 ? over : going;
  const game = from[Math.floor(Math.random() * from.length)];
  if (!game) return;
  const events = `${page}/games/${game.id}/events`;
  if (game.lastEvent !== null) {
    http.get(`${events}/${game.lastEvent}`, { tags: { name: 'finished game' } });
    sleep(between(20, 90));
    return;
  }
  let last = 0;
  const followedFrom = Date.now();
  watch(data, {
    url: () => `${events}?from=${last + 1}`,
    untilMs: Date.now() + between(60, 900) * 1000,
    name: 'game stream',
    onMessage(type, text) {
      if (type !== '') return;
      const { order, atMs } = JSON.parse(text) as GameEvent;
      last = order;
      // The ones from before were not waiting for this viewer.
      if (atMs > followedFrom) eventDelivery.add(Date.now() - atMs);
    },
  });
}

/** Deletes everything the API lets an organizer delete, which is all but the tournament. */
export function teardown({ base, cookie, tournament, divisions }: Data) {
  const api = `${base}/api/tournaments/${tournament.id}`;
  const params = { headers: { Cookie: cookie }, tags: { name: 'teardown' } };
  const stored = needed<{ id: string }[]>(http.get(`${api}/games`, params), 'list the games');
  const left = [
    ...stored.map(({ id }) => `/games/${id}`),
    ...divisions.map((id) => `/divisions/${id}`),
  ].filter((path) => http.del(api + path, null, params).status !== 204);
  if (left.length > 0) console.error(`Could not delete ${left.length} games or divisions.`);
  else console.log(`Deleted ${stored.length} games and ${divisions.length} divisions.`);
  console.log(`To delete the rest: delete from tournaments where id = '${tournament.id}';`);
  http.post(`${base}/api/auth/sign-out`, '{}', {
    headers: { Cookie: cookie, 'Content-Type': 'application/json', Origin: base },
    tags: { name: 'teardown' },
  });
}
