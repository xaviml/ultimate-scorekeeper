import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { accountRemovalSchema, type Tournament } from '@scorekeeper/contracts';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import * as schema from '../db/schema';
import type { Email } from '../email';
import type { LiveEvents } from '../liveEvents';
import { createSignIn } from '../signIn';
import { codeIn } from './signInCode';

const PUBLIC_URL = 'https://scorekeeper.example.com';
const ADA = 'ada@example.com';
const BOB = 'bob@example.com';

const client = new PGlite();
const db = drizzle(client, { schema });
const inbox: Email[] = [];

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

const ask = (cookie: string, method: string, path: string, body?: object) =>
  server.request(`${PUBLIC_URL}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Origin: PUBLIC_URL, Cookie: cookie },
    body: body && JSON.stringify(body),
  });

const askForCode = async (email: string) => {
  await db.delete(schema.rateLimits);
  await db.delete(schema.requestCounts);
  await ask('', 'POST', '/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
};

/** Signs in on one more device, and gives its cookie. */
const signIn = async (email: string) => {
  await askForCode(email);
  const otp = await codeIn(server, inbox.at(-1)!);
  const opened = await ask('', 'POST', '/auth/sign-in/email-otp', { email, otp });
  return opened.headers.get('Set-Cookie')!.split(';')[0]!;
};

const create = async (cookie: string, name: string) => {
  const details = { name, startsOn: '2027-04-10', endsOn: '2027-04-11', venue: null };
  return (await (await ask(cookie, 'POST', '/tournaments', details)).json()) as Tournament;
};

const invite = (cookie: string, tournament: string, email: string) =>
  ask(cookie, 'POST', `/tournaments/${tournament}/invitations`, { email, language: 'en' });

const acceptAll = async (cookie: string) => {
  const waiting = (await (await ask(cookie, 'GET', '/invitations')).json()) as { id: string }[];
  for (const { id } of waiting) await ask(cookie, 'POST', `/invitations/${id}/accept`);
};

const remove = async (cookie: string) =>
  accountRemovalSchema.parse(await (await ask(cookie, 'DELETE', '/account')).json());

const statusOf = async (cookie: string) => (await ask(cookie, 'GET', '/tournaments')).status;
const emails = async () => (await db.select().from(schema.users)).map(({ email }) => email).sort();

let ada: string;
let bob: string;

beforeAll(() =>
  migrate(db, { migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)) }),
);

beforeEach(async () => {
  await db.delete(schema.tournaments);
  await db.delete(schema.users);
  await db.delete(schema.verifications);
  ada = await signIn(ADA);
  bob = await signIn(BOB);
});

afterAll(() => client.close());

describe('deleting one’s account', () => {
  it('takes everything that was stored about them, and nobody else', async () => {
    const [user] = await db.select().from(schema.users).where(eq(schema.users.email, ADA));
    await db
      .insert(schema.accounts)
      .values({ userId: user!.id, providerId: 'google', accountId: '1' });

    expect(await remove(ada)).toEqual({ ok: true });
    expect(await emails()).toEqual([BOB]);
    expect(await db.select().from(schema.accounts)).toEqual([]);
    expect(await db.select().from(schema.sessions)).toHaveLength(1);
    expect(await statusOf(bob)).toBe(200);
  });

  it('closes their sessions on every device', async () => {
    const phone = await signIn(ADA);
    expect(await statusOf(phone)).toBe(200);

    await remove(ada);
    expect(await statusOf(ada)).toBe(401);
    expect(await statusOf(phone)).toBe(401);
    // The cookie left in the browser opens nothing, and goes when the app asks who it is.
    const session = await ask(ada, 'GET', '/auth/get-session');
    expect(await session.json()).toBeNull();
    expect(session.headers.get('Set-Cookie')).toMatch(/session_token=;.*Max-Age=0/i);
  });

  it('is only for whoever is signed in', async () => {
    expect((await ask('', 'DELETE', '/account')).status).toBe(401);
    expect(await emails()).toEqual([ADA, BOB]);
  });

  it('leaves the tournaments with other organizers to them', async () => {
    const { id } = await create(ada, 'Cup');
    await invite(ada, id, BOB);
    await invite(ada, id, 'eve@example.com');
    await acceptAll(bob);

    expect(await remove(ada)).toEqual({ ok: true });
    const staff = await ask(bob, 'GET', `/tournaments/${id}/organizers`);
    expect(await staff.json()).toMatchObject({
      organizers: [{ email: BOB }],
      invitations: [{ email: 'eve@example.com' }],
    });
  });

  it('is refused while nobody else organizes one of theirs, and says which', async () => {
    const shared = await create(ada, 'Shared');
    await invite(ada, shared.id, BOB);
    await acceptAll(bob);
    const winter = await create(ada, 'Winter Cup');
    const autumn = await create(ada, 'Autumn Cup');
    // An invitation is nobody until it is accepted.
    await invite(ada, autumn.id, BOB);

    expect(await remove(ada)).toEqual({
      ok: false,
      tournaments: [
        { id: autumn.id, name: 'Autumn Cup' },
        { id: winter.id, name: 'Winter Cup' },
      ],
    });
    expect(await emails()).toEqual([ADA, BOB]);
    expect(await statusOf(ada)).toBe(200);

    await acceptAll(bob);
    await ask(ada, 'DELETE', `/tournaments/${winter.id}`);
    expect(await remove(ada)).toEqual({ ok: true });
  });

  it('takes the invitations and the code to sign in sent to their address', async () => {
    const { id } = await create(bob, 'Cup');
    await invite(bob, id, ADA);
    await invite(bob, id, 'ada@example.com.au');
    await askForCode('Ada@Example.com');
    await askForCode('nada@example.com');

    expect(await remove(ada)).toEqual({ ok: true });
    expect(await db.select().from(schema.tournamentInvitations)).toMatchObject([
      { email: 'ada@example.com.au' },
    ]);
    expect(await db.select().from(schema.verifications)).toMatchObject([
      { identifier: 'sign-in-otp-nada@example.com' },
    ]);
  });

  it('lets them start again from nothing', async () => {
    await remove(ada);
    const again = await signIn(ADA);
    expect(await (await ask(again, 'GET', '/tournaments')).json()).toEqual([]);
  });
});
