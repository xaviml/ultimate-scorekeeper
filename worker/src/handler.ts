/**
 * The share server: a Cloudflare Worker that keeps shared games in Workers KV, so a
 * report can be sent as a short link (`…/ultimate-scorekeeper/#/s/<id>`) instead of
 * a picture. The app is still static files on GitHub Pages; this is only where the
 * shared copies live. See README.md in this folder for setting it up.
 *
 *   POST   /games       body: payload            → 201 { id, token }
 *   PUT    /games/:id   body: payload + token    → 204   (the sharing phone only)
 *   GET    /games/:id                            → 200 { payload, updatedAt } | 404
 *   DELETE /games/:id   token                    → 204   (the sharing phone only)
 *
 * The payload is the app's own format (src/state/sharePayload.ts, bundled in from
 * there), and the server refuses anything that does not decode to a game.
 *
 * There is no API key: anything inside a web app is public. Each game instead gets
 * an **edit token** when it is created, returned once and kept only on the phone
 * that shared it; the store keeps a SHA-256 of it, never the token. Writes are
 * capped in size (MAX_PAYLOAD_CHARS) and in rate per IP (the WRITES binding, which
 * has to be generous — phones on mobile data and venue wifi share addresses). Every
 * game expires two years after its last update.
 */
import { decodeGamePayload, MAX_PAYLOAD_CHARS } from '../../apps/web/src/state/sharePayload';

/** The slice of the KV binding this Worker uses. */
export interface GameStore {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

/** The Workers rate-limiting binding. */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  GAMES: GameStore;
  WRITES: RateLimiter;
}

interface StoredGame {
  payload: string;
  tokenHash: string;
  createdAt: number;
  updatedAt: number;
}

/** Two years, renewed by every update. */
export const TTL_SECONDS = 2 * 365 * 24 * 60 * 60;

const ID_LENGTH = 10;
const ID_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const ID_PATTERN = new RegExp(`^[0-9A-Za-z]{${ID_LENGTH}}$`);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function empty(status: number): Response {
  return new Response(null, { status, headers: CORS });
}

const error = (status: number, code: string) => json({ error: code }, status);

/** Ten characters from 62, ~59 bits: not guessable, and short in a link. */
function newId(): string {
  let id = '';
  while (id.length < ID_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH * 2));
    for (const b of bytes) {
      // 248 = 62 * 4: skipping the rest keeps every character equally likely.
      if (b < 248 && id.length < ID_LENGTH) id += ID_ALPHABET[b % 62];
    }
  }
  return id;
}

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const keyOf = (id: string) => `game:${id}`;

/** The request body as a payload, or the response refusing it. */
async function readPayload(request: Request): Promise<string | Response> {
  const declared = Number(request.headers.get('Content-Length') ?? '0');
  if (declared > MAX_PAYLOAD_CHARS) return error(413, 'tooLarge');
  const payload = await request.text();
  if (payload.length > MAX_PAYLOAD_CHARS) return error(413, 'tooLarge');
  const decoded = await decodeGamePayload(payload);
  if (!decoded.ok) return error(400, decoded.reason);
  return payload;
}

async function readStored(env: Env, id: string): Promise<StoredGame | null> {
  const raw = await env.GAMES.get(keyOf(id));
  return raw ? (JSON.parse(raw) as StoredGame) : null;
}

/** Whether the request carries the token this game was created with. */
async function authorised(request: Request, stored: StoredGame): Promise<boolean> {
  const header = request.headers.get('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
  return token !== '' && (await sha256(token)) === stored.tokenHash;
}

export async function handle(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') return empty(204);

  const path = new URL(request.url).pathname.replace(/\/+$/, '');
  const match = /^\/games(?:\/([^/]+))?$/.exec(path);
  if (!match) return error(404, 'notFound');
  const id = match[1];
  if (id !== undefined && !ID_PATTERN.test(id)) return error(404, 'notFound');

  if (request.method === 'GET') {
    if (!id) return error(405, 'methodNotAllowed');
    const stored = await readStored(env, id);
    if (!stored) return error(404, 'notFound');
    return json({ payload: stored.payload, updatedAt: stored.updatedAt });
  }

  // Everything below writes, so it is what the per-IP limit is for.
  if (!['POST', 'PUT', 'DELETE'].includes(request.method)) return error(405, 'methodNotAllowed');
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (!(await env.WRITES.limit({ key: ip })).success) return error(429, 'tooManyRequests');

  if (request.method === 'POST') {
    if (id) return error(405, 'methodNotAllowed');
    const payload = await readPayload(request);
    if (payload instanceof Response) return payload;
    let newGameId = newId();
    // 59 bits make a clash all but impossible; checking costs one read.
    while (await env.GAMES.get(keyOf(newGameId))) newGameId = newId();
    const token = newToken();
    const now = Date.now();
    const stored: StoredGame = {
      payload,
      tokenHash: await sha256(token),
      createdAt: now,
      updatedAt: now,
    };
    await env.GAMES.put(keyOf(newGameId), JSON.stringify(stored), { expirationTtl: TTL_SECONDS });
    return json({ id: newGameId, token }, 201);
  }

  if (!id) return error(405, 'methodNotAllowed');
  const stored = await readStored(env, id);
  if (!stored) return error(404, 'notFound');
  if (!(await authorised(request, stored))) return error(403, 'forbidden');

  if (request.method === 'DELETE') {
    await env.GAMES.delete(keyOf(id));
    return empty(204);
  }

  const payload = await readPayload(request);
  if (payload instanceof Response) return payload;
  await env.GAMES.put(keyOf(id), JSON.stringify({ ...stored, payload, updatedAt: Date.now() }), {
    expirationTtl: TTL_SECONDS,
  });
  return empty(204);
}
