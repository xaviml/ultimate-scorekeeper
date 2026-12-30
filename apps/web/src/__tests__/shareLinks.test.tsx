import type { DivisionLink, ScorekeeperEntry, Tournament } from '@scorekeeper/contracts';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const TOURNAMENT: Tournament = {
  id: 't1',
  slug: 'spring-cup',
  name: 'Spring Cup',
  startsOn: '2027-04-10',
  endsOn: '2027-04-11',
  venue: null,
};

/** Our server, as far as links go. */
const server = {
  links: [] as DivisionLink[],
  entry: null as ScorekeeperEntry | null,
  entryStatus: 200,
  made: 0,
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

async function answer(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const path = new URL(String(input), location.origin).pathname;
  if (path === '/api/sign-in-methods') return json({ google: false, email: true });
  if (path === '/api/auth/get-session')
    return json({ session: { id: 's' }, user: { id: 'u', email: 'ada@example.com' } });
  if (path.startsWith('/api/public/links/'))
    return server.entry ? json(server.entry, server.entryStatus) : json(null, server.entryStatus);
  if (path === '/api/tournaments/t1') return json(TOURNAMENT);
  if (path === '/api/tournaments/t1/organizers') return json({ organizers: [], invitations: [] });
  if (path === '/api/tournaments/t1/links') return json(server.links);
  const changed = server.links.find(
    ({ division }) => path === `/api/tournaments/t1/links/${division.id}`,
  );
  if (changed) {
    changed.link = init?.method === 'POST' ? { token: `token-${++server.made}` } : null;
    return new Response(null, { status: 204 });
  }
  return json([]);
}

/** Loads the app anew: Better Auth's client keeps the session, and the `fetch` it found. */
async function openApp(path: string) {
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

const press = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }));
const division = (name: string) =>
  within(document.querySelector<HTMLElement>(`[data-division-link="${name}"]`)!);

const writeText = vi.fn(async () => {});

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  Object.assign(server, {
    links: [
      { division: { id: 'd1', name: 'Mixed' }, link: null },
      { division: { id: 'd2', name: 'Open' }, link: { token: 'open-token' } },
    ],
    entry: null,
    entryStatus: 200,
    made: 0,
  });
  vi.stubGlobal('fetch', vi.fn(answer));
  vi.stubGlobal('isSecureContext', true);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  vi.stubEnv('VITE_TOURNAMENTS', 'true');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('the Share page', () => {
  it('is opened from the tournament, and has its permanent public link', async () => {
    await openApp('/organize/t1');
    fireEvent.click(await screen.findByRole('button', { name: /^Share/ }));
    expect(location.pathname).toBe('/organize/t1/share');

    expect(await screen.findByText(`${location.origin}/t/spring-cup`)).toBeInTheDocument();
  });

  it('copies a link, and shows it as a QR code', async () => {
    await openApp('/organize/t1/share');
    await screen.findByText(`${location.origin}/join/open-token`);

    fireEvent.click(division('Open').getByRole('button', { name: 'Copy' }));
    expect(await division('Open').findByText('Copied!')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(`${location.origin}/join/open-token`);

    fireEvent.click(division('Open').getByRole('button', { name: 'QR code' }));
    expect(screen.getByRole('img', { name: 'QR code: Open' })).toBeInTheDocument();
  });

  it('makes a division its link', async () => {
    await openApp('/organize/t1/share');
    await press('Create link');
    expect(await screen.findByText(`${location.origin}/join/token-1`)).toBeInTheDocument();
  });

  it('asks before making a link anew', async () => {
    await openApp('/organize/t1/share');
    await press('New link');
    expect(screen.getByText(/current link of "Open" stops working/)).toBeInTheDocument();
    expect(server.made).toBe(0);

    fireEvent.click(screen.getAllByRole('button', { name: 'New link' })[1]!);
    expect(await screen.findByText(`${location.origin}/join/token-1`)).toBeInTheDocument();
  });

  it('asks before revoking a link', async () => {
    await openApp('/organize/t1/share');
    await press('Revoke');
    fireEvent.click(screen.getAllByRole('button', { name: 'Revoke' })[1]!);

    await waitFor(() =>
      expect(division('Open').getByRole('button', { name: 'Create link' })).toBeInTheDocument(),
    );
  });

  it('says so of a link that cannot be shown again', async () => {
    server.links[1]!.link = { token: null };
    await openApp('/organize/t1/share');
    expect(await screen.findByText(/cannot be shown again/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New link' })).toBeInTheDocument();
  });
});

describe('what a scorekeeper link opens', () => {
  const entry = {
    tournament: 'Spring Cup',
    slug: 'spring-cup',
    division: 'Mixed',
    revoked: false,
    game: null,
    setup: null,
  };

  it('says the tournament and the division', async () => {
    server.entry = entry;
    await openApp('/join/abc');
    expect(await screen.findByText('Spring Cup')).toBeInTheDocument();
    expect(screen.getByText('Division: Mixed')).toBeInTheDocument();
  });

  it('says that it has been revoked', async () => {
    server.entry = { ...entry, revoked: true };
    await openApp('/join/abc');
    expect(await screen.findByRole('alert')).toHaveTextContent('has been revoked');
  });

  it('says that there is no such link', async () => {
    server.entryStatus = 404;
    await openApp('/join/abc');
    expect(await screen.findByText(/This link does not work/)).toBeInTheDocument();
  });

  it('asks to wait after too many requests, and can be tried again', async () => {
    server.entryStatus = 429;
    await openApp('/join/abc');
    expect(await screen.findByText(/Wait a minute/)).toBeInTheDocument();

    Object.assign(server, { entry, entryStatus: 200 });
    await press('Try again');
    expect(await screen.findByText('Spring Cup')).toBeInTheDocument();
  });

  it('leads nowhere until tournament mode is ready', async () => {
    vi.stubEnv('VITE_TOURNAMENTS', '');
    await openApp('/join/abc');
    expect(location.pathname).toBe('/');
  });
});
