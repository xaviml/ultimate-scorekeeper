import type { Tournament, TournamentDetails } from '@scorekeeper/contracts';

/** What our server answered: the data, or the status that says why not, 0 if no answer came. */
export type Answer<T> = { ok: true; data: T } | { ok: false; status: number };

async function ask<T>(path: string, init?: RequestInit): Promise<Answer<T>> {
  try {
    const res = await fetch(`/api/tournaments${path}`, init);
    return res.ok ? { ok: true, data: (await res.json()) as T } : { ok: false, status: res.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

const send = (method: string, path: string, details: TournamentDetails) =>
  ask<Tournament>(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(details),
  });

const pathOf = (id: string) => `/${encodeURIComponent(id)}`;

/** The signed-in organizer's tournaments, the latest first. */
export const fetchTournaments = () => ask<Tournament[]>('');
export const fetchTournament = (id: string) => ask<Tournament>(pathOf(id));
export const createTournament = (details: TournamentDetails) => send('POST', '', details);
export const editTournament = (id: string, details: TournamentDetails) =>
  send('PUT', pathOf(id), details);
