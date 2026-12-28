import type { Tournament } from '@scorekeeper/contracts';

/**
 * Whether this build shows tournament mode, which is unfinished: `VITE_TOURNAMENTS=true`
 * when the app is built. Without it nothing leads to its pages, nor do their addresses.
 */
export const tournamentsEnabled = () => import.meta.env.VITE_TOURNAMENTS === 'true';

export type TournamentStatus = 'preparation' | 'inProgress' | 'finished';

/**
 * Where a tournament is on `today`, a calendar day like its own ("2027-04-10"), which
 * compare as text. It is in progress from its first day to its last, both included.
 */
export function tournamentStatus(
  { startsOn, endsOn }: Pick<Tournament, 'startsOn' | 'endsOn'>,
  today: string,
): TournamentStatus {
  if (today < startsOn) return 'preparation';
  return today > endsOn ? 'finished' : 'inProgress';
}

/** What to tell an organizer when our server refuses with `status` (0: it did not answer). */
export function refusalKey(status: number) {
  if (status === 0 || status >= 500) return 'organizeUnreachable';
  if (status === 401) return 'organizeExpired';
  if (status === 404) return 'tournamentNotFound';
  return 'organizeError';
}
