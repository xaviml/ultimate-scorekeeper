import { useCallback, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import {
  advanceClock,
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
import { AssistCtx, CurrentGameCtx, DispatchCtx, StateCtx } from './gameHooks';
import { useAssistQueue } from '../hooks/useAssistQueue';
import { whistle } from '../audio/whistle';
import { loadSoundEnabled } from './uiPreferences';
import { loadPersistedGame, persistGame } from './persistence';
import { saveGameToHistory, shouldArchiveGame } from './gameHistory';
import { saveTeam } from './rosterStorage';

/** A game on one phone never changes hands, so its control number is always the first. */
const CONTROL = 1;

/** An action and what the reducer may not make up: when it was tapped, and an id for its event. */
interface Tap {
  action: Action;
  atMs: number;
  id: string;
}

/**
 * The game in hand is its list of events, and `state` is what they add up to (see
 * gameEvent.ts). Every action but these two goes into the list.
 */
function tapReducer(game: GameReplay, { action, atMs, id }: Tap): GameReplay {
  switch (action.type) {
    case 'TICK':
      return advanceClock(game, action.now ?? atMs);
    case 'BACK_TO_CONFIG':
      return replayFrom(gameReducer(game.state, action));
    default:
      return recordAction(game, action, { atMs, id, control: CONTROL });
  }
}

export function GameProvider({ children }: { children: ReactNode }) {
  // The events are persisted to sessionStorage (per-tab, cleared when the tab closes)
  // so a reload mid-game (or on the end-of-game report) always resumes exactly where
  // the volunteer left off: the game is rebuilt from them, and the heartbeat's first
  // tick counts the time since. BACK_TO_CONFIG leaves an empty list, so reloading the
  // setup screen starts from the defaults, which undoes a setup mistake.
  const [game, tap] = useReducer(
    tapReducer,
    undefined,
    () => loadPersistedGame() ?? replayFrom(createInitialState()),
  );
  const { state, events } = game;
  const dispatch = useCallback(
    (action: Action) => tap({ action, atMs: Date.now(), id: uid() }),
    [],
  );

  useEffect(() => {
    persistGame(state.id, events);
  }, [state.id, events]);

  // The archive of past games (localStorage, so it survives the app closing —
  // unlike the sessionStorage game above). A game is filed the moment it ends —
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
  useEffect(() => {
    if (state.phase !== 'game') return;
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
  }, [state.phase, state.config.teams, state.config.players, lineTracked, savedLines]);

  // Warn before closing/refreshing while configuring or mid-game — sessionStorage
  // means a closed tab can't be recovered, so this is the only guard against
  // losing setup or an in-progress game. The report screen is exempt — leaving
  // there is fine, and the finished game is still restorable by reloading.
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

  // Heartbeat while a game is running. The interval is only what prompts a tick —
  // how much game time passes is the wall clock's answer (see TICK), because a
  // browser throttles or suspends timers in a hidden tab. So it also ticks at once:
  // on mount, which catches a reloaded game up across the reload (and anchors a new
  // one), and whenever the page comes back into view, rather than up to a second
  // after the volunteer is looking at it again.
  useEffect(() => {
    if (state.phase !== 'game') return;
    const tick = () => dispatch({ type: 'TICK' });
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    tick();
    const id = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', tick);
    };
  }, [state.phase, dispatch]);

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

  const current = useMemo(() => ({ state, dispatch }), [state, dispatch]);

  return (
    <CurrentGameCtx.Provider value={current}>
      <StateCtx.Provider value={state}>
        <DispatchCtx.Provider value={dispatch}>
          <AssistCtx.Provider value={assist}>{children}</AssistCtx.Provider>
        </DispatchCtx.Provider>
      </StateCtx.Provider>
    </CurrentGameCtx.Provider>
  );
}
