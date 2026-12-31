import type { GameEvent } from '@scorekeeper/core';
import type {
  AccountRemoval,
  DivisionDetails,
  DivisionLink,
  EventBatchAnswer,
  GameControl,
  TakeControlAnswer,
  GameDetails,
  GameLink,
  GameRegistration,
  GameRegistrationAnswer,
  InvitationRequest,
  InvitationSent,
  OrganizerGame,
  PreparedGame,
  PublicTournament,
  ReceivedInvitation,
  ScorekeeperEntry,
  TeamDetails,
  Tournament,
  TournamentDetails,
  TournamentDivision,
  TournamentStaff,
  TournamentTeam,
} from '@scorekeeper/contracts';

/** What our server answered: the data, or the status that says why not, 0 if no answer came. */
export type Answer<T> = { ok: true; data: T } | { ok: false; status: number };

async function ask<T>(path: string, init?: RequestInit): Promise<Answer<T>> {
  try {
    const res = await fetch(`/api${path}`, init);
    if (!res.ok) return { ok: false, status: res.status };
    // A removal answers with nothing.
    return { ok: true, data: (res.status === 204 ? null : await res.json()) as T };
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

/** An answer that does not say `ok` is not our server's, such as a venue wifi's. */
const verdict = <T extends { ok: boolean }>(answer: Answer<T>): Answer<T> =>
  answer.ok && typeof answer.data?.ok !== 'boolean' ? { ok: false, status: 0 } : answer;

const pathOf = (id: string) => `/${encodeURIComponent(id)}`;
const tournamentPath = (id: string) => `/tournaments${pathOf(id)}`;

/** The signed-in organizer's tournaments, the latest first. */
export const fetchTournaments = () => ask<Tournament[]>('/tournaments');
export const fetchTournament = (id: string) => ask<Tournament>(tournamentPath(id));
export const createTournament = (details: TournamentDetails) =>
  send<Tournament>('POST', '/tournaments', details);
export const editTournament = (id: string, details: TournamentDetails) =>
  send<Tournament>('PUT', tournamentPath(id), details);
export const removeTournament = (id: string) => ask<null>(tournamentPath(id), { method: 'DELETE' });

export const fetchOrganizers = (id: string) =>
  ask<TournamentStaff>(`${tournamentPath(id)}/organizers`);
export const invite = (id: string, request: InvitationRequest) =>
  send<InvitationSent>('POST', `${tournamentPath(id)}/invitations`, request);
export const cancelInvitation = (id: string, invitationId: string) =>
  ask<TournamentStaff>(`${tournamentPath(id)}/invitations/${encodeURIComponent(invitationId)}`, {
    method: 'DELETE',
  });
export const removeOrganizer = (id: string, userId: string) =>
  ask<TournamentStaff>(`${tournamentPath(id)}/organizers/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });

/** The invitations waiting for whoever is signed in. */
export const fetchInvitations = () => ask<ReceivedInvitation[]>('/invitations');
export const acceptInvitation = (invitationId: string) =>
  ask<Tournament>(`/invitations/${encodeURIComponent(invitationId)}/accept`, { method: 'POST' });

/** Deletes the account of whoever is signed in, or says which tournaments need them. */
export const removeAccount = async () =>
  verdict(await ask<AccountRemoval>('/account', { method: 'DELETE' }));

const gamesOf = (tournamentId: string) => `${tournamentPath(tournamentId)}/games`;
const gamePath = (tournamentId: string, id: string) => gamesOf(tournamentId) + pathOf(id);

export const fetchGames = (tournamentId: string) => ask<OrganizerGame[]>(gamesOf(tournamentId));
export const editGame = (tournamentId: string, id: string, details: GameDetails) =>
  send<null>('PUT', gamePath(tournamentId, id), details);
export const removeGame = (tournamentId: string, id: string) =>
  ask<null>(gamePath(tournamentId, id), { method: 'DELETE' });
/** Stores a game set up in advance, with a link of its own. */
export const prepareGame = (tournamentId: string, game: PreparedGame) =>
  send<{ id: string }>('POST', gamesOf(tournamentId), game);
const gameLinkPath = (tournamentId: string, id: string) => `${gamePath(tournamentId, id)}/link`;
/** A prepared game's scorekeeper link, which is made, replaced and revoked like a division's. */
export const fetchGameLink = (tournamentId: string, id: string) =>
  ask<GameLink>(gameLinkPath(tournamentId, id));
export const newGameLink = (tournamentId: string, id: string) =>
  ask<null>(gameLinkPath(tournamentId, id), { method: 'POST' });
export const revokeGameLink = (tournamentId: string, id: string) =>
  ask<null>(gameLinkPath(tournamentId, id), { method: 'DELETE' });
/** The live stream of the tournament's games, for `useGameList`. */
export const gamesLivePath = (tournamentId: string) => `/api${gamesOf(tournamentId)}/live`;
/** The live stream of a game's events, for `useLiveGame`. */
export const gameEventsPath = (tournamentId: string, gameId: string) =>
  `/api${gamePath(tournamentId, gameId)}/events`;

/*
 * The public page, which our server finds by the tournament's slug and serves to anyone.
 */
const publicPath = (slug: string) => `/public/tournaments${pathOf(slug)}`;
const publicGamePath = (slug: string, gameId: string) =>
  `${publicPath(slug)}/games${pathOf(gameId)}/events`;

export const fetchPublicTournament = (slug: string) => ask<PublicTournament>(publicPath(slug));
/** The live stream of its games, for `useLiveGameList`. */
export const publicGamesLivePath = (slug: string) => `/api${publicPath(slug)}/games/live`;
/** The live stream of a game's events, for `useLiveGame`. */
export const publicGameEventsPath = (slug: string, gameId: string) =>
  `/api${publicGamePath(slug, gameId)}`;
/**
 * A game's events up to the order `last`, all at once. They never change, so they may
 * come from a cache on the way.
 */
export const fetchStoredEvents = (slug: string, gameId: string, last: number) =>
  ask<GameEvent[]>(`${publicGamePath(slug, gameId)}/${last}`);

const divisionsOf = (tournamentId: string) => `${tournamentPath(tournamentId)}/divisions`;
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

const linksOf = (tournamentId: string) => `${tournamentPath(tournamentId)}/links`;

/** Each division with its scorekeeper link. */
export const fetchLinks = (tournamentId: string) => ask<DivisionLink[]>(linksOf(tournamentId));
/** Makes a division a link, revoking the one it had. */
export const newLink = (tournamentId: string, divisionId: string) =>
  ask<null>(linksOf(tournamentId) + pathOf(divisionId), { method: 'POST' });
export const revokeLink = (tournamentId: string, divisionId: string) =>
  ask<null>(linksOf(tournamentId) + pathOf(divisionId), { method: 'DELETE' });
/** What a scorekeeper link opens, which anyone holding it may ask. */
export const fetchScorekeeperEntry = (token: string) =>
  ask<ScorekeeperEntry>(`/public/links${pathOf(token)}`);

/*
 * What a scorekeeper link lets its holder do with a game of its division.
 */
const linkGamePath = (token: string, gameId: string) =>
  `/public/links${pathOf(token)}/games${pathOf(gameId)}`;

export const registerGame = async (token: string, gameId: string, game: GameRegistration) =>
  verdict(await send<GameRegistrationAnswer>('PUT', linkGamePath(token, gameId), game));

/** For the outbox (state/eventOutbox.ts). */
export const sendGameEvents = async (
  token: string,
  gameId: string,
  events: readonly GameEvent[],
  signal: AbortSignal,
) =>
  verdict(
    await ask<EventBatchAnswer>(`${linkGamePath(token, gameId)}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events }),
      signal,
    }),
  );

/*
 * Who has control of a game, and following it from a scorekeeper link.
 */
/** The live stream of a game's events and of who has control, for a link's holder. */
export const linkEventsPath = (token: string, gameId: string) =>
  `/api${linkGamePath(token, gameId)}/events`;
export const fetchGameControl = (token: string, gameId: string) =>
  ask<GameControl>(`${linkGamePath(token, gameId)}/control`);
export const takeControl = async (token: string, gameId: string) =>
  verdict(
    await ask<TakeControlAnswer>(`${linkGamePath(token, gameId)}/control`, { method: 'POST' }),
  );
/** Says that the phone with control is there. */
export const sayAlive = (token: string, gameId: string, control: number) =>
  send<null>('POST', `${linkGamePath(token, gameId)}/alive`, { control });
/** The game's own scorekeeper link, to share it. */
export const shareGameLink = (token: string, gameId: string) =>
  ask<GameLink>(`${linkGamePath(token, gameId)}/link`, { method: 'POST' });
