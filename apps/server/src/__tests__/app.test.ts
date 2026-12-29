import { healthSchema, signInMethodsSchema } from '@scorekeeper/contracts';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import type { Database } from '../db/connect';
import type { LiveEvents } from '../liveEvents';

const signIn = {
  methods: { google: false, email: true },
  handler: () => new Response('auth'),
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
