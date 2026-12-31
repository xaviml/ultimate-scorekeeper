import { tournamentsEnabled } from './tournaments';

/**
 * The app's pages and their addresses, which are paths (`/history`) under the
 * address the app is built for (Vite's `base`). Whatever serves the app has to
 * answer a path that is not a file with index.html (apps/server/src/web.ts), and
 * offline the service worker does (public/sw.js).
 *
 * They used to be hashes (`#/history`), and links shared then have to open for as
 * long as they live: see `parseOldHash`.
 */
export type Route =
  | { name: 'setup' }
  | { name: 'game' }
  | { name: 'report' }
  | { name: 'history' }
  | { name: 'historyGame'; id: string }
  /** A game opened from a shared link, fetched from the share server (state/shareApi.ts). */
  | { name: 'shared'; linkId: string }
  | { name: 'teams' }
  | { name: 'guide' }
  | { name: 'statsGuide' }
  /** What the button of a sign-in email opens. What it carries is in the hash: see SignInCodeScreen. */
  | { name: 'signInCode' }
  /** Where an organizer signs in, and then finds their tournaments. `failed` is where a link or a visit to Google that did not work leads. */
  | { name: 'organize'; failed: boolean }
  /** One of the organizer's tournaments. */
  | { name: 'tournament'; id: string }
  /** That tournament's games, live. */
  | { name: 'tournamentGames'; id: string }
  /** One of those games. */
  | { name: 'tournamentGame'; id: string; gameId: string }
  /** The links to it that its organizers give out. */
  | { name: 'tournamentShare'; id: string }
  /** What a scorekeeper link opens, or one of the games it reaches. */
  | { name: 'scorekeeper'; token: string; gameId?: string }
  /** A tournament's public page, for anyone with the link, which never changes. */
  | { name: 'publicTournament'; slug: string }
  /** One of its games. */
  | { name: 'publicGame'; slug: string; gameId: string };

/** The organizers' pages, which are the ones that need an account. */
export type OrganizerRoute = Extract<
  Route,
  {
    name: 'organize' | 'tournament' | 'tournamentGames' | 'tournamentGame' | 'tournamentShare';
  }
>;

/**
 * decodeURIComponent throws URIError on a malformed escape (`/s/%`), and an uncaught
 * throw here is a crash that survives reloads. A bad address lands on the setup page
 * instead.
 */
function safeDecode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

export function parseRoute(pathname: string): Route {
  const base = import.meta.env.BASE_URL;
  const path = pathname.startsWith(base) ? pathname.slice(base.length).replace(/\/+$/, '') : '';
  if (path === 'game') return { name: 'game' };
  if (path === 'report') return { name: 'report' };
  if (path === 'history') return { name: 'history' };
  if (path.startsWith('history/')) {
    const id = safeDecode(path.slice('history/'.length));
    if (id) return { name: 'historyGame', id };
  }
  if (path.startsWith('s/')) {
    const linkId = safeDecode(path.slice('s/'.length));
    if (linkId) return { name: 'shared', linkId };
  }
  if (path === 'teams') return { name: 'teams' };
  if (path === 'guide') return { name: 'guide' };
  if (path === 'guide/advanced') return { name: 'statsGuide' };
  // Even where tournament mode is hidden: the server sends these links all the same.
  if (path === 'sign-in') return { name: 'signInCode' };
  if (tournamentsEnabled()) {
    if (path.startsWith('t/')) {
      const [slug, part, gameId, ...rest] = path.split('/').slice(1).map(safeDecode);
      if (slug && part === undefined) return { name: 'publicTournament', slug };
      if (slug && part === 'games' && gameId && rest.length === 0)
        return { name: 'publicGame', slug, gameId };
    }
    if (path.startsWith('join/')) {
      const [token, gameId, ...rest] = path.split('/').slice(1).map(safeDecode);
      if (token && gameId === undefined) return { name: 'scorekeeper', token };
      if (token && gameId && rest.length === 0) return { name: 'scorekeeper', token, gameId };
    }
    if (path === 'organize') return { name: 'organize', failed: false };
    if (path === 'organize/failed') return { name: 'organize', failed: true };
    if (path.startsWith('organize/')) {
      const [id, part, gameId, ...rest] = path.split('/').slice(1).map(safeDecode);
      if (id && part === undefined) return { name: 'tournament', id };
      if (id && part === 'share' && gameId === undefined) return { name: 'tournamentShare', id };
      if (id && part === 'games' && rest.length === 0) {
        if (gameId === undefined) return { name: 'tournamentGames', id };
        if (gameId) return { name: 'tournamentGame', id, gameId };
      }
    }
  }
  return { name: 'setup' };
}

/** The page an address from when pages were hashes (`#/s/<id>`) names, or null for any other hash. */
export function parseOldHash(hash: string): Route | null {
  return hash.startsWith('#/') ? parseRoute(import.meta.env.BASE_URL + hash.slice(2)) : null;
}

export function routePath(route: Route): string {
  return import.meta.env.BASE_URL + relativePath(route);
}

function relativePath(route: Route): string {
  switch (route.name) {
    case 'setup':
      return '';
    case 'game':
      return 'game';
    case 'report':
      return 'report';
    case 'history':
      return 'history';
    case 'historyGame':
      return `history/${encodeURIComponent(route.id)}`;
    case 'shared':
      return `s/${encodeURIComponent(route.linkId)}`;
    case 'teams':
      return 'teams';
    case 'guide':
      return 'guide';
    case 'statsGuide':
      return 'guide/advanced';
    case 'signInCode':
      return 'sign-in';
    case 'organize':
      return route.failed ? 'organize/failed' : 'organize';
    case 'tournament':
      return `organize/${encodeURIComponent(route.id)}`;
    case 'tournamentGames':
      return `organize/${encodeURIComponent(route.id)}/games`;
    case 'tournamentGame':
      return `organize/${encodeURIComponent(route.id)}/games/${encodeURIComponent(route.gameId)}`;
    case 'tournamentShare':
      return `organize/${encodeURIComponent(route.id)}/share`;
    case 'scorekeeper':
      return route.gameId === undefined
        ? `join/${encodeURIComponent(route.token)}`
        : `join/${encodeURIComponent(route.token)}/${encodeURIComponent(route.gameId)}`;
    case 'publicTournament':
      return `t/${encodeURIComponent(route.slug)}`;
    case 'publicGame':
      return `t/${encodeURIComponent(route.slug)}/games/${encodeURIComponent(route.gameId)}`;
  }
}

/** The address of one of the app's pages, to be given to someone else. */
export const addressOf = (route: Route) => new URL(routePath(route), location.origin).href;

/** The pages a page is reached through, the first one first, not counting setup or itself. */
export function pagesUnder(route: Route): Route[] {
  switch (route.name) {
    case 'tournament':
      return [{ name: 'organize', failed: false }];
    case 'tournamentShare':
      return pagesUnder({ name: 'tournamentGames', id: route.id });
    case 'tournamentGames':
      return [
        ...pagesUnder({ name: 'tournament', id: route.id }),
        { name: 'tournament', id: route.id },
      ];
    case 'tournamentGame': {
      const games: Route = { name: 'tournamentGames', id: route.id };
      return [...pagesUnder(games), games];
    }
    case 'publicGame':
      return [{ name: 'publicTournament', slug: route.slug }];
    default:
      return [];
  }
}

/** The page a game in this phase lives on. */
export function phaseRoute(phase: 'config' | 'game' | 'report'): Route {
  return phase === 'game'
    ? { name: 'game' }
    : phase === 'report'
      ? { name: 'report' }
      : { name: 'setup' };
}
