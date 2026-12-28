import type {
  ReceivedInvitation,
  SignInMethods,
  Tournament,
  TournamentTeam,
} from '@scorekeeper/contracts';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const EMAIL = 'ada@example.com';

/** Our server, as far as signing in goes. */
const server = {
  methods: { google: true, email: true } as SignInMethods,
  offline: false,
  signedIn: false,
  linkStatus: 200,
  tournaments: [] as Tournament[],
  team: { organizers: [], invitations: [] } as TournamentTeam,
  received: [] as ReceivedInvitation[],
  /** What inviting answers, and whether its email leaves. */
  inviteStatus: 200,
  emailSent: true,
  requests: [] as { path: string; body: unknown }[],
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

async function answer(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const path = new URL(String(input), location.origin).pathname;
  server.requests.push({ path, body: init?.body && JSON.parse(String(init.body)) });
  if (server.offline) throw new TypeError('Failed to fetch');
  switch (path) {
    case '/api/sign-in-methods':
      return json(server.methods);
    case '/api/auth/get-session':
      return json(
        server.signedIn ? { session: { id: 's' }, user: { id: 'u', email: EMAIL } } : null,
      );
    case '/api/auth/sign-in/magic-link':
      return json({ status: true }, server.linkStatus);
    case '/api/auth/sign-in/social':
      return json({ redirect: false });
    case '/api/auth/sign-out':
      server.signedIn = false;
      return json({ success: true });
  }
  const [, , root, id, part, partId] = path.split('/');
  if (root === 'invitations') return answerInvitations(id);
  if (root !== 'tournaments') return json(null, 404);
  return part ? answerTeam(part, partId, init) : answerTournaments(id, init);
}

/** Accepting adds the tournament, as `t2`. */
function answerInvitations(id: string | undefined): Response {
  if (!server.signedIn) return json(null, 401);
  if (!id) return json(server.received);
  const invitation = server.received.find((each) => each.id === id);
  server.received = server.received.filter((each) => each !== invitation);
  if (!invitation) return json(null, 404);
  const accepted = { ...invitation.tournament, id: 't2', slug: 'slug' };
  server.tournaments.push(accepted);
  return json(accepted);
}

function answerTeam(part: string, partId: string | undefined, init?: RequestInit): Response {
  if (!server.signedIn) return json(null, 401);
  const { team } = server;
  if (init?.method === 'POST') {
    if (server.inviteStatus !== 200) return json(null, server.inviteStatus);
    team.invitations.push({ id: 'i1', email: JSON.parse(String(init.body)).email });
    return json({ ...team, emailSent: server.emailSent });
  }
  if (init?.method === 'DELETE') {
    if (part === 'invitations')
      team.invitations = team.invitations.filter((each) => each.id !== partId);
    else team.organizers = team.organizers.filter((each) => each.id !== partId);
  }
  return json(team);
}

function answerTournaments(id: string | undefined, init?: RequestInit): Response {
  if (!server.signedIn) return json(null, 401);
  const body = init?.body && JSON.parse(String(init.body));
  if (init?.method === 'POST') {
    const created = { ...body, id: `t${server.tournaments.length + 1}`, slug: 'slug' };
    server.tournaments.push(created);
    return json(created, 201);
  }
  if (!id) return json(server.tournaments);
  const found = server.tournaments.find((tournament) => tournament.id === id);
  if (!found) return json(null, 404);
  return json(Object.assign(found, body));
}

const lastRequest = () => server.requests[server.requests.length - 1];

/** Loads the app anew: Better Auth's client keeps the session, and the `fetch` it found. */
async function openApp(path = '/') {
  vi.resetModules();
  const { default: App } = await import('../App');
  const { I18nProvider } = await import('../i18n');
  const { GameProvider } = await import('../state/GameContext');
  history.replaceState(null, '', path);
  render(
    <I18nProvider>
      <GameProvider>
        <App />
      </GameProvider>
    </I18nProvider>,
  );
}

const button = (name: string) => screen.queryByRole('button', { name });
const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Menu' }));

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  Object.assign(server, {
    methods: { google: true, email: true },
    offline: false,
    signedIn: false,
    linkStatus: 200,
    tournaments: [],
    team: { organizers: [], invitations: [] },
    received: [],
    inviteStatus: 200,
    emailSent: true,
    requests: [],
  });
  vi.stubGlobal('fetch', vi.fn(answer));
  vi.stubEnv('VITE_TOURNAMENTS', 'true');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('until tournament mode is ready', () => {
  beforeEach(() => vi.stubEnv('VITE_TOURNAMENTS', ''));

  it('a tournament’s address leads nowhere either', async () => {
    await openApp('/organize/t1');
    expect(location.pathname).toBe('/');
    expect(server.requests).toEqual([]);
  });

  it('nothing leads to the page, nor does its address', async () => {
    await openApp('/organize');
    expect(location.pathname).toBe('/');

    openMenu();
    expect(button('Organize a tournament')).toBeNull();
  });
});

describe('the organizers’ page', () => {
  it('is reached from the menu, and only it talks to the server', async () => {
    await openApp();
    openMenu();
    expect(server.requests).toEqual([]);

    fireEvent.click(button('Organize a tournament')!);
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(location.pathname).toBe('/organize');
  });

  it('sends a link, in the language of the app', async () => {
    await openApp('/organize');
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: EMAIL } });
    fireEvent.click(button('Email me a link')!);

    expect(await screen.findByText(new RegExp(`Open the link sent to ${EMAIL}`))).toBeVisible();
    expect(lastRequest()).toEqual({
      path: '/api/auth/sign-in/magic-link',
      body: {
        email: EMAIL,
        metadata: { language: 'en' },
        callbackURL: '/organize',
        errorCallbackURL: '/organize/failed',
      },
    });
  });

  it('offers only the email link without Google', async () => {
    server.methods = { google: false, email: true };
    await openApp('/organize');

    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(button('Continue with Google')).toBeNull();
  });

  it('goes to Google', async () => {
    await openApp('/organize');
    fireEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }));

    await waitFor(() =>
      expect(lastRequest()).toMatchObject({
        path: '/api/auth/sign-in/social',
        body: { provider: 'google', callbackURL: '/organize' },
      }),
    );
  });

  it('says so when the server has no way to sign in', async () => {
    server.methods = { google: false, email: false };
    await openApp('/organize');

    expect(await screen.findByText(/not set up on this server/)).toBeInTheDocument();
  });

  it('says so when a link did not work', async () => {
    await openApp('/organize/failed');

    expect(await screen.findByRole('alert')).toHaveTextContent('ask for a new one');
  });

  it('asks to wait after too many attempts', async () => {
    server.linkStatus = 429;
    await openApp('/organize');
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: EMAIL } });
    fireEvent.click(button('Email me a link')!);

    expect(await screen.findByRole('alert')).toHaveTextContent('Wait a minute');
  });

  it('can be tried again when the connection drops halfway', async () => {
    await openApp('/organize');
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: EMAIL } });
    server.offline = true;
    fireEvent.click(button('Email me a link')!);

    expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
    expect(button('Email me a link')).toBeEnabled();
  });

  it('shows who is signed in, and signs out', async () => {
    server.signedIn = true;
    await openApp('/organize');
    expect(await screen.findByText(`Signed in as ${EMAIL}`)).toBeInTheDocument();

    fireEvent.click(button('Sign out')!);
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
  });

  it('can be tried again when the server does not answer', async () => {
    server.offline = true;
    await openApp('/organize');
    const retry = await screen.findByRole('button', { name: 'Try again' });

    server.offline = false;
    fireEvent.click(retry);
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
  });
});

describe('an organizer’s tournaments', () => {
  const SPRING: Tournament = {
    id: 't1',
    slug: 'spring-cup',
    name: 'Spring Cup',
    startsOn: '2027-04-10',
    endsOn: '2027-04-11',
    venue: 'Riverside',
  };

  const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const row = () => screen.findByRole('button', { name: /^Spring Cup/ });
  const press = async (name: string) =>
    fireEvent.click(await screen.findByRole('button', { name }));

  beforeEach(() => {
    server.signedIn = true;
    server.tournaments = [{ ...SPRING }];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    [new Date(2027, 3, 9, 23, 59), 'In preparation'],
    [new Date(2027, 3, 10, 0, 0), 'In progress'],
    [new Date(2027, 3, 11, 23, 59), 'In progress'],
    [new Date(2027, 3, 12, 0, 0), 'Finished'],
  ])('are listed with their status, at %s', async (now, status) => {
    vi.useFakeTimers({ toFake: ['Date'], now });
    await openApp('/organize');

    expect(await row()).toHaveTextContent('10/04/2027 – 11/04/2027 · Riverside');
    expect(await row()).toHaveTextContent(status);
  });

  it('start empty, and the first one is created from there', async () => {
    server.tournaments = [];
    await openApp('/organize');
    expect(await screen.findByText(/No tournaments yet/)).toBeVisible();

    await press('New');
    fill('Name', ' Autumn Cup ');
    fill('First day', '2027-10-02');
    fill('Last day', '2027-10-01');
    expect(screen.getByRole('alert')).toHaveTextContent('cannot be before the first');
    expect(button('Create')).toBeDisabled();

    fill('Last day', '2027-10-03');
    await press('Create');

    expect(await screen.findByRole('heading', { name: 'Autumn Cup' })).toBeVisible();
    expect(location.pathname).toBe('/organize/t1');
    expect(server.tournaments).toMatchObject([
      { name: 'Autumn Cup', startsOn: '2027-10-02', endsOn: '2027-10-03', venue: null },
    ]);

    await press('Back');
    expect(await screen.findByRole('button', { name: /^Autumn Cup/ })).toBeVisible();
    expect(location.pathname).toBe('/organize');
  });

  it('are not created without a name', async () => {
    await openApp('/organize');
    await press('New');
    fill('First day', '2027-10-02');
    fill('Last day', '2027-10-03');
    for (const name of ['', '   ']) {
      fill('Name', name);
      await press('Create');
    }
    expect(server.tournaments).toHaveLength(1);
  });

  it('are edited at their own address, and the list follows', async () => {
    await openApp('/organize');
    fireEvent.click(await row());
    await press('Edit');
    expect(screen.getByLabelText('First day')).toHaveValue('2027-04-10');

    fill('Name', 'Summer Cup');
    fill('Venue (optional)', '');
    await press('Save');

    expect(await screen.findByRole('heading', { name: 'Summer Cup' })).toBeVisible();
    expect(server.tournaments).toEqual([{ ...SPRING, name: 'Summer Cup', venue: null }]);

    await press('Back');
    expect(await screen.findByRole('button', { name: /^Summer Cup/ })).toBeVisible();
  });

  it('lead back to the list when opened by their address', async () => {
    await openApp('/organize/t1');
    expect(await screen.findByRole('heading', { name: 'Spring Cup' })).toBeVisible();

    await press('Back');
    expect(await row()).toBeVisible();
    expect(location.pathname).toBe('/organize');
  });

  it('that are not theirs say so', async () => {
    await openApp('/organize/t9');
    expect(await screen.findByText(/does not exist, or you are not one/)).toBeVisible();
  });

  it.each(['/organize', '/organize/t1'])('can be asked for again at %s', async (path) => {
    // Signing in answers, but the tournaments do not.
    const tournaments = vi.fn<typeof answer>(async () => new Response(null, { status: 502 }));
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).startsWith('/api/tournaments') ? tournaments(input, init) : answer(input, init),
    );
    await openApp(path);
    expect(await screen.findByText(/Couldn't reach the server/)).toBeVisible();

    tournaments.mockImplementation(answer);
    await press('Try again');
    expect((await screen.findAllByText('Spring Cup'))[0]).toBeVisible();
  });

  it('keep what was typed when saving fails', async () => {
    await openApp('/organize/t1');
    await press('Edit');
    fill('Name', 'Summer Cup');
    server.offline = true;
    await press('Save');
    expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
    expect(screen.getByLabelText('Name')).toHaveValue('Summer Cup');

    server.offline = false;
    await press('Save');
    expect(await screen.findByRole('heading', { name: 'Summer Cup' })).toBeVisible();
  });

  it('ask to sign in again once the session has expired, and to come back', async () => {
    await openApp('/organize/t1');
    await press('Edit');
    server.signedIn = false;
    await press('Save');

    expect(await screen.findByRole('alert')).toHaveTextContent('Your session has expired');
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: EMAIL } });
    await press('Email me a link');
    await screen.findByText(/Open the link sent to/);
    expect(lastRequest()).toMatchObject({ body: { callbackURL: '/organize/t1' } });
  });

  it('are not asked for until signing in', async () => {
    server.signedIn = false;
    await openApp('/organize/t1');
    await screen.findByLabelText('Email');
    expect(server.requests.filter(({ path }) => path.startsWith('/api/tournaments'))).toEqual([]);
  });
});

describe('co-organizers', () => {
  const SPRING: Tournament = {
    id: 't1',
    slug: 'spring-cup',
    name: 'Spring Cup',
    startsOn: '2027-04-10',
    endsOn: '2027-04-11',
    venue: null,
  };
  const me = { id: 'u', name: 'Ada', email: EMAIL, you: true };
  const bob = { id: 'u2', name: '', email: 'bob@example.com', you: false };

  const press = async (name: string) =>
    fireEvent.click(await screen.findByRole('button', { name }));
  const sendTo = async (email: string) => {
    await press('Invite');
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
    await press('Send');
  };

  beforeEach(() => {
    server.signedIn = true;
    server.tournaments = [{ ...SPRING }];
    server.team = { organizers: [me], invitations: [] };
  });

  it('are invited by email, in the language of the app', async () => {
    await openApp('/organize/t1');
    await sendTo('Bob@Example.com');

    expect(await screen.findByText('Invitation sent to bob@example.com.')).toBeVisible();
    expect(screen.getByText('Invited')).toBeVisible();
    expect(server.requests).toContainEqual({
      path: '/api/tournaments/t1/invitations',
      body: { email: 'bob@example.com', language: 'en' },
    });
  });

  it('can be told by hand when the email does not leave', async () => {
    server.emailSent = false;
    await openApp('/organize/t1');
    await sendTo('bob@example.com');

    expect(await screen.findByText(/the email could not be sent/)).toBeVisible();
  });

  it.each([
    [409, 'already organizes'],
    [429, 'Try again in an hour'],
    [400, 'Check the email address'],
  ])('say why an invitation was refused (%i)', async (status, why) => {
    server.inviteStatus = status;
    await openApp('/organize/t1');
    await sendTo('bob@example.com');

    expect(await screen.findByRole('alert')).toHaveTextContent(why);
    expect(screen.getByLabelText('Email')).toHaveValue('bob@example.com');
  });

  it('can have their invitation cancelled', async () => {
    server.team.invitations = [{ id: 'i1', email: 'bob@example.com' }];
    await openApp('/organize/t1');
    await press('Cancel the invitation to bob@example.com');

    await waitFor(() => expect(screen.queryByText('bob@example.com')).toBeNull());
    expect(server.team.invitations).toEqual([]);
  });

  it('are removed only after confirming, and nobody removes themselves', async () => {
    server.team.organizers = [me, bob];
    await openApp('/organize/t1');

    await press('Remove bob@example.com');
    expect(button(`Remove ${EMAIL}`)).toBeNull();
    await press('Cancel');
    expect(server.team.organizers).toHaveLength(2);

    await press('Remove bob@example.com');
    await press('Remove');
    await waitFor(() => expect(screen.queryByText('bob@example.com')).toBeNull());
    expect(server.team.organizers).toEqual([me]);
  });

  it('accept an invitation and find the tournament in their list', async () => {
    const { name, startsOn, endsOn, venue } = SPRING;
    server.tournaments = [];
    server.received = [{ id: 'i1', tournament: { name, startsOn, endsOn, venue } }];
    await openApp('/organize');

    await press('Accept');
    expect(await screen.findByRole('heading', { name: 'Spring Cup' })).toBeVisible();
    expect(location.pathname).toBe('/organize/t2');

    await press('Back');
    expect(await screen.findByRole('button', { name: /^Spring Cup/ })).toBeVisible();
    await waitFor(() => expect(button('Accept')).toBeNull());
  });

  it('see a cancelled invitation go when they try to accept it', async () => {
    const { name, startsOn, endsOn, venue } = SPRING;
    server.received = [{ id: 'i1', tournament: { name, startsOn, endsOn, venue } }];
    await openApp('/organize');
    const accept = await screen.findByRole('button', { name: 'Accept' });

    server.received = [];
    fireEvent.click(accept);
    await waitFor(() => expect(button('Accept')).toBeNull());
  });
});
