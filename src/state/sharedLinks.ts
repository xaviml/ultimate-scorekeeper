/**
 * Which games this phone has a link for — the record that makes it one link per
 * game. Keyed by `GameState.id`, in localStorage beside the match history, so a game
 * shared from its report and later from match history is the same link.
 *
 * This is deliberately **not** part of the game. The game is what gets uploaded and
 * what every recipient downloads, and the edit token must reach nobody: it is what
 * lets this phone, and only this phone, update or delete the link. A recipient never
 * has a record here: the shared page shares on the link it was opened from.
 *
 * Nothing here throws (storage can be unavailable or full); a link that could not be
 * remembered just means the next share creates another one.
 */
const STORAGE_KEY = 'ultimate-scorekeeper:shared-links';

export interface SharedLink {
  /** The short id in the link, `#/s/<linkId>`. */
  linkId: string;
  /** The edit token, on the phone that created the link only. */
  token?: string;
  /** `payloadFingerprint` of what was last uploaded, so an unchanged game is not uploaded again. */
  fingerprint?: string;
}

function readAll(): Record<string, SharedLink> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SharedLink>) : {};
  } catch {
    return {};
  }
}

function writeAll(all: Record<string, SharedLink>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable — see above */
  }
}

export function loadSharedLink(gameId: string): SharedLink | null {
  return readAll()[gameId] ?? null;
}

export function saveSharedLink(gameId: string, link: SharedLink): void {
  writeAll({ ...readAll(), [gameId]: link });
}
