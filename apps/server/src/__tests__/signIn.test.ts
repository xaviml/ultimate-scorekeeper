import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { SignInCode } from '@scorekeeper/contracts';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import * as schema from '../db/schema';
import { smtpSender, type Email } from '../email';
import { MAX_BODY_BYTES } from '../protection';
import { CODES_PER_HOUR, createSignIn } from '../signIn';
import type { LiveEvents } from '../liveEvents';
import { codeIn, openLink, tokenIn } from './signInCode';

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

const ADA = 'ada@example.com';

const askForCode = (email = ADA, headers = {}) =>
  post('/email-otp/send-verification-otp', { email, type: 'sign-in' }, headers);

const enter = (otp: string, email = ADA) => post('/sign-in/email-otp', { email, otp });

/** A code that is not the one sent. */
const wrong = (code: string) => (code === '000000' ? '111111' : '000000');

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
  await db.delete(schema.requestCounts);
  await db.delete(schema.verifications);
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

describe('signing in with a code sent by email', () => {
  it('opens a session in an httpOnly cookie, until signing out', async () => {
    expect((await askForCode()).status).toBe(200);
    expect(inbox).toMatchObject([{ to: ADA }]);

    const entered = await enter(await codeIn(server, inbox[0]!));
    expect(entered.status).toBe(200);
    expect(entered.headers.get('Set-Cookie')).toMatch(/HttpOnly/i);
    expect(entered.headers.get('Set-Cookie')).toMatch(/Secure/i);

    const cookie = cookieOf(entered);
    expect(await sessionOf(cookie)).toMatchObject({ user: { email: ADA } });

    expect((await post('/sign-out', {}, { Cookie: cookie })).status).toBe(200);
    expect(await sessionOf(cookie)).toBeNull();
  });

  // As a request without a length does, which the limit reads before Better Auth.
  it('can be asked for in pieces, but not with a body of any size', async () => {
    const ask = (email: string) => {
      const body = new Blob([JSON.stringify({ email, type: 'sign-in' })]).stream();
      return server.request(`${PUBLIC_URL}/api/auth/email-otp/send-verification-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: PUBLIC_URL },
        body,
        duplex: 'half',
      } as RequestInit);
    };

    expect((await ask('ada@example.com')).status).toBe(200);
    expect((await ask('a'.repeat(MAX_BODY_BYTES))).status).toBe(413);
    expect(inbox).toMatchObject([{ to: 'ada@example.com' }]);
  });

  it('works only once', async () => {
    await askForCode();
    const code = await codeIn(server, inbox[0]!);
    await enter(code);

    const again = await enter(code);
    expect(again.status).toBe(400);
    expect(again.headers.get('Set-Cookie')).toBeNull();
  });

  it('works only for the address it was sent to', async () => {
    await askForCode();
    expect((await enter(await codeIn(server, inbox[0]!), 'bob@example.com')).status).toBe(400);
  });

  it('works until its time is up', async () => {
    await askForCode();
    const code = await codeIn(server, inbox[0]!);
    await db.update(schema.verifications).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await enter(code)).status).toBe(400);
  });

  it('is let go of after three mistakes', async () => {
    await askForCode();
    const code = await codeIn(server, inbox[0]!);
    for (let i = 0; i < 3; i++) expect((await enter(wrong(code))).status).toBe(400);

    expect((await enter(code)).status).toBe(403);
    expect((await enter(code)).status).toBe(400);
  });

  it('is replaced by the next one', async () => {
    await askForCode();
    await askForCode();
    const [first, second] = inbox as [Email, Email];
    expect((await openLink(server, tokenIn(first))).status).toBe(404);
    expect((await enter(await codeIn(server, second))).status).toBe(200);
  });

  it('is shown by the link of the email, however many times it is opened', async () => {
    await askForCode();
    const token = tokenIn(inbox[0]!);
    expect(inbox[0]!.html).toContain(`href="${PUBLIC_URL}/sign-in#${token}"`);

    const [first, second] = [await openLink(server, token), await openLink(server, token)];
    const { email, code } = (await first.json()) as SignInCode;
    expect(email).toBe(ADA);
    expect(code).toMatch(/^\d{6}$/);
    expect(await second.json()).toEqual({ email, code });
    expect(second.headers.get('Cache-Control')).toBe('no-store');
    // The email itself says nothing.
    expect(inbox[0]!.subject + inbox[0]!.text.replace(token, '')).not.toContain(code);

    expect((await enter(code)).status).toBe(200);
    expect((await openLink(server, token)).status).toBe(404);
  });

  it('is not shown by a link that is too old, or not one of ours', async () => {
    await askForCode();
    const token = tokenIn(inbox[0]!);
    const changed = token.slice(0, -1) + (token.endsWith('0') ? '1' : '0');
    for (const other of ['', 'made-up', token.slice(0, 40), changed])
      expect((await openLink(server, other)).status, other).toBe(404);
    expect((await openLink(serverWith({}), token)).status).toBe(404);

    await db.update(schema.verifications).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await openLink(server, token)).status).toBe(404);
  });

  it('cannot be read in the database', async () => {
    await askForCode();
    const code = await codeIn(server, inbox[0]!);

    const [stored] = await db.select().from(schema.verifications);
    expect(stored!.value).not.toContain(code);
    // Trying all the codes would undo a hash of it.
    const hash = createHash('sha256').update(code);
    expect(stored!.value).not.toContain(hash.copy().digest('base64url'));
    expect(stored!.value).not.toContain(hash.digest('hex'));
  });

  it('is written in the language of the app, or in English', async () => {
    await askForCode(ADA, { 'Accept-Language': 'ca' });
    await askForCode(ADA, { 'Accept-Language': 'es-ES,es;q=0.9' });
    await askForCode(ADA, { 'Accept-Language': 'fr' });

    expect(inbox.map((email) => email.subject)).toEqual([
      'Inicia la sessió a Ultimate Scorekeeper',
      'Inicia sesión en Ultimate Scorekeeper',
      'Sign in to Ultimate Scorekeeper',
    ]);
  });

  it('cannot be asked for without end by one visitor', async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await askForCode()).status);

    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    expect(inbox).toHaveLength(5);
  });

  it('cannot be asked for without end for one address, by however many visitors', async () => {
    const ask = async (email: string) => {
      await db.delete(schema.rateLimits);
      return (await askForCode(email)).status;
    };
    for (let i = 0; i < CODES_PER_HOUR; i++) expect(await ask(ADA)).toBe(200);
    expect(await ask('Ada@Example.com')).toBe(429);
    expect(await ask('bob@example.com')).toBe(200);

    // The last one sent still works.
    expect((await enter(await codeIn(server, inbox[CODES_PER_HOUR - 1]!))).status).toBe(200);
  });

  it('is only for signing in', async () => {
    await askForCode();
    await enter(await codeIn(server, inbox[0]!));
    inbox.length = 0;

    for (const type of ['forget-password', 'email-verification'])
      expect((await post('/email-otp/send-verification-otp', { email: ADA, type })).status).toBe(
        400,
      );
    for (const path of [
      '/email-otp/check-verification-otp',
      '/email-otp/verify-email',
      '/email-otp/request-password-reset',
      '/email-otp/reset-password',
      '/email-otp/request-email-change',
      '/email-otp/change-email',
      '/forget-password/email-otp',
    ])
      expect((await post(path, { email: ADA })).status, path).toBe(404);
    expect(inbox).toEqual([]);
  });
});

describe('the session', () => {
  const tournaments = async (app: typeof server, cookie?: string) =>
    (await app.request(`${PUBLIC_URL}/api/tournaments`, { headers: cookie ? { cookie } : {} }))
      .status;

  it('opens the rest of the API, until signing out', async () => {
    await askForCode();
    const cookie = cookieOf(await enter(await codeIn(server, inbox[0]!)));
    expect(await tournaments(server, cookie)).toBe(200);

    await post('/sign-out', {}, { Cookie: cookie });
    expect(await tournaments(server, cookie)).toBe(401);
  });

  it('opens nothing once it has expired', async () => {
    await askForCode();
    const cookie = cookieOf(await enter(await codeIn(server, inbox[0]!)));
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

  it('never leads to another site', async () => {
    const response = await serverWith({ ...SETTINGS, ...GOOGLE }).request(
      `${PUBLIC_URL}/api/auth/sign-in/social`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: PUBLIC_URL },
        body: JSON.stringify({ provider: 'google', callbackURL: 'https://evil.example' }),
      },
    );
    expect(response.status).toBe(403);
  });

  it('is refused without its keys', async () => {
    expect((await askForGoogle(server)).ok).toBe(false);
  });
});
