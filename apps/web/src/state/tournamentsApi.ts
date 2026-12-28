import type {
  InvitationRequest,
  InvitationSent,
  ReceivedInvitation,
  Tournament,
  TournamentDetails,
  TournamentTeam,
} from '@scorekeeper/contracts';

/** What our server answered: the data, or the status that says why not, 0 if no answer came. */
export type Answer<T> = { ok: true; data: T } | { ok: false; status: number };

async function ask<T>(path: string, init?: RequestInit): Promise<Answer<T>> {
  try {
    const res = await fetch(`/api${path}`, init);
    return res.ok ? { ok: true, data: (await res.json()) as T } : { ok: false, status: res.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

const send = <T>(method: string, path: string, body: object) =>
  ask<T>(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const pathOf = (id: string) => `/tournaments/${encodeURIComponent(id)}`;

/** The signed-in organizer's tournaments, the latest first. */
export const fetchTournaments = () => ask<Tournament[]>('/tournaments');
export const fetchTournament = (id: string) => ask<Tournament>(pathOf(id));
export const createTournament = (details: TournamentDetails) =>
  send<Tournament>('POST', '/tournaments', details);
export const editTournament = (id: string, details: TournamentDetails) =>
  send<Tournament>('PUT', pathOf(id), details);

export const fetchTeam = (id: string) => ask<TournamentTeam>(`${pathOf(id)}/organizers`);
export const invite = (id: string, request: InvitationRequest) =>
  send<InvitationSent>('POST', `${pathOf(id)}/invitations`, request);
export const cancelInvitation = (id: string, invitationId: string) =>
  ask<TournamentTeam>(`${pathOf(id)}/invitations/${encodeURIComponent(invitationId)}`, {
    method: 'DELETE',
  });
export const removeOrganizer = (id: string, userId: string) =>
  ask<TournamentTeam>(`${pathOf(id)}/organizers/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });

/** The invitations waiting for whoever is signed in. */
export const fetchInvitations = () => ask<ReceivedInvitation[]>('/invitations');
export const acceptInvitation = (invitationId: string) =>
  ask<Tournament>(`/invitations/${encodeURIComponent(invitationId)}/accept`, { method: 'POST' });
