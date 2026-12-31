import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import * as schema from '../db/schema';
import { smtpSender, type Email } from '../email';
import { createSignIn } from '../signIn';
import type { LiveEvents } from '../liveEvents';
import { linkIn, pressed } from './signInLink';

const PUBLIC_URL = 'https://scorekeeper.example.com';
const SETTINGS = { PUBLIC_URL, AUTH_SECRET: 'a secret only for the tests, long enough' };
const GOOGLE = { GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'secret' };

const client = new PGlite();
const db = drizzle(client, { schema });
const inbox: Email[] = [];

const serverWith = (env: NodeJS.ProcessEnv) =>
  createApp(
    db,
    createSignIn(db, env, async (email) => void inbox.push(email)),
    async () => false,
    {} as LiveEvents,
    'a secret for tests',
  );
const server = serverWith(SETTINGS);

const post = (path: string, body: object, headers = {}) =>
  server.request(`${PUBLIC_URL}/api/auth${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: PUBLIC_URL, ...headers },
    body: JSON.stringify(body),
  });

const askForLink = (body: object = {}) =>
  post('/sign-in/magic-link', {
    email: 'ada@example.com',
    callbackURL: '/organize',
    errorCallbackURL: '/organize/failed',
    ...body,
  });

const press = (link: string) => server.request(pressed(link));

const cookieOf = (response: Response) => response.headers.get('Set-Cookie')!.split(';')[0]!;

const sessionOf = async (cookie: string) => {
  const response = await server.request(`${PUBLIC_URL}/api/auth/get-session`, {
    headers: { Cookie: cookie },
  });
  return response.json();
};

beforeAll(() =>
  migrate(db, { migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)) }),
);

beforeEach(async () => {
  inbox.length = 0;
  await db.delete(schema.rateLimits);
});

afterAll(() => client.close());

describe('the ways to sign in', () => {
  const methods = (env: NodeJS.ProcessEnv) => createSignIn(db, env).methods;
  const SMTP = { SMTP_HOST: 'smtp.example.com', SMTP_FROM: 'scorekeeper@example.com' };

  it('are the ones with settings', () => {
    expect(methods({ ...SETTINGS, ...SMTP })).toEqual({ google: false, email: true });
    expect(methods({ ...SETTINGS, ...GOOGLE })).toEqual({ google: true, email: false });
    expect(methods({ ...SETTINGS, ...SMTP, ...GOOGLE })).toEqual({ google: true, email: true });
  });

  it('are none without a public address or a secret', async () => {
    expect(methods({ ...SMTP, ...GOOGLE, PUBLIC_URL })).toEqual({ google: false, email: false });

    const response = await createApp(
      db,
      createSignIn(db, {}),
      async () => false,
      {} as LiveEvents,
      'a secret for tests',
    ).request('/api/auth/get-session');
    expect(response.status).toBe(404);
  });

  it('do not include email without an address to send from', () => {
    expect(smtpSender({ SMTP_HOST: 'smtp.example.com' })).toBeNull();
  });
});

describe('signing in with a link sent by email', () => {
  it('opens a session in an httpOnly cookie, until signing out', async () => {
    expect((await askForLink()).status).toBe(200);
    expect(inbox).toMatchObject([{ to: 'ada@example.com' }]);

    const opened = await press(linkIn(inbox[0]!));
    expect(opened.headers.get('Location')).toBe(`${PUBLIC_URL}/organize`);
    expect(opened.headers.get('Set-Cookie')).toMatch(/HttpOnly/i);
    expect(opened.headers.get('Set-Cookie')).toMatch(/Secure/i);

    const cookie = cookieOf(opened);
    expect(await sessionOf(cookie)).toMatchObject({ user: { email: 'ada@example.com' } });

    expect((await post('/sign-out', {}, { Cookie: cookie })).status).toBe(200);
    expect(await sessionOf(cookie)).toBeNull();
  });

  it('is not used by whatever only opens it', async () => {
    await askForLink();
    const link = linkIn(inbox[0]!);
    // All that is sent of it: a browser, a scanner or a preview keeps the rest to itself.
    const { origin, pathname, search } = new URL(link);
    expect(origin + pathname + search).toBe(`${PUBLIC_URL}/sign-in`);
    for (const method of ['GET', 'HEAD', 'GET', 'HEAD']) await server.request(link, { method });

    expect((await press(link)).headers.get('Set-Cookie')).toContain('session_token');
  });

  it('leads back to the page that asked for it', async () => {
    await askForLink({ callbackURL: '/organize/t1/games' });

    const opened = await press(linkIn(inbox[0]!));
    expect(opened.headers.get('Location')).toBe(`${PUBLIC_URL}/organize/t1/games`);
  });

  it('fails once it has expired', async () => {
    await askForLink();
    await db.update(schema.verifications).set({ expiresAt: new Date(Date.now() - 1000) });

    const late = await press(linkIn(inbox[0]!));
    expect(late.headers.get('Location')).toContain(`${PUBLIC_URL}/organize/failed`);
    expect(late.headers.get('Set-Cookie')).toBeNull();
  });

  it('works only once', async () => {
    await askForLink();
    await press(linkIn(inbox[0]!));

    const again = await press(linkIn(inbox[0]!));
    expect(again.headers.get('Location')).toContain(`${PUBLIC_URL}/organize/failed`);
    expect(again.headers.get('Set-Cookie')).toBeNull();
  });

  it('is not kept in the database as it was sent', async () => {
    await askForLink();
    const token = /token=(\w+)/.exec(linkIn(inbox[0]!))![1]!;

    const stored = JSON.stringify(await db.select().from(schema.verifications));
    expect(stored).not.toContain(token);
  });

  it('is written in the language of the app, or in English', async () => {
    await askForLink({ metadata: { language: 'ca' } });
    await askForLink({ metadata: { language: 'xx' } });

    expect(inbox.map((email) => email.subject)).toEqual([
      'Inicia la sessió a Ultimate Scorekeeper',
      'Sign in to Ultimate Scorekeeper',
    ]);
  });

  it('never leads to another site', async () => {
    expect((await askForLink({ callbackURL: 'https://evil.example' })).status).toBe(403);
    expect(inbox).toEqual([]);

    // Nor when the link itself is changed, which uses nothing.
    await askForLink();
    const link = linkIn(inbox[0]!);
    const changed = link.replace(/callbackURL=[^&]*/, 'callbackURL=https%3A%2F%2Fevil.example');
    expect(changed).not.toBe(link);
    expect((await press(changed)).status).toBe(403);
    expect((await press(link)).headers.get('Location')).toBe(`${PUBLIC_URL}/organize`);
  });

  it('cannot be asked for without end', async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await askForLink()).status);

    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    expect(inbox).toHaveLength(5);
  });
});

describe('the session', () => {
  const tournaments = async (app: typeof server, cookie?: string) =>
    (await app.request(`${PUBLIC_URL}/api/tournaments`, { headers: cookie ? { cookie } : {} }))
      .status;

  it('opens the rest of the API, until signing out', async () => {
    await askForLink();
    const cookie = cookieOf(await press(linkIn(inbox[0]!)));
    expect(await tournaments(server, cookie)).toBe(200);

    await post('/sign-out', {}, { Cookie: cookie });
    expect(await tournaments(server, cookie)).toBe(401);
  });

  it('opens nothing once it has expired', async () => {
    await askForLink();
    const cookie = cookieOf(await press(linkIn(inbox[0]!)));
    await db.update(schema.sessions).set({ expiresAt: new Date(Date.now() - 1000) });

    expect(await tournaments(server, cookie)).toBe(401);
  });

  it('is nobody’s where signing in is not set up', async () => {
    expect(await tournaments(serverWith({}))).toBe(401);
  });
});

describe('signing in with Google', () => {
  const askForGoogle = (app: typeof server) =>
    app.request(`${PUBLIC_URL}/api/auth/sign-in/social`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: PUBLIC_URL },
      body: JSON.stringify({ provider: 'google', callbackURL: '/organize' }),
    });

  it('goes to Google, which sends the organizer back to this server', async () => {
    const response = await askForGoogle(serverWith({ ...SETTINGS, ...GOOGLE }));

    const url = new URL(((await response.json()) as { url: string }).url);
    expect(url.host).toBe('accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe(`${PUBLIC_URL}/api/auth/callback/google`);
  });

  it('is refused without its keys', async () => {
    expect((await askForGoogle(server)).ok).toBe(false);
  });
});
