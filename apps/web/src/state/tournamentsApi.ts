import type {
  DivisionDetails,
  TeamDetails,
  Tournament,
  TournamentDetails,
  TournamentDivision,
  TournamentTeam,
} from '@scorekeeper/contracts';

/** What our server answered: the data, or the status that says why not, 0 if no answer came. */
export type Answer<T> = { ok: true; data: T } | { ok: false; status: number };

async function ask<T>(path: string, init?: RequestInit): Promise<Answer<T>> {
  try {
    const res = await fetch(`/api/tournaments${path}`, init);
    if (!res.ok) return { ok: false, status: res.status };
    // A removal answers with nothing.
    return { ok: true, data: (res.status === 204 ? null : await res.json()) as T };
  } catch {
    return { ok: false, status: 0 };
  }
}

const send = <T>(
  method: string,
  path: string,
  details: TournamentDetails | DivisionDetails | TeamDetails,
) =>
  ask<T>(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(details),
  });

const pathOf = (id: string) => `/${encodeURIComponent(id)}`;

/** The signed-in organizer's tournaments, the latest first. */
export const fetchTournaments = () => ask<Tournament[]>('');
export const fetchTournament = (id: string) => ask<Tournament>(pathOf(id));
export const createTournament = (details: TournamentDetails) =>
  send<Tournament>('POST', '', details);
export const editTournament = (id: string, details: TournamentDetails) =>
  send<Tournament>('PUT', pathOf(id), details);

const divisionsOf = (tournamentId: string) => `${pathOf(tournamentId)}/divisions`;
const divisionPath = (tournamentId: string, id: string) => divisionsOf(tournamentId) + pathOf(id);

export const fetchDivisions = (tournamentId: string) =>
  ask<TournamentDivision[]>(divisionsOf(tournamentId));
export const addDivision = (tournamentId: string, details: DivisionDetails) =>
  send<TournamentDivision>('POST', divisionsOf(tournamentId), details);
export const editDivision = (tournamentId: string, id: string, details: DivisionDetails) =>
  send<TournamentDivision>('PUT', divisionPath(tournamentId, id), details);
export const removeDivision = (tournamentId: string, id: string) =>
  ask<null>(divisionPath(tournamentId, id), { method: 'DELETE' });

const teamsOf = (tournamentId: string, divisionId: string) =>
  `${divisionPath(tournamentId, divisionId)}/teams`;
const teamPath = (tournamentId: string, divisionId: string, id: string) =>
  teamsOf(tournamentId, divisionId) + pathOf(id);

export const fetchTeams = (tournamentId: string, divisionId: string) =>
  ask<TournamentTeam[]>(teamsOf(tournamentId, divisionId));
export const addTeam = (tournamentId: string, divisionId: string, details: TeamDetails) =>
  send<TournamentTeam>('POST', teamsOf(tournamentId, divisionId), details);
export const editTeam = (
  tournamentId: string,
  divisionId: string,
  id: string,
  details: TeamDetails,
) => send<TournamentTeam>('PUT', teamPath(tournamentId, divisionId, id), details);
export const removeTeam = (tournamentId: string, divisionId: string, id: string) =>
  ask<null>(teamPath(tournamentId, divisionId, id), { method: 'DELETE' });
