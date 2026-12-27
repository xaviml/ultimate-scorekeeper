import type { SignInMethods } from '@scorekeeper/contracts';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const EMAIL = 'ada@example.com';

/** Our server, as far as signing in goes. */
const server = {
  methods: { google: true, email: true } as SignInMethods,
  offline: false,
  signedIn: false,
  linkStatus: 200,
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
    default:
      return json(null, 404);
  }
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
