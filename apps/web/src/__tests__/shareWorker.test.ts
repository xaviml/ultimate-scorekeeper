import { beforeEach, describe, expect, it } from 'vitest';
import { handle, TTL_SECONDS, type Env } from '../../../../worker/src/handler';
import { createInitialState, defaultConfig } from '../state/gameReducer';
import { encodeGamePayload, MAX_PAYLOAD_CHARS } from '../state/sharePayload';

/** KV, in memory, remembering the expiry each key was written with. */
function memoryStore() {
  const data = new Map<string, string>();
  const ttl = new Map<string, number | undefined>();
  return {
    data,
    ttl,
    async get(key: string) {
      return data.get(key) ?? null;
    },
    async put(key: string, value: string, options?: { expirationTtl?: number }) {
      data.set(key, value);
      ttl.set(key, options?.expirationTtl);
    },
    async delete(key: string) {
      data.delete(key);
    },
  };
}

let store: ReturnType<typeof memoryStore>;
let allowWrites: boolean;
let env: Env;

beforeEach(() => {
  store = memoryStore();
  allowWrites = true;
  env = { GAMES: store, WRITES: { limit: async () => ({ success: allowWrites }) } };
});

const BASE = 'https://share.example.workers.dev';
const call = (method: string, path: string, init: { body?: string; token?: string } = {}) =>
  handle(
    new Request(`${BASE}${path}`, {
      method,
      body: init.body,
      headers: {
        'CF-Connecting-IP': '203.0.113.7',
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
    }),
    env,
  );

function game(scoreA = 15) {
  const state = createInitialState(structuredClone(defaultConfig));
  state.scores = { A: scoreA, B: 12 };
  return state;
}

async function created() {
  const res = await call('POST', '/games', { body: await encodeGamePayload(game()) });
  return (await res.json()) as { id: string; token: string };
}

describe('the share server', () => {
  it('stores a game under a short id and gives it back', async () => {
    const payload = await encodeGamePayload(game());
    const res = await call('POST', '/games', { body: payload });

    expect(res.status).toBe(201);
    const { id, token } = (await res.json()) as { id: string; token: string };
    expect(id).toMatch(/^[0-9A-Za-z]{10}$/);
    expect(token.length).toBeGreaterThan(30);

    const read = await call('GET', `/games/${id}`);
    expect(read.status).toBe(200);
    expect(((await read.json()) as { payload: string }).payload).toBe(payload);
  });

  it('keeps a hash of the edit token, never the token itself', async () => {
    const { id, token } = await created();
    const stored = store.data.get(`game:${id}`)!;
    expect(stored).not.toContain(token);
  });

  it('lets only the phone holding the token update or delete it', async () => {
    const { id, token } = await created();
    const newer = await encodeGamePayload(game(14));

    expect((await call('PUT', `/games/${id}`, { body: newer })).status).toBe(403);
    expect((await call('PUT', `/games/${id}`, { body: newer, token: 'nope' })).status).toBe(403);
    expect((await call('DELETE', `/games/${id}`, { token: 'nope' })).status).toBe(403);

    expect((await call('PUT', `/games/${id}`, { body: newer, token })).status).toBe(204);
    const read = await call('GET', `/games/${id}`);
    expect(((await read.json()) as { payload: string }).payload).toBe(newer);

    expect((await call('DELETE', `/games/${id}`, { token })).status).toBe(204);
    expect((await call('GET', `/games/${id}`)).status).toBe(404);
  });

  it('expires a game two years after its last update', async () => {
    const { id, token } = await created();
    expect(store.ttl.get(`game:${id}`)).toBe(TTL_SECONDS);
    store.ttl.clear();
    await call('PUT', `/games/${id}`, { body: await encodeGamePayload(game(14)), token });
    expect(store.ttl.get(`game:${id}`)).toBe(TTL_SECONDS);
  });

  it('says a game it does not have is not found', async () => {
    expect((await call('GET', '/games/AAAAAAAAAA')).status).toBe(404);
    expect((await call('GET', '/games/not-an-id')).status).toBe(404);
    expect((await call('GET', '/elsewhere')).status).toBe(404);
  });

  it('refuses anything that is not a game, and anything too large', async () => {
    expect((await call('POST', '/games', { body: 'hello' })).status).toBe(400);
    expect(
      (await call('POST', '/games', { body: `1.${'A'.repeat(MAX_PAYLOAD_CHARS)}` })).status,
    ).toBe(413);
    expect(store.data.size).toBe(0);
  });

  it('refuses writes past the per-IP limit, but still serves reads', async () => {
    const { id } = await created();
    allowWrites = false;

    expect((await call('POST', '/games', { body: await encodeGamePayload(game()) })).status).toBe(
      429,
    );
    expect((await call('GET', `/games/${id}`)).status).toBe(200);
  });

  it('answers the browser’s cross-site checks from any site', async () => {
    const res = await call('OPTIONS', '/games');
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
  });
});
