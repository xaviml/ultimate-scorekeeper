import type {
  ReceivedInvitation,
  SignInMethods,
  Tournament,
  TournamentDivision,
  TournamentStaff,
  TournamentTeam,
} from '@scorekeeper/contracts';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const EMAIL = 'ada@example.com';

/** Our server, as far as signing in goes. */
const server = {
  methods: { google: true, email: true } as SignInMethods,
  offline: false,
  signedIn: false,
  codeStatus: 200,
  /** The code the email's link shows, which no longer works once it is null. */
  linkCode: '012345' as string | null,
  /** What entering the code answers. */
  enterStatus: 200,
  tournaments: [] as Tournament[],
  /** What deleting a tournament answers. */
  deleteStatus: 204,
  staff: { organizers: [], invitations: [] } as TournamentStaff,
  received: [] as ReceivedInvitation[],
  /** What inviting answers, and whether its email leaves. */
  inviteStatus: 200,
  emailSent: true,
  divisions: [] as TournamentDivision[],
  divisionStatus: 200,
  teams: [] as TournamentTeam[],
  teamStatus: 200,
  /** The tournaments that nobody else organizes, which keep the account. */
  needed: [] as { id: string; name: string }[],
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
    case '/api/sign-in-code':
      return server.linkCode
        ? json({ email: EMAIL, code: server.linkCode })
        : new Response(null, { status: 404 });
    case '/api/auth/email-otp/send-verification-otp':
      return json({ success: true }, server.codeStatus);
    case '/api/auth/sign-in/email-otp':
      server.signedIn = server.enterStatus === 200;
      return json({}, server.enterStatus);
    case '/api/auth/sign-in/social':
      return json({ redirect: false });
    case '/api/auth/sign-out':
      server.signedIn = false;
      return json({ success: true });
  }
  const [, , root, id, part, partId, sub, subId] = path.split('/');
  if (root === 'invitations') return answerInvitations(id);
  if (root === 'account') return answerAccount(init);
  if (root !== 'tournaments') return json(null, 404);
  if (sub === 'teams') return answerTeams(subId, init);
  if (part === 'divisions') return answerDivisions(partId, init);
  return part ? answerStaff(part, partId, init) : answerTournaments(id, init);
}

function answerAccount(init?: RequestInit): Response {
  if (!server.signedIn) return json(null, 401);
  if (init?.method !== 'DELETE') return json(null, 404);
  if (server.needed.length) return json({ ok: false, tournaments: server.needed });
  server.signedIn = false;
  return json({ ok: true });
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

function answerStaff(part: string, partId: string | undefined, init?: RequestInit): Response {
  if (!server.signedIn) return json(null, 401);
  const { staff } = server;
  if (init?.method === 'POST') {
    if (server.inviteStatus !== 200) return json(null, server.inviteStatus);
    staff.invitations.push({ id: 'i1', email: JSON.parse(String(init.body)).email });
    return json({ ...staff, emailSent: server.emailSent });
  }
  if (init?.method === 'DELETE') {
    if (part === 'invitations')
      staff.invitations = staff.invitations.filter((each) => each.id !== partId);
    else staff.organizers = staff.organizers.filter((each) => each.id !== partId);
  }
  return json(staff);
}

/** The teams of whichever division: the tests that add any have only one. */
function answerTeams(id: string | undefined, init?: RequestInit): Response {
  if (!server.signedIn) return json(null, 401);
  const method = init?.method ?? 'GET';
  if (method === 'GET') return json(server.teams);
  if (server.teamStatus !== 200) return json(null, server.teamStatus);
  if (method === 'DELETE') {
    server.teams = server.teams.filter((team) => team.id !== id);
    return new Response(null, { status: 204 });
  }
  const body = JSON.parse(String(init?.body));
  const saved = { ...body, id: id ?? `e${server.teams.length + 1}`, name: body.name.toUpperCase() };
  server.teams = [...server.teams.filter((team) => team.id !== id), saved];
  return json(saved, id ? 200 : 201);
}

function answerDivisions(id: string | undefined, init?: RequestInit): Response {
  if (!server.signedIn) return json(null, 401);
  const method = init?.method ?? 'GET';
  if (method === 'GET') return json(server.divisions);
  if (server.divisionStatus !== 200) return json(null, server.divisionStatus);
  if (method === 'DELETE') {
    server.divisions = server.divisions.filter((d) => d.id !== id);
    return new Response(null, { status: 204 });
  }
  const saved = { ...JSON.parse(String(init!.body)), id: id ?? `d${server.divisions.length + 1}` };
  server.divisions = [...server.divisions.filter((d) => d.id !== saved.id), saved];
  return json(saved, method === 'POST' ? 201 : 200);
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
  if (init?.method === 'DELETE') {
    if (server.deleteStatus === 204)
      server.tournaments = server.tournaments.filter((tournament) => tournament !== found);
    return new Response(null, { status: server.deleteStatus });
  }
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
    codeStatus: 200,
    linkCode: '012345',
    enterStatus: 200,
    tournaments: [],
    deleteStatus: 204,
    staff: { organizers: [], invitations: [] },
    received: [],
    inviteStatus: 200,
    emailSent: true,
    divisions: [],
    divisionStatus: 200,
    teams: [],
    teamStatus: 200,
    needed: [],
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

  it('offers only the email without Google', async () => {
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

  it('says so when Google did not work', async () => {
    await openApp('/organize/failed');

    expect(await screen.findByRole('alert')).toHaveTextContent('Try again');
  });

  it('asks to wait after too many attempts', async () => {
    server.codeStatus = 429;
    await openApp('/organize');
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: EMAIL } });
    fireEvent.click(button('Email me a code')!);

    expect(await screen.findByRole('alert')).toHaveTextContent('Wait a while');
  });

  it('can be tried again when the connection drops halfway', async () => {
    await openApp('/organize');
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: EMAIL } });
    server.offline = true;
    fireEvent.click(button('Email me a code')!);

    expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
    expect(button('Email me a code')).toBeEnabled();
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

describe('signing in with a code', () => {
  const SEND = '/api/auth/email-otp/send-verification-otp';
  const ENTER = '/api/auth/sign-in/email-otp';
  const sentTo = (path: string) => server.requests.filter((request) => request.path === path);

  /** Asks for a code, and gives the field for it. */
  const askForCode = async (path = '/organize') => {
    await openApp(path);
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: EMAIL } });
    fireEvent.click(button('Email me a code')!);
    return screen.findByLabelText('Code');
  };
  const enter = (field: HTMLElement, code: string) => {
    fireEvent.change(field, { target: { value: code } });
    fireEvent.click(button('Sign in')!);
  };

  it('sends one in the language of the app, and enters with it', async () => {
    const field = await askForCode();
    expect(screen.getByText(new RegExp(`email sent to ${EMAIL}`))).toBeVisible();
    expect(sentTo(SEND)).toMatchObject([{ body: { email: EMAIL, type: 'sign-in' } }]);
    const [, init] = vi.mocked(fetch).mock.calls.find(([input]) => String(input).endsWith(SEND))!;
    expect(new Headers(init?.headers).get('Accept-Language')).toBe('en');

    enter(field, ' 012 345 ');
    expect(await screen.findByText(`Signed in as ${EMAIL}`)).toBeInTheDocument();
    expect(sentTo(ENTER)).toMatchObject([{ body: { email: EMAIL, otp: '012345' } }]);
  });

  it('stays on the page that asked to sign in', async () => {
    server.tournaments = [
      {
        id: 't1',
        slug: 'cup',
        name: 'Cup',
        startsOn: '2027-04-10',
        endsOn: '2027-04-11',
        venue: null,
      },
    ];
    enter(await askForCode('/organize/t1'), '012345');
    expect(await screen.findByRole('heading', { name: 'Cup' })).toBeInTheDocument();
    expect(location.pathname).toBe('/organize/t1');
  });

  it('says what is wrong with a code, and sends another', async () => {
    const field = await askForCode();
    server.enterStatus = 400;
    enter(field, '000000');
    expect(await screen.findByRole('alert')).toHaveTextContent('not right or has expired');

    server.enterStatus = 403;
    enter(field, '000000');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Too many mistakes'));

    fireEvent.click(button('Send another')!);
    expect(await screen.findByRole('status')).toHaveTextContent('Another code is on its way');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(field).toHaveValue('');
    expect(sentTo(SEND)).toHaveLength(2);
  });

  it('keeps the code without a connection, to try again', async () => {
    const field = await askForCode();
    server.offline = true;
    enter(field, '012345');
    expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
    expect(field).toHaveValue('012345');
  });

  it('waits for the code after coming back to the tab, or loading it again', async () => {
    const field = await askForCode();
    fireEvent.change(field, { target: { value: '012' } });
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000);
    const asked = sentTo('/api/auth/get-session').length;
    fireEvent(document, new Event('visibilitychange'));
    await waitFor(() => expect(sentTo('/api/auth/get-session').length).toBeGreaterThan(asked));
    expect(field).toBeInTheDocument();
    expect(field).toHaveValue('012');

    cleanup();
    await openApp('/organize');
    expect(await screen.findByLabelText('Code')).toBeInTheDocument();

    fireEvent.click(button('Use another email')!);
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    cleanup();
    await openApp('/organize');
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    vi.mocked(Date.now).mockRestore();
  });
});

describe('the page a sign-in email opens', () => {
  const LINK = '/sign-in#abc123';
  const requestsTo = (path: string) => server.requests.filter((request) => request.path === path);

  it('shows the code to copy, and uses nothing up', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('navigator', Object.assign(navigator, { clipboard: { writeText } }));
    await openApp(LINK);

    expect(await screen.findByText('012345')).toBeVisible();
    expect(screen.getByText(new RegExp(EMAIL))).toBeVisible();
    expect(requestsTo('/api/sign-in-code')).toMatchObject([{ body: { token: 'abc123' } }]);
    expect(requestsTo('/api/auth/sign-in/email-otp')).toEqual([]);

    fireEvent.click(button('Copy code')!);
    expect(await screen.findByRole('button', { name: 'Copied!' })).toBeVisible();
    expect(writeText).toHaveBeenCalledWith('012345');
  });

  it('signs in there when asked to, or says why not', async () => {
    await openApp(LINK);
    server.enterStatus = 400;
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in here instead' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('no longer works');
    expect(requestsTo('/api/auth/sign-in/email-otp')).toMatchObject([
      { body: { email: EMAIL, otp: '012345' } },
    ]);
  });

  it('says when the code no longer works', async () => {
    server.linkCode = null;
    await openApp(LINK);
    expect(await screen.findByText(/This code no longer works/)).toBeVisible();
    expect(button('Ask for another code')).toBeVisible();
  });

  it('is not taken for one that no longer works without a connection', async () => {
    server.offline = true;
    await openApp(LINK);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    server.offline = false;
    fireEvent.click(retry);
    expect(await screen.findByText('012345')).toBeVisible();
  });

  it('shows the code of another link opened over it', async () => {
    await openApp(LINK);
    await screen.findByText('012345');
    server.linkCode = '678901';
    location.hash = 'def456';
    expect(await screen.findByText('678901')).toBeVisible();
    expect(lastRequest()).toMatchObject({ body: { token: 'def456' } });
  });
});

describe('deleting the account', () => {
  const askToDelete = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Delete my account' }));
    const title = screen.getByRole('heading', { name: 'Delete your account?' });
    return within(title.closest<HTMLElement>('.fixed')!);
  };
  const asked = () => server.requests.some(({ path }) => path === '/api/account');

  beforeEach(() => {
    server.signedIn = true;
  });

  it('is done only after confirming, and leads to signing in', async () => {
    await openApp('/organize');
    let dialog = await askToDelete();
    expect(dialog.getByText(new RegExp(`${EMAIL} will be deleted`))).toBeVisible();
    expect(dialog.getByText(/with others go on without you/)).toBeVisible();
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(asked()).toBe(false);

    dialog = await askToDelete();
    fireEvent.click(dialog.getByRole('button', { name: 'Delete account' }));
    expect(await screen.findByLabelText('Email')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Your account has been deleted.');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('is refused naming the tournaments that need them, which it leads to', async () => {
    const days = { startsOn: '2027-04-10', endsOn: '2027-04-11', venue: null };
    server.tournaments = [{ id: 't1', slug: 'cup', name: 'Solo Cup', ...days }];
    server.needed = [{ id: 't1', name: 'Solo Cup' }];
    await openApp('/organize');
    fireEvent.click((await askToDelete()).getByRole('button', { name: 'Delete account' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('You are the only organizer');
    const dialog = within(alert.closest<HTMLElement>('.fixed')!);
    fireEvent.click(dialog.getByRole('button', { name: 'Solo Cup' }));
    expect(await screen.findByRole('heading', { name: 'Solo Cup' })).toBeVisible();
    expect(location.pathname).toBe('/organize/t1');
    expect(alert).not.toBeInTheDocument();
  });

  it('can be tried again after the connection drops', async () => {
    await openApp('/organize');
    const dialog = await askToDelete();
    server.offline = true;
    fireEvent.click(dialog.getByRole('button', { name: 'Delete account' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Check your connection');

    server.offline = false;
    fireEvent.click(dialog.getByRole('button', { name: 'Delete account' }));
    expect(await screen.findByRole('status')).toHaveTextContent('has been deleted');
  });

  it('asks to sign in again with an expired session', async () => {
    await openApp('/organize');
    const dialog = await askToDelete();
    server.signedIn = false;
    fireEvent.click(dialog.getByRole('button', { name: 'Delete account' }));

    await screen.findByLabelText('Email');
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has expired');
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

  const askToDelete = async () => {
    await press('Delete tournament');
    const title = await screen.findByRole('heading', { name: 'Delete this tournament?' });
    return within(title.closest<HTMLElement>('.fixed')!);
  };

  it('are deleted only after confirming, and leave the list', async () => {
    await openApp('/organize');
    fireEvent.click(await row());
    let dialog = await askToDelete();
    expect(dialog.getByText(/"Spring Cup", with its divisions, teams and links/)).toBeVisible();
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(server.tournaments).toHaveLength(1);

    dialog = await askToDelete();
    fireEvent.click(dialog.getByRole('button', { name: 'Delete tournament' }));
    expect(await screen.findByText(/No tournaments yet/)).toBeVisible();
    expect(location.pathname).toBe('/organize');
    expect(server.tournaments).toEqual([]);
  });

  it('are kept while they have games, and it says what to do', async () => {
    server.deleteStatus = 409;
    await openApp('/organize/t1');
    const dialog = await askToDelete();
    fireEvent.click(dialog.getByRole('button', { name: 'Delete tournament' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '"Spring Cup" has games that have been started, so it cannot be deleted. Delete them first',
    );
    await press('OK');
    expect(screen.queryByRole('heading', { name: 'Delete this tournament?' })).toBeNull();
    expect(location.pathname).toBe('/organize/t1');
  });

  it('can be deleted again after the connection drops', async () => {
    await openApp('/organize/t1');
    const dialog = await askToDelete();
    server.offline = true;
    fireEvent.click(dialog.getByRole('button', { name: 'Delete tournament' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');

    server.offline = false;
    fireEvent.click(dialog.getByRole('button', { name: 'Delete tournament' }));
    expect(await screen.findByText(/No tournaments yet/)).toBeVisible();
  });

  it('are not deleted with an expired session, which is asked for again', async () => {
    await openApp('/organize/t1');
    const dialog = await askToDelete();
    server.signedIn = false;
    fireEvent.click(dialog.getByRole('button', { name: 'Delete tournament' }));

    await screen.findByLabelText('Email');
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has expired');
    expect(server.tournaments).toHaveLength(1);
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
    await press('Email me a code');
    fireEvent.change(await screen.findByLabelText('Code'), { target: { value: '012345' } });
    await press('Sign in');
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeVisible();
    expect(location.pathname).toBe('/organize/t1');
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
    server.staff = { organizers: [me], invitations: [] };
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
    server.staff.invitations = [{ id: 'i1', email: 'bob@example.com' }];
    await openApp('/organize/t1');
    await press('Cancel the invitation to bob@example.com');

    await waitFor(() => expect(screen.queryByText('bob@example.com')).toBeNull());
    expect(server.staff.invitations).toEqual([]);
  });

  it('are removed only after confirming, and nobody removes themselves', async () => {
    server.staff.organizers = [me, bob];
    await openApp('/organize/t1');

    await press('Remove bob@example.com');
    expect(button(`Remove ${EMAIL}`)).toBeNull();
    await press('Cancel');
    expect(server.staff.organizers).toHaveLength(2);

    await press('Remove bob@example.com');
    await press('Remove');
    await waitFor(() => expect(screen.queryByText('bob@example.com')).toBeNull());
    expect(server.staff.organizers).toEqual([me]);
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

describe('a tournament’s divisions', () => {
  const press = async (name: string) =>
    fireEvent.click(await screen.findByRole('button', { name }));
  /** The open dialog: the setup screen, hidden underneath, has the same fields. */
  const dialog = () =>
    within(screen.getByRole('heading', { name: /^(New|Edit) division$/ }).closest('.fixed')!);
  const inDialog = (name: string | RegExp) => dialog().getByRole('button', { name });
  const type = (label: string, value: string) => {
    const input = dialog().getByRole('textbox', { name: label });
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
  };
  const nameIt = (value: string) =>
    fireEvent.change(dialog().getByLabelText('Name'), { target: { value } });
  const save = async (name = 'Create') => {
    fireEvent.click(inDialog(name));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull());
  };

  beforeEach(async () => {
    server.signedIn = true;
    server.tournaments = [
      {
        id: 't1',
        slug: 'spring-cup',
        name: 'Spring Cup',
        startsOn: '2027-04-10',
        endsOn: '2027-04-11',
        venue: null,
      },
    ];
  });

  const open = async () => {
    await openApp('/organize/t1');
    await screen.findByRole('button', { name: 'Add' });
  };

  it('are added with the rules of a template, each with its own', async () => {
    await open();
    expect(screen.getByText(/No divisions yet/)).toBeVisible();

    await press('Add');
    expect(inDialog('Create')).toBeDisabled();
    nameIt(' Mixed ');
    await save();
    expect(server.divisions[0]).toMatchObject({
      name: 'Mixed',
      rules: { division: 'mixed', mixedRule: 'A', lineSize: 7, targetScore: 15 },
    });
    expect(
      screen.getByText('Mixed · 7 a side · 15 pts · 100 min · Water breaks off'),
    ).toBeVisible();

    await press('Add');
    nameIt('Beach women');
    fireEvent.click(dialog().getByRole('radio', { name: 'Beach' }));
    fireEvent.click(dialog().getByRole('radio', { name: "Women's" }));
    fireEvent.click(inDialog('Expand Water breaks'));
    fireEvent.click(dialog().getByLabelText('Call water breaks automatically'));
    await save();

    expect(server.divisions[1]!.rules).toMatchObject({
      division: 'women',
      lineSize: 5,
      targetScore: 13,
      waterBreaks: { enabled: true },
    });
    expect(server.divisions[1]!.rules).not.toHaveProperty('fieldNumber');
    expect(server.divisions[0]!.rules.waterBreaks.enabled).toBe(false);
  });

  it('record what their organizers choose, and only the score unless told', async () => {
    await open();
    await press('Add');
    nameIt('Open');
    await save();
    expect(screen.getByText('Statistics: score only')).toBeVisible();

    await press('Edit Open');
    const stat = (label: string) => dialog().queryByRole('checkbox', { name: label });
    // Nothing that hangs off turnovers is offered without them.
    expect(stat('Passes')).toBeNull();
    fireEvent.click(stat('Ask who scored')!);
    fireEvent.click(stat('Turnovers')!);
    fireEvent.click(stat('Ask who turned it over')!);
    fireEvent.click(stat('Passes')!);
    await save('Save');

    expect(server.divisions[0]!.stats).toEqual({
      goals: true,
      turnovers: true,
      turnoverPlayers: true,
      passes: true,
    });
    expect(
      screen.getByText(
        'Statistics: Goals and assists · Turnovers · Who lost it and who got the D · Passes',
      ),
    ).toBeVisible();
  });

  it('offer the templates saved in this browser', async () => {
    localStorage.setItem(
      'ultimate-scorekeeper:saved-templates',
      JSON.stringify([{ name: 'Juniors', settings: { targetScore: 11, halfScore: 6 } }]),
    );
    await open();
    await press('Add');
    nameIt('U15');
    fireEvent.click(dialog().getByRole('radio', { name: 'Juniors' }));
    await save();

    expect(server.divisions[0]!.rules).toMatchObject({ targetScore: 11, halfScore: 6 });
  });

  it('are edited, keeping what is not touched, and removed after asking', async () => {
    await open();
    await press('Add');
    nameIt('Open');
    await save();
    const before = server.divisions[0]!;

    await press('Edit Open');
    expect(dialog().getByLabelText('Name')).toHaveValue('Open');
    fireEvent.click(inDialog('Expand Win conditions'));
    type('Score', '13');
    await save('Save');
    expect(server.divisions).toEqual([{ ...before, rules: { ...before.rules, targetScore: 13 } }]);

    await press('Remove Open');
    expect(server.divisions).toHaveLength(1);
    await press('Remove division');
    expect(await screen.findByText(/No divisions yet/)).toBeVisible();
    expect(server.divisions).toEqual([]);
  });

  it('cannot be removed once they have games', async () => {
    await open();
    await press('Add');
    nameIt('Open');
    await save();

    server.divisionStatus = 409;
    await press('Remove Open');
    await press('Remove division');
    expect(await screen.findByRole('alert')).toHaveTextContent('"Open" has games');
    expect(button('Remove division')).toBeNull();
    await press('OK');
    expect(server.divisions).toHaveLength(1);
  });

  it('are not saved with a half that is not before the end', async () => {
    await open();
    await press('Add');
    nameIt('Open');
    fireEvent.click(inDialog('Expand Half-time'));
    type('Score', '15');
    expect(inDialog('Create')).toBeDisabled();
    expect(inDialog('Check Half-time to save')).toBeVisible();
  });

  it('keep what was typed when the server refuses, and a stray click outside', async () => {
    server.divisionStatus = 502;
    await open();
    await press('Add');
    nameIt('Open');
    const backdrop = screen.getByRole('heading', { name: 'New division' }).closest('.fixed')!;
    fireEvent.pointerDown(backdrop);
    fireEvent.click(backdrop);
    fireEvent.click(inDialog('Create'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
    expect(dialog().getByLabelText('Name')).toHaveValue('Open');
  });
});

describe('a division’s teams', () => {
  const press = async (name: string | RegExp) =>
    fireEvent.click(await screen.findByRole('button', { name }));
  /** The open dialog: the setup screen, hidden underneath, has the same fields. */
  const dialog = (heading: string | RegExp = /^(New|Edit) team$/) =>
    within(screen.getByRole('heading', { name: heading }).closest('.fixed') as HTMLElement);
  const nameIt = (value: string) =>
    fireEvent.change(dialog().getByLabelText('Team name'), { target: { value } });
  const closed = () =>
    waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull());
  const create = async () => {
    fireEvent.click(dialog().getByRole('button', { name: 'Create' }));
    await closed();
  };

  beforeEach(async () => {
    server.signedIn = true;
    server.tournaments = [
      {
        id: 't1',
        slug: 'spring-cup',
        name: 'Spring Cup',
        startsOn: '2027-04-10',
        endsOn: '2027-04-11',
        venue: null,
      },
    ];
    server.divisions = [
      {
        id: 'd1',
        name: 'Mixed',
        rules: { division: 'mixed' },
        stats: { goals: false, turnovers: false },
      } as TournamentDivision,
    ];
    server.divisions[0]!.rules.waterBreaks = { enabled: false } as never;
    await openApp('/organize/t1');
    await screen.findByRole('button', { name: 'Add team' });
  });

  it('are added without a roster', async () => {
    await press('Add team');
    expect(dialog().getByRole('button', { name: 'Create' })).toBeDisabled();
    nameIt(' Ravens ');
    await create();

    expect(server.teams).toMatchObject([{ name: 'RAVENS', players: [] }]);
    expect(screen.getByRole('button', { name: /RAVENS.*0 players/ })).toBeVisible();
    expect(lastRequest()?.path).toBe('/api/tournaments/t1/divisions/d1/teams');
  });

  it('take a pasted roster and players typed one by one', async () => {
    await press('Add team');
    nameIt('Ravens');
    fireEvent.click(dialog().getByRole('button', { name: 'Import' }));
    fireEvent.change(screen.getByLabelText('Players to import'), {
      target: { value: '12 Marc MMP\n7 Ada FMP' },
    });
    await press('Import 2');
    fireEvent.change(dialog().getByPlaceholderText('Name'), { target: { value: 'Kim' } });
    fireEvent.click(dialog().getByRole('button', { name: 'Add' }));
    await create();

    expect(server.teams[0]!.players).toMatchObject([
      { number: '12', name: 'Marc', gender: 'male' },
      { number: '7', name: 'Ada', gender: 'female' },
      { number: '', name: 'Kim' },
    ]);
    expect(screen.getByRole('button', { name: /RAVENS.*3 players/ })).toBeVisible();
  });

  it('are edited, and removed after asking', async () => {
    await press('Add team');
    nameIt('Ravens');
    await create();

    await press(/RAVENS/);
    nameIt('Crows');
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    await closed();
    expect(server.teams).toMatchObject([{ id: 'e1', name: 'CROWS' }]);

    await press(/CROWS/);
    fireEvent.click(dialog().getByRole('button', { name: 'Remove team' }));
    expect(server.teams).toHaveLength(1);
    fireEvent.click(dialog('Remove this team?').getByRole('button', { name: 'Remove team' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /CROWS/ })).toBeNull());
    expect(server.teams).toEqual([]);
  });

  it('cannot take another’s name, here or on our server', async () => {
    await press('Add team');
    nameIt('Ravens');
    await create();

    await press('Add team');
    nameIt('ravens');
    expect(dialog().getByText('Another team already has this name')).toBeVisible();
    expect(dialog().getByRole('button', { name: 'Create' })).toBeDisabled();

    // Another organizer took the name since the list was asked for.
    nameIt('Foxes');
    server.teamStatus = 409;
    fireEvent.click(dialog().getByRole('button', { name: 'Create' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already has this name');
    expect(dialog().getByLabelText('Team name')).toHaveValue('Foxes');
  });
});
