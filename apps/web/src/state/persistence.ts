import {
  applyEvent,
  createInitialState,
  emptyReplay,
  replayFrom,
  withTeamNameCase,
} from '@scorekeeper/core';
import type { GameConfig, GameEvent, GameReplay, GameState } from '@scorekeeper/core';
import { forgetKeptGame, keepGame, keptSince, type StoredGame } from './keptGames';

const STORAGE_KEY = 'ultimate-scorekeeper:game-events';
/** Where older builds kept the game, as state. Read, never written. */
const LEGACY_KEY = 'ultimate-scorekeeper:game-state';

/** Whether the last game that had to be stored was. If not, what is stored is an older one. */
let persisted = true;

/**
 * Stores the game in hand: what happened, and nothing worked out from it. In the tab, for a
 * reload, and with `keep` where closing the app does not remove it either (keptGames.ts).
 */
export function persistGame(id: string, events: readonly GameEvent[], keep: boolean): void {
  const game: StoredGame = { id, events };
  const text = JSON.stringify(game);
  if (keep) keepGame(id, text);
  else forgetKeptGame(id);
  try {
    sessionStorage.setItem(STORAGE_KEY, text);
    persisted = true;
  } catch {
    /* storage unavailable (private mode, quota, ...) — game still works in-memory */
    persisted = false;
  }
}

export const lastPersistWorked = () => persisted;

/** Forgets the game in hand, so that the app opens on setup and does not offer it there. */
export function forgetPersistedGame(): void {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(LEGACY_KEY);
    if (raw) forgetKeptGame((JSON.parse(raw) as StoredGame).id);
  } catch {
    /* storage unavailable, or no game in it: there is nothing to forget */
  }
}

/**
 * Every stored config, from any build, read back as one this build behaves the same
 * way on. The rule throughout is that a setting added since must come back as
 * whatever that game was already doing — a tab left open across a deploy, or a game
 * filed in the archive months ago, must not change behaviour halfway through or
 * re-render its report differently. The new defaults belong to games set up under
 * the new build, which write the fields themselves.
 *
 * Three deploys are layered here, oldest first:
 *
 * - The "Track game activity" checkbox that `statsMode` replaced: `true` was full
 *   player-level tracking, `false` was nothing.
 * - The four-value `statsMode` (`none`/`game`/`team`/`player`) that the detail +
 *   opt-in-features split replaced. `game` became `teams`; `team` and `player`
 *   became `players`, differing only in whether one team is named. All of them
 *   recorded turnovers, and the two with a roster asked who scored, so those flags
 *   come back on.
 * - `trackTurnoverPlayers`: before it existed a game with a roster always asked who
 *   turned it over.
 *
 * `trackPasses` deliberately has no branch of its own, and that is not an omission:
 * no stored game ever counted passes, and the new default is already `false`, so
 * the plain layering over `createInitialState`'s config below says the true thing.
 * A branch is only needed where the old behaviour and the new default disagree.
 */
/** A stored config's `statsMode` is whatever the build that wrote it used, so it is read as a plain string and narrowed here. */
type StoredConfig = Omit<Partial<GameConfig>, 'statsMode'> & {
  trackPlayers?: boolean;
  statsMode?: string;
};

function migrateStoredConfig(stored: StoredConfig): Partial<GameConfig> {
  let config = stored;
  if (config.statsMode === undefined && typeof config.trackPlayers === 'boolean') {
    config = { ...config, statsMode: config.trackPlayers ? 'player' : 'none', trackedTeam: null };
  }
  // The legacy four-value set. `trackedTeam` is kept as stored for 'team' (the one
  // mode that named a team) and cleared for 'player', which followed both.
  if (config.statsMode === 'game') {
    config = { ...config, statsMode: 'teams', trackedTeam: null, trackTurnovers: true };
  } else if (config.statsMode === 'team' || config.statsMode === 'player') {
    config = {
      ...config,
      statsMode: 'players',
      trackedTeam: config.statsMode === 'team' ? (config.trackedTeam ?? 'A') : null,
      trackTurnovers: true,
      trackGoalPlayers: true,
    };
  }
  if (config.trackTurnovers === undefined) {
    // Anything still unmigrated predates the flag, where tracking at all meant a
    // Turn button; 'none' ignores it either way (see turnoversTracked).
    config = { ...config, trackTurnovers: true };
  }
  if (config.trackGoalPlayers === undefined) {
    config = { ...config, trackGoalPlayers: true };
  }
  if (config.trackTurnoverPlayers === undefined) {
    config = { ...config, trackTurnoverPlayers: true };
  }
  return config as Partial<GameConfig>;
}

/**
 * A stored game read back as a state this build can run.
 *
 * Layered over fresh initial state so a game stored by an older build — a tab left
 * open across a deploy, or a game filed in the archive months ago — comes back with
 * any field added since defaulted rather than undefined. JSON never emits absent
 * keys, so nothing real is lost. `config` is layered the same way for the same
 * reason: it is one stored object, so a config setting added since (waterBreaks,
 * say) would otherwise come back undefined and crash the first reducer that reads
 * through it. `id` falls out of the same rule — a game stored before games had one
 * is handed a fresh one here.
 *
 * Shared with the archive of past games (`gameHistory.ts`) deliberately: both read
 * a whole `GameState` back out of storage, and a report drawn from a state missing
 * a field added since would break in exactly the same way.
 */
export function reviveGameState(stored: GameState): GameState {
  const fresh = createInitialState();
  const game: LegacyGame = {
    ...fresh,
    ...stored,
    // A game stored before team names were cased comes back cased, so a reload
    // or an archived report reads the same as a game started today.
    config: withTeamNameCase({ ...fresh.config, ...migrateStoredConfig(stored.config) }),
  };
  // The undo stack of a game stored before games were events: nothing reads it here.
  delete game.history;
  return game;
}

/** The undo stack games were stored with: some of the state's fields, as they were before each goal. */
type LegacyGame = GameState & { history?: Partial<GameState>[] };

/**
 * TECH DEBT: the game a tab was in when it was last loaded by a build that stored the
 * state. Safe to drop once no tab can still be open from before games were events,
 * except that the tests put the app in the middle of a game through it (`storeGame`).
 */
function loadLegacyGame(): GameReplay | null {
  const raw = sessionStorage.getItem(LEGACY_KEY);
  if (!raw) return null;
  const stored = JSON.parse(raw) as LegacyGame;
  const state = reviveGameState(stored);
  return replayFrom(
    state,
    stored.history?.map((before) => ({ ...state, ...before })),
  );
}

/**
 * The game this tab was in, rebuilt from its events, or null when it was in none. The
 * setup screen counts as none: a reload there always starts from the defaults.
 */
export function loadPersistedGame(): GameReplay | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const stored = raw ? (JSON.parse(raw) as StoredGame) : null;
    const goneOn = stored && keptSince(stored);
    if (goneOn) return goneOn;
    const legacy = loadLegacyGame();
    // The older game stays stored under the ones played since, which have other ids.
    const start = stored && stored.id !== legacy?.state.id ? emptyReplay(stored.id) : legacy;
    const game = stored && start ? stored.events.reduce(applyEvent, start) : start;
    return game?.state.phase === 'config' ? null : game;
  } catch {
    return null;
  }
}
