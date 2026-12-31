import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import {
  invitationSentSchema,
  receivedInvitationSchema,
  tournamentStaffSchema,
} from '@scorekeeper/contracts';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import * as schema from '../db/schema';
import type { Email } from '../email';
import { invitationSender } from '../invitationEmail';
import { INVITATIONS_PER_HOUR } from '../organizers';
import type { LiveEvents } from '../liveEvents';

const client = new PGlite();
const db = drizzle(client, { schema });

const ADA = 'aaaaaaaa-0000-4000-8000-000000000001';
const BOB = 'bbbbbbbb-0000-4000-8000-000000000002';
const EVE = 'eeeeeeee-0000-4000-8000-000000000003';
const NOTHING = 'cccccccc-0000-4000-8000-000000000004';

const inbox: Email[] = [];
let smtpDown = false;

const server = createApp(
  db,
  {
    methods: { google: false, email: true },
    handler: () => new Response(null, { status: 404 }),
    codeOf: async () => null,
    organizerOf: async (request) => {
      const id = request.headers.get('X-Test-Organizer');
      return id ? { id } : null;
    },
  },
  invitationSender({ PUBLIC_URL: 'https://scorekeeper.example.com' }, async (email) => {
    if (smtpDown) throw new Error('SMTP is down');
    inbox.push(email);
  }),
  {} as LiveEvents,
  'a secret for tests',
);

const ask = (who: string | null, method: string, path: string, body?: unknown) =>
  server.request(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(who && { 'X-Test-Organizer': who }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const SPRING = { name: 'Spring Cup', startsOn: '2027-04-10', endsOn: '2027-04-11', venue: null };

let id: string;

const invite = (who: string, email: string, language = 'en', tournament = id) =>
  ask(who, 'POST', `/tournaments/${tournament}/invitations`, { email, language });

const staff = async (who = ADA) =>
  tournamentStaffSchema.parse(
    await (await ask(who, 'GET', `/tournaments/${id}/organizers`)).json(),
  );

const received = async (who: string) =>
  receivedInvitationSchema.array().parse(await (await ask(who, 'GET', '/invitations')).json());

const accept = (who: string, invitation: string) =>
  ask(who, 'POST', `/invitations/${invitation}/accept`);

const tournamentsOf = async (who: string) =>
  (await (await ask(who, 'GET', '/tournaments')).json()) as { id: string }[];

/** Invites Bob, who accepts. */
const addBob = async () => {
  await invite(ADA, 'bob@example.com');
  await accept(BOB, (await received(BOB))[0]!.id);
};

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)),
  });
  await db.insert(schema.users).values([
    { id: ADA, name: 'Ada', email: 'ada@example.com', emailVerified: true },
    { id: BOB, name: '', email: 'bob@example.com', emailVerified: true },
    { id: EVE, name: '', email: 'eve@example.com', emailVerified: true },
  ]);
});

beforeEach(async () => {
  inbox.length = 0;
  smtpDown = false;
  await db.delete(schema.tournaments);
  await db.delete(schema.requestCounts);
  const created = await ask(ADA, 'POST', '/tournaments', SPRING);
  id = ((await created.json()) as { id: string }).id;
});

afterAll(() => client.close());

describe('inviting', () => {
  it('emails a link to the organizers’ page and leaves the invitation pending', async () => {
    const response = await invite(ADA, ' Bob@Example.com ');

    expect(invitationSentSchema.parse(await response.json())).toMatchObject({
      emailSent: true,
      organizers: [{ id: ADA, email: 'ada@example.com', you: true }],
      invitations: [{ email: 'bob@example.com' }],
    });
    expect(inbox).toMatchObject([{ to: 'bob@example.com' }]);
    expect(inbox[0]!.text).toContain('https://scorekeeper.example.com/organize');
    expect(inbox[0]!.text).toContain('ada@example.com invites you');
    expect(inbox[0]!.text).toContain('“Spring Cup”');
    expect(await tournamentsOf(BOB)).toEqual([]);
  });

  it.each([
    ['es', 'Invitación para organizar un torneo'],
    ['ca', 'Invitació per organitzar un torneig'],
  ])('writes the email in the app’s language (%s)', async (language, subject) => {
    await invite(ADA, 'bob@example.com', language);
    expect(inbox[0]!.subject).toBe(subject);
  });

  it('does not let a tournament’s name write HTML in the email', async () => {
    await ask(ADA, 'PUT', `/tournaments/${id}`, { ...SPRING, name: '<a href="x">Cup</a>' });
    await invite(ADA, 'bob@example.com');
    expect(inbox[0]!.html).not.toContain('<a href="x">');
  });

  it('again sends the email again, with a single invitation', async () => {
    await invite(ADA, 'bob@example.com');
    await invite(ADA, 'bob@example.com');

    expect(inbox).toHaveLength(2);
    expect((await staff()).invitations).toHaveLength(1);
  });

  it('stays pending when the email cannot be sent, and says so', async () => {
    smtpDown = true;
    const response = await invite(ADA, 'bob@example.com');

    expect(await response.json()).toMatchObject({ emailSent: false });
    expect(await received(BOB)).toHaveLength(1);
  });

  it('is refused for someone who already organizes the tournament', async () => {
    expect((await invite(ADA, 'ADA@example.com')).status).toBe(409);
    expect(inbox).toEqual([]);
  });

  it.each(['', 'bob', `${'x'.repeat(250)}@example.com`])('is refused for “%s”', async (email) => {
    expect((await invite(ADA, email)).status).toBe(400);
  });

  it('cannot go on without end', async () => {
    for (let i = 0; i < INVITATIONS_PER_HOUR; i++)
      expect((await invite(ADA, `someone${i}@example.com`)).status).toBe(200);

    expect((await invite(ADA, 'bob@example.com')).status).toBe(429);
    expect(inbox).toHaveLength(INVITATIONS_PER_HOUR);
    expect(await received(BOB)).toEqual([]);

    await db.update(schema.requestCounts).set({ expiresAt: new Date() });
    expect((await invite(ADA, 'bob@example.com')).status).toBe(200);
  });
});

describe('an invitation', () => {
  beforeEach(async () => {
    await invite(ADA, 'bob@example.com');
  });

  it('is only for whoever signs in with its email', async () => {
    const [invitation] = await received(BOB);
    expect(invitation!.tournament).toEqual(SPRING);

    expect(await received(EVE)).toEqual([]);
    expect((await accept(EVE, invitation!.id)).status).toBe(404);
    expect(await tournamentsOf(EVE)).toEqual([]);
    expect(await received(BOB)).toHaveLength(1);
  });

  it('is nobody’s until their email is verified', async () => {
    const bob = eq(schema.users.id, BOB);
    await db.update(schema.users).set({ emailVerified: false }).where(bob);
    expect(await received(BOB)).toEqual([]);
    await db.update(schema.users).set({ emailVerified: true }).where(bob);
  });

  it('once accepted, gives the same permissions as any organizer’s', async () => {
    const [invitation] = await received(BOB);
    expect((await accept(BOB, invitation!.id)).status).toBe(200);

    expect(await tournamentsOf(BOB)).toMatchObject([{ id }]);
    expect(await received(BOB)).toEqual([]);
    expect((await staff(BOB)).invitations).toEqual([]);
    expect((await ask(BOB, 'PUT', `/tournaments/${id}`, SPRING)).status).toBe(200);
    expect((await invite(BOB, 'eve@example.com')).status).toBe(200);
    expect((await ask(BOB, 'DELETE', `/tournaments/${id}/organizers/${ADA}`)).status).toBe(200);
    expect(await tournamentsOf(ADA)).toEqual([]);
  });

  it('can be cancelled, and then cannot be accepted', async () => {
    const [invitation] = await received(BOB);
    const path = `/tournaments/${id}/invitations/${invitation!.id}`;

    expect(await (await ask(ADA, 'DELETE', path)).json()).toMatchObject({ invitations: [] });
    expect((await accept(BOB, invitation!.id)).status).toBe(404);
    expect((await ask(ADA, 'DELETE', path)).status).toBe(404);
  });

  it('cannot be cancelled from another tournament', async () => {
    const [invitation] = await received(BOB);
    const created = await ask(EVE, 'POST', '/tournaments', SPRING);
    const other = ((await created.json()) as { id: string }).id;

    const path = `/tournaments/${other}/invitations/${invitation!.id}`;
    expect((await ask(EVE, 'DELETE', path)).status).toBe(404);
    expect(await received(BOB)).toHaveLength(1);
  });
});

describe('removing an organizer', () => {
  beforeEach(addBob);

  const remove = (who: string, userId: string) =>
    ask(who, 'DELETE', `/tournaments/${id}/organizers/${userId}`);

  it('takes the tournament away from them', async () => {
    expect(await (await remove(ADA, BOB)).json()).toMatchObject({ organizers: [{ id: ADA }] });
    expect(await tournamentsOf(BOB)).toEqual([]);
    expect((await ask(BOB, 'GET', `/tournaments/${id}`)).status).toBe(404);
  });

  it('never leaves the tournament without any', async () => {
    expect((await remove(ADA, ADA)).status).toBe(409);

    const both = await Promise.all([remove(ADA, BOB), remove(BOB, ADA)]);
    expect(both.map((response) => response.status).sort()).toEqual([200, 404]);
    expect(await db.select().from(schema.tournamentOrganizers)).toHaveLength(1);
  });

  it.each([EVE, NOTHING, 'not-an-id'])('answers 404 for %s, who is not one', async (userId) => {
    expect((await remove(ADA, userId)).status).toBe(404);
    expect((await staff()).organizers).toHaveLength(2);
  });
});

describe('someone who does not organize the tournament', () => {
  it.each([
    ['GET', 'organizers', undefined],
    ['POST', 'invitations', { email: 'eve@example.com', language: 'en' }],
    ['DELETE', `invitations/${NOTHING}`, undefined],
    ['DELETE', `organizers/${ADA}`, undefined],
  ])('gets nothing from %s %s', async (method, path, body) => {
    expect((await ask(EVE, method, `/tournaments/${id}/${path}`, body)).status).toBe(404);
    expect((await ask(null, method, `/tournaments/${id}/${path}`, body)).status).toBe(401);
    expect(inbox).toEqual([]);
  });

  it('is asked to sign in for their invitations', async () => {
    expect((await ask(null, 'GET', '/invitations')).status).toBe(401);
    expect((await accept(null as never, NOTHING)).status).toBe(401);
  });
});
