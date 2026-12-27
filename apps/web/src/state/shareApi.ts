/**
 * Talking to the share server (`worker/`). Its address is build configuration,
 * `VITE_SHARE_API_URL` — set in `.env.production` once the Worker is deployed, and
 * pointed at `wrangler dev` locally (see worker/README.md). Without it sharing is
 * simply not offered: `shareConfigured()` is what the report reads.
 *
 * Every request is `cache: 'no-store'`. The service worker caches GET requests
 * cache-first, other sites' included (that is how the fonts work offline), and it
 * leaves alone exactly the requests that ask not to be cached — otherwise a shared
 * game would be read out of the cache forever, and so would a 404.
 */
import { decodeGamePayload } from './sharePayload';
import { reviveGameState } from './persistence';
import { routePath } from './route';
import type { GameState } from '@scorekeeper/core';

export function shareApiUrl(): string {
  return ((import.meta.env.VITE_SHARE_API_URL as string | undefined) ?? '').replace(/\/+$/, '');
}

export const shareConfigured = () => shareApiUrl() !== '';

/** Where a shared game opens: this app, at its own address. */
export function sharedGameUrl(linkId: string): string {
  return location.origin + routePath({ name: 'shared', linkId });
}

export class ShareError extends Error {
  constructor(readonly status: number) {
    super(`share server answered ${status}`);
  }
}

async function request(method: string, path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`${shareApiUrl()}${path}`, { ...init, method, cache: 'no-store' });
  if (!res.ok) throw new ShareError(res.status);
  return res;
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function createSharedGame(payload: string): Promise<{ id: string; token: string }> {
  const res = await request('POST', '/games', {
    body: payload,
    headers: { 'Content-Type': 'text/plain' },
  });
  return (await res.json()) as { id: string; token: string };
}

export async function updateSharedGame(id: string, token: string, payload: string): Promise<void> {
  await request('PUT', `/games/${encodeURIComponent(id)}`, {
    body: payload,
    headers: { 'Content-Type': 'text/plain', ...auth(token) },
  });
}

/**
 * Whether the share server answers at all. Any HTTP answer counts — the root is a 404
 * — because it is the network being tested: only a request that never arrives fails.
 */
export async function pingShareServer(): Promise<boolean> {
  try {
    await fetch(`${shareApiUrl()}/`, { cache: 'no-store' });
    return true;
  } catch {
    return false;
  }
}

export type FetchedGame =
  | { kind: 'ok'; game: GameState }
  | { kind: 'notFound' }
  | { kind: 'newerVersion' }
  /** No connection, or the server failed: worth trying again, unlike the others. */
  | { kind: 'unreachable' };

export async function fetchSharedGame(id: string): Promise<FetchedGame> {
  let res: Response;
  try {
    res = await fetch(`${shareApiUrl()}/games/${encodeURIComponent(id)}`, { cache: 'no-store' });
  } catch {
    return { kind: 'unreachable' };
  }
  if (res.status === 404) return { kind: 'notFound' };
  if (!res.ok) return { kind: 'unreachable' };
  try {
    const { payload } = (await res.json()) as { payload: string };
    const decoded = await decodeGamePayload(payload);
    if (decoded.ok) return { kind: 'ok', game: reviveGameState(decoded.game) };
    // What the server holds and this build cannot read is, to the reader, a game
    // that is not there — except when it is newer, which an update fixes.
    return decoded.reason === 'newerVersion' ? { kind: 'newerVersion' } : { kind: 'notFound' };
  } catch {
    return { kind: 'unreachable' };
  }
}
