import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import * as schema from '../db/schema';
import type { Email } from '../email';
import type { LiveEvents } from '../liveEvents';
import { INVITATIONS_PER_HOUR } from '../organizers';
import { withinLimit } from '../rateLimit';
import { createSignIn } from '../signIn';
import { codeIn } from './signInCode';

const PUBLIC_URL = 'https://scorekeeper.example.com';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const client = new PGlite();
const db = drizzle(client, { schema });
const inbox: Email[] = [];

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

beforeAll(() =>
  migrate(db, { migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)) }),
);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-04-10T09:00:00Z') });
  await db.delete(schema.rateLimits);
  await db.delete(schema.requestCounts);
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(() => client.close());

describe('the limit of invitations, with the real sign-in', () => {
  const server = createApp(
    db,
    createSignIn(
      db,
      { PUBLIC_URL, AUTH_SECRET: 'a secret only for the tests, long enough' },
      async (email) => void inbox.push(email),
    ),
    async () => true,
    {} as LiveEvents,
    'a secret for tests',
  );

  const post = (path: string, body: object, cookie = '') =>
    server.request(`${PUBLIC_URL}/api${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: PUBLIC_URL, Cookie: cookie },
      body: JSON.stringify(body),
    });

  /** What the app asks whenever it opens, signed in or not. */
  const askForSession = () => server.request(`${PUBLIC_URL}/api/auth/get-session`);

  it('lasts the hour, whatever sign-in clears away meanwhile', async () => {
    const email = 'ada@example.com';
    await post('/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
    const otp = await codeIn(server, inbox[0]!);
    const opened = await post('/auth/sign-in/email-otp', { email, otp });
    const cookie = opened.headers.get('Set-Cookie')!.split(';')[0]!;
    const created = await post(
      '/tournaments',
      { name: 'Cup', startsOn: '2027-04-10', endsOn: '2027-04-11', venue: null },
      cookie,
    );
    const { id } = (await created.json()) as { id: string };
    const invite = async (name: string) =>
      (
        await post(
          `/tournaments/${id}/invitations`,
          { email: `${name}@example.com`, language: 'en' },
          cookie,
        )
      ).status;

    for (let i = 0; i < INVITATIONS_PER_HOUR; i++) expect(await invite(`someone${i}`)).toBe(200);
    expect(await invite('bob')).toBe(429);
    await askForSession();

    later(2 * MINUTE);
    const signInKeys = async () =>
      (await db.select().from(schema.rateLimits)).map(({ key }) => key);
    expect(await signInKeys()).toHaveLength(3);
    await askForSession();
    // Better Auth's limiter is on, and has just deleted the rows it takes for old ones.
    expect(await signInKeys()).toEqual([expect.stringContaining('/get-session')]);
    expect(await invite('bob')).toBe(429);

    later(HOUR - 2 * MINUTE - 1);
    await askForSession();
    expect(await invite('bob')).toBe(429);

    later(1);
    expect(await invite('bob')).toBe(200);
  });
});

describe('a count', () => {
  const stored = async () =>
    (await db.select().from(schema.requestCounts)).map(({ key }) => key).sort();

  it('starts again when its window ends, and not before', async () => {
    expect(await withinLimit(db, 'a', 1, MINUTE)).toBe(true);
    later(MINUTE - 1);
    expect(await withinLimit(db, 'a', 1, MINUTE)).toBe(false);
    later(1);
    expect(await withinLimit(db, 'a', 1, MINUTE)).toBe(true);
    // The new window is as long as the first.
    later(MINUTE - 1);
    expect(await withinLimit(db, 'a', 1, MINUTE)).toBe(false);
  });

  it('is deleted once its window has ended, when another one starts', async () => {
    await withinLimit(db, 'links:203.0.113.1', 1, MINUTE);
    await withinLimit(db, 'links:203.0.113.2', 1, MINUTE);
    await withinLimit(db, 'invitations:ada', 1, HOUR);

    later(MINUTE - 1);
    await withinLimit(db, 'links:203.0.113.3', 1, MINUTE);
    expect(await stored()).toHaveLength(4);

    later(1);
    await withinLimit(db, 'links:203.0.113.4', 1, MINUTE);
    expect(await stored()).toEqual(['invitations:ada', 'links:203.0.113.3', 'links:203.0.113.4']);
    expect(await withinLimit(db, 'invitations:ada', 1, HOUR)).toBe(false);
  });
});
