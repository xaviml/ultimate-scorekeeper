import { healthSchema, signInMethodsSchema } from '@scorekeeper/contracts';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import type { Database } from '../db/connect';
import type { LiveEvents } from '../liveEvents';
import { MAX_BODY_BYTES } from '../protection';
import { SECURITY_HEADERS } from './securityHeaders';

const signIn = {
  methods: { google: false, email: true },
  // Better Auth reads the raw request too.
  handler: async (request: Request) => new Response(await request.text()),
  codeOf: async () => null,
  organizerOf: async () => null,
};
// None of these routes reads the database.
const app = createApp(
  {} as Database,
  signIn,
  async () => false,
  {} as LiveEvents,
  'a secret for tests',
);

describe('GET /health', () => {
  it('answers what the contract says', async () => {
    const response = await app.request('/health');

    expect(response.status).toBe(200);
    expect(healthSchema.parse(await response.json())).toEqual({ status: 'ok' });
  });
});

describe('GET /api/sign-in-methods', () => {
  it('says how organizers can sign in', async () => {
    const response = await app.request('/api/sign-in-methods');

    expect(signInMethodsSchema.parse(await response.json())).toEqual(signIn.methods);
  });
});

/** A body sent in pieces, which says nowhere how long it is. */
const inPieces = (body: string) =>
  new Blob([body]).stream().pipeThrough(new TransformStream<Uint8Array, Uint8Array>());

describe('a request body', () => {
  const ways: [string, (body: string) => RequestInit][] = [
    ['with its length', (body) => ({ body, headers: { 'Content-Length': `${body.length}` } })],
    ['in pieces', (body) => ({ body: inPieces(body), duplex: 'half' }) as RequestInit],
  ];

  it.each(ways)('is refused when it is too large, whatever it is for (%s)', async (_, init) => {
    const tooLarge = 'a'.repeat(MAX_BODY_BYTES + 1);
    for (const path of ['/auth/sign-in/magic-link', '/tournaments', '/public/links/x', '/nothing'])
      expect((await app.request(`/api${path}`, { method: 'POST', ...init(tooLarge) })).status).toBe(
        413,
      );
  });

  it.each(ways)('arrives whole up to the limit (%s)', async (_, init) => {
    const largest = 'a'.repeat(MAX_BODY_BYTES);
    const response = await app.request('/api/auth/x', { method: 'POST', ...init(largest) });

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(largest);
  });
});

describe('the security headers', () => {
  it.each([
    ['an answer', '/api/sign-in-methods', {}, 200],
    ['a page that is not there', '/api/nothing', {}, 404],
    [
      'a refusal',
      '/api/auth/x',
      {
        method: 'POST',
        body: 'a'.repeat(MAX_BODY_BYTES + 1),
        headers: { 'Content-Length': `${MAX_BODY_BYTES + 1}` },
      },
      413,
    ],
    // It reads the database, and there is none here.
    ['an error', '/api/public/tournaments/cup', {}, 500],
  ])('are on %s', async (_, path, init, status) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await app.request(path, init);
    log.mockRestore();

    expect(response.status).toBe(status);
    expect(Object.fromEntries(response.headers)).toMatchObject(SECURITY_HEADERS);
  });
});
