import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  advanceClock,
  type GameEvent,
  createInitialState,
  currentWhistle,
  gameReducer,
  lineTeam,
  recordAction,
  replayFrom,
  uid,
  type Action,
  type GameReplay,
} from '@scorekeeper/core';
import {
  AssistCtx,
  CurrentGameCtx,
  DispatchCtx,
  StateCtx,
  TournamentCtx,
  TournamentGameCtx,
} from './gameHooks';
import type { OutboxStatus } from './eventOutbox';
import { useAssistQueue } from '../hooks/useAssistQueue';
import { useHeartbeat } from '../hooks/useHeartbeat';
import { whistle } from '../audio/whistle';
import { loadSoundEnabled } from './uiPreferences';
import { forgetKeptGame, isBeingPlayed, keptGameKey } from './keptGames';
import { loadPersistedGame, persistGame } from './persistence';
import { saveGameToHistory, shouldArchiveGame } from './gameHistory';
import { saveTeam } from './rosterStorage';
import {
  ENTRIES_KEY,
  loadEntries,
  readEntries,
  saveEntry,
  withEntry,
  type EntryNames,
  type TournamentEntry,
} from './tournamentEntries';
import {
  loadTournamentGame,
  markControlLost,
  saveTournamentGame,
  takeTournamentGame,
} from './tournamentGameStorage';
import { ScorerConnection } from './ScorerConnection';
import { useOneTab } from '../hooks/useOneTab';
import { TournamentSender } from './TournamentSender';
import { tournamentsEnabled } from './tournaments';

/** A local game never changes hands, so its control number is always the first. */
const FIRST_CONTROL = 1;

/** An action and what the reducer may not make up: when it was tapped, and an id for its event. */
interface Tap {
  action: Action;
  atMs: number;
  id: string;
  control: number;
}

/** What a game that is not the one in hand has to send beyond what is stored. */
const NO_EVENTS: readonly GameEvent[] = [];

/** Tells apart each turn this phone has had at scoring a game. */
const senderKey = (entry: TournamentEntry | undefined) =>
  entry ? `${entry.gameId}:${entry.control ?? FIRST_CONTROL}` : '';

/**
 * The game in hand is its list of events, and `state` is what they add up to (see
 * gameEvent.ts). Every action but these two goes into the list.
 */
function tapReducer(game: GameReplay, tap: Tap | { load: GameReplay }): GameReplay {
  if ('load' in tap) return tap.load;
  const { action, atMs, id, control } = tap;
  switch (action.type) {
    case 'TICK':
      return advanceClock(game, action.now ?? atMs);
    case 'BACK_TO_CONFIG':
      return replayFrom(gameReducer(game.state, action));
    default:
      return recordAction(game, action, { atMs, id, control });
  }
}

export function GameProvider({ children }: { children: ReactNode }) {
  // The events are persisted to sessionStorage (per-tab, cleared when the tab closes)
  // so that a reload mid-game (or on the end-of-game report) always resumes exactly where
  // the volunteer left off: the game is rebuilt from them, and the heartbeat's first
  // tick counts the time since. BACK_TO_CONFIG leaves an empty list, so reloading the
  // setup screen starts from the defaults, which undoes a setup mistake. A local game
  // being played is also kept in localStorage, for setup to offer once the tab is closed
  // (keptGames.ts).
  const [game, tap] = useReducer(
    tapReducer,
    undefined,
    () => loadPersistedGame() ?? replayFrom(createInitialState()),
  );
  const { state, events } = game;

  const [entries, setEntries] = useState(() => (tournamentsEnabled() ? loadEntries(state.id) : []));
  const entry = entries.find((e) => e.gameId === state.id);
  const inTournament = entry !== undefined;
  const entryRef = useRef(entry);
  entryRef.current = entry;
  const gameIdRef = useRef(state.id);
  gameIdRef.current = state.id;
  const keepEntry = useCallback((next: TournamentEntry) => {
    saveEntry(next);
    setEntries((all) => withEntry(all, next));
  }, []);

  const dispatch = useCallback(
    (action: Action) => {
      const own = entryRef.current;
      if (action.type === 'BACK_TO_CONFIG') forgetKeptGame(gameIdRef.current);
      if (action.type === 'BACK_TO_CONFIG' && own) {
        keepEntry({ ...own, left: true });
        // A clean setup, not one filled in with the tournament's rules and teams.
        tap({ load: replayFrom(createInitialState()) });
      } else tap({ action, atMs: Date.now(), id: uid(), control: own?.control ?? FIRST_CONTROL });
    },
    [keepEntry],
  );

  // A game older than events has no start to be rebuilt from, so it is not kept.
  const kept = !inTournament && events[0]?.action.type === 'START_GAME' && isBeingPlayed(state);
  // Before the archive's effect below: a game that ends leaves its room to its record.
  useEffect(() => {
    persistGame(state.id, events, kept);
  }, [state.id, events, kept]);

  // The archive of past games (localStorage). A game is filed the moment it ends —
  // the scoreline finishing it, or the volunteer leaving it from the header menu
  // (END_GAME) — and re-filed on every later change while it still qualifies, so
  // a correction made from the dashboard (an undone mis-tap, an attribution fixed
  // in the log) reaches the stored report without anyone pressing save.
  //
  // A game that stops qualifying (its final goal undone, or resumed from the
  // report) keeps the record already stored — the last state in which it had
  // ended — and is overwritten again when it ends once more. A game started and
  // never ended at all is never filed. That is also why nothing here ever
  // deletes: the archive is emptied by hand, from the list itself.
  useEffect(() => {
    if (!shouldArchiveGame(state)) return;
    saveGameToHistory(state);
  }, [state]);

  // Roster sync: once a game has actually started, each team's current
  // name/color/players is upserted into the cross-game saved-teams store
  // (localStorage, independent of the sessionStorage game-state above).
  // Gating on phase === 'game' is what makes "a team is only remembered if
  // the game starts with it" true for free — a team edited on the config
  // screen lives only in ConfigScreen's local state until START_GAME, so it
  // never reaches here unless the game actually starts. Re-running whenever
  // config.teams/config.players change also covers mid-game roster edits
  // (the Players dialog dispatches ADD_PLAYER/REMOVE_PLAYER through the
  // reducer into state.config.players).
  // The line team's predefined lines ride along, so a team named for the first time
  // on this screen still gets its lines stored — ConfigScreen can only write them
  // through for a team already in the store, and this is where a new one is created.
  // Passed only for that team: an absent `lines` means "not mine to touch", which is
  // what keeps the other team's from being wiped (see saveTeam).
  const lineTracked = lineTeam(state.config);
  const savedLines = state.config.lines.saved;
  // A tournament's teams are its own, and stay out of the phone's saved ones.
  useEffect(() => {
    if (state.phase !== 'game' || inTournament) return;
    const lines = savedLines;
    saveTeam({
      ...state.config.teams.A,
      players: state.config.players.A,
      ...(lineTracked === 'A' ? { lines } : {}),
    });
    saveTeam({
      ...state.config.teams.B,
      players: state.config.players.B,
      ...(lineTracked === 'B' ? { lines } : {}),
    });
  }, [
    state.phase,
    state.config.teams,
    state.config.players,
    lineTracked,
    savedLines,
    inTournament,
  ]);

  // Warn before closing/refreshing while configuring or mid-game. What is typed on
  // setup, or a game that has not kicked off, is lost with the tab. One being played is
  // offered again on setup, but closing it is still most likely a slip. Phones rarely
  // ask at all. The report screen is exempt — leaving there is fine, and the finished
  // game is in match history.
  useEffect(() => {
    if (state.phase !== 'config' && state.phase !== 'game') return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Legacy browsers require a returnValue to be set to trigger the prompt.
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [state.phase]);

  // Heartbeat while a game is running. The first tick catches a reloaded game up across
  // the reload, and anchors a new one.
  const tick = useCallback(() => dispatch({ type: 'TICK' }), [dispatch]);
  useHeartbeat(state.phase === 'game', tick);

  // Every whistle the app blows comes from one place — currentWhistle — so the audio
  // here and the hand-signal in SignalCard can never drift apart (each whistle is
  // guaranteed to show its sign). It returns an occurrence key that is stable while a
  // blast is current and changes when a new one falls due; the ref plays each once.
  // The baseline is seeded from the mounted state's key, not null, so a reload from
  // sessionStorage mid-occurrence (e.g. mid-pull-window) doesn't replay a stale blast.
  const lastWhistleKey = useRef(currentWhistle(state)?.key ?? null);
  useEffect(() => {
    const w = currentWhistle(state);
    // Muting skips the audio only: the key still moves on, so switching sound back
    // on never replays a whistle that fell due while it was off, and SignalCard
    // shows the hand signal either way.
    if (w && w.key !== lastWhistleKey.current && loadSoundEnabled()) whistle(w.blasts);
    lastWhistleKey.current = w?.key ?? null;
  }, [state]);

  // Keep the screen awake during a game: locking the phone suspends timers and
  // audio, silently breaking the pull/timeout/cap whistles. The lock is released
  // by the browser whenever the tab is hidden, so it must be re-requested on
  // visibilitychange, not just once on mount. Unsupported browsers no-op.
  useEffect(() => {
    if (state.phase !== 'game' || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
      } catch {
        // Denied (low battery, backgrounded tab, etc.) — fail silently.
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !cancelled) void acquire();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    void acquire();
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void lock?.release();
    };
  }, [state.phase]);

  // Delayed gender-ratio reveal: a few seconds after a goal, surface the next ratio.
  const pendingRatio = state.nextRatio !== null && state.assist === 'goalScored';
  useEffect(() => {
    if (!pendingRatio) return;
    const id = setTimeout(() => dispatch({ type: 'REVEAL_NEXT_RATIO' }), 3000);
    return () => clearTimeout(id);
  }, [pendingRatio, dispatch]);

  // What the assistance bar and the signal card are showing. It lives here, with the
  // other timer-driven behaviour, because it *is* a timer: messages take the screen in
  // turn rather than overwriting each other. See useAssistQueue.
  const assist = useAssistQueue(state);

  const goOn = useCallback((closed: GameReplay) => {
    // Up to now first, so that no whistle that fell due while it was closed is blown.
    const next = advanceClock(closed, Date.now());
    lastWhistleKey.current = currentWhistle(next.state)?.key ?? null;
    tap({ load: next });
  }, []);
  const current = useMemo(() => ({ state, dispatch, goOn }), [state, dispatch, goOn]);

  /** The game being opened on purpose here, which takes it from any other tab. */
  const claim = useRef<string | null>(null);
  const [released, setReleased] = useState<string | null>(null);
  /** Stops scoring the game in hand, which goes on somewhere else. */
  const release = useCallback((gameId: string) => {
    setReleased(gameId);
    tap({ load: replayFrom(createInitialState()) });
  }, []);

  const open = useCallback(
    (next: GameReplay, own: TournamentEntry) => {
      const { id } = next.state;
      // The screens ask before leaving a game being played for this one.
      forgetKeptGame(gameIdRef.current);
      // A game just registered has its first event on the server already.
      if (!loadTournamentGame(id))
        saveTournamentGame(id, { events: next.events, confirmed: 1, stop: null });
      claim.current = id;
      setReleased(null);
      keepEntry(own);
      // Going back to a game is not the moment to blow its last whistle again.
      lastWhistleKey.current = currentWhistle(next.state)?.key ?? null;
      tap({ load: next });
    },
    [keepEntry],
  );
  const take = useCallback(
    (next: GameReplay, own: TournamentEntry) => {
      takeTournamentGame(next.state.id, next.events, own.control ?? FIRST_CONTROL);
      open(next, own);
    },
    [open],
  );
  const adopt = useCallback(
    (divisionId: string, token: string, names: EntryNames, gameId?: string) =>
      setEntries((all) => {
        const next = { token, ...names };
        // A prepared game's link is for that game alone, and only it replaces its own.
        const reached = (e: TournamentEntry) =>
          gameId === undefined
            ? !e.ownLink && e.divisionId === divisionId
            : e.ownLink && e.gameId === gameId;
        const old = all.filter(
          (e) =>
            reached(e) &&
            (e.token !== token ||
              e.tournament !== names.tournament ||
              e.division !== names.division),
        );
        for (const e of old) saveEntry({ ...e, ...next });
        return old.length === 0 ? all : all.map((e) => (old.includes(e) ? { ...e, ...next } : e));
      }),
    [],
  );

  const [sent, setSent] = useState<{ key: string; status: OutboxStatus } | null>(null);
  const onStatus = useCallback((key: string, status: OutboxStatus) => setSent({ key, status }), []);
  const sending = sent?.key === senderKey(entry) ? sent.status : null;
  const tournamentGame = useMemo(
    () => (entry ? { entry, events, sending } : null),
    [entry, events, sending],
  );
  // The control number the server says the game in hand has.
  const [heard, setHeard] = useState<{ key: string; control: number } | null>(null);
  const onControl = useCallback((key: string, control: number) => setHeard({ key, control }), []);
  const handedTo = heard?.key === senderKey(entry) ? heard.control : null;
  const scoring = entry && !entry.lost && state.phase !== 'config' ? entry : undefined;

  // Another phone has control. With something still to send, the outbox finds out what
  // the server has of it first, so that only what it has not is listed.
  useEffect(() => {
    if (!entry || state.phase === 'config') return;
    const own = entry.control ?? FIRST_CONTROL;
    const stopped = sending?.stopped;
    const settled = stopped || (loadTournamentGame(entry.gameId)?.confirmed ?? 0) >= events.length;
    const lostTo =
      stopped?.reason === 'wrongControl'
        ? stopped.control
        : handedTo !== null && handedTo > own && settled
          ? handedTo
          : null;
    if (lostTo === null && !entry.lost) return;
    if (lostTo !== null) {
      markControlLost(entry.gameId, lostTo);
      keepEntry({ ...entry, lost: true });
    }
    release(entry.gameId);
  }, [entry, state.phase, events, sending, handedTo, keepEntry, release]);

  useOneTab(scoring?.gameId ?? (kept ? state.id : null), claim, release);
  // Without Web Locks, a local game open in two tabs stays with the one that is used.
  useEffect(() => {
    if (!kept || navigator.locks) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === keptGameKey(state.id) && e.newValue !== null) release(state.id);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [kept, state.id, release]);

  // What another tab does with the games, as taking one over, holds here too.
  useEffect(() => {
    if (!tournamentsEnabled()) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === ENTRIES_KEY) setEntries(readEntries());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const tournament = useMemo(
    () => ({ entries, inTournament, open, adopt, take, released }),
    [entries, inTournament, open, adopt, take, released],
  );

  return (
    <CurrentGameCtx.Provider value={current}>
      <StateCtx.Provider value={state}>
        <DispatchCtx.Provider value={dispatch}>
          <TournamentCtx.Provider value={tournament}>
            <TournamentGameCtx.Provider value={tournamentGame}>
              <AssistCtx.Provider value={assist}>{children}</AssistCtx.Provider>
            </TournamentGameCtx.Provider>
          </TournamentCtx.Provider>
          {scoring && (
            <ScorerConnection key={senderKey(scoring)} entry={scoring} onControl={onControl} />
          )}
          {entries.map((e) => (
            // Another one after taking a game over, which starts from what is stored.
            <TournamentSender
              key={senderKey(e)}
              entry={e}
              events={e.gameId === state.id ? events : NO_EVENTS}
              onStatus={e.gameId === state.id ? onStatus : undefined}
            />
          ))}
        </DispatchCtx.Provider>
      </StateCtx.Provider>
    </CurrentGameCtx.Provider>
  );
}
