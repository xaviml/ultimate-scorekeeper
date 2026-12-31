import { useEffect, useRef, useState } from 'react';
import ConfigScreen from './components/ConfigScreen';
import GameScreen from './components/GameScreen';
import GuideScreen from './components/GuideScreen';
import { InstallBanner } from './components/InstallBanner';
import OrganizerScreen from './components/OrganizerScreen';
import PastGamesScreen from './components/PastGamesScreen';
import PublicTournamentScreen from './components/PublicTournamentScreen';
import ReportScreen from './components/ReportScreen';
import ScorekeeperLinkScreen from './components/ScorekeeperLinkScreen';
import SharedGameScreen from './components/SharedGameScreen';
import SignInLinkScreen from './components/SignInLinkScreen';
import StatsGuideScreen from './components/StatsGuideScreen';
import TeamsScreen from './components/TeamsScreen';
import {
  back,
  home,
  navigate,
  replaceOldHash,
  seedHistory,
  undoBack,
  useRoute,
} from './hooks/useRoute';
import { usePreservedScroll } from './hooks/usePreservedScroll';
import { useGame, useGameDispatch, useTournament } from './state/gameHooks';
import { pagesUnder, parseRoute, phaseRoute, type Route } from './state/route';
import { requestTeamsLeave, teamsDraftDirty } from './state/teamsDraft';
import type { GameState } from '@scorekeeper/core';

/** Whether play has begun — leaving before that loses nothing, so it needs no asking. */
const gameStarted = (state: GameState) =>
  state.status !== 'notStarted' && state.status !== 'awaitingStart';

/**
 * The page to open on: the address, unless it names a page the game is not on —
 * the game or its report with no game set up, or setup while a game is running
 * (a reload of an older session, which had no addresses).
 */
function startRoute(route: Route, phase: GameState['phase']): Route {
  if ((route.name === 'game' || route.name === 'report') && phase === 'config')
    return phaseRoute(phase);
  if (route.name === 'setup' && phase !== 'config') return phaseRoute(phase);
  return route;
}

/**
 * Every page has an address (see state/route.ts), and the address decides what is on
 * screen. The game itself is still the reducer's: `phase` says whether one is being
 * set up, played or has been left. The two are kept in step both ways here, so the
 * screens go on dispatching exactly what they always did —
 *
 * - **the game moves, the address follows**: starting a game goes to the game page,
 *   ending or leaving it to the report, "back to the game" back to it, and a new game
 *   home to setup, clearing the pages of the game that is gone off the history (and,
 *   after a tournament game, on to the scorekeeper link it came from);
 * - **the address moves, the game follows**: the browser's back from the report to
 *   the game page is "back to the game", and back from a game in progress is the one
 *   move that asks first — the game page is put back and the screen is told, so it
 *   can close its menu or ask whether to leave (`backRequest`).
 *
 * The setup form and the game stay mounted, hidden, under the pages opened over them
 * (history, the teams and the guides over setup; the guide and the report so far over the
 * game), so a half-filled form or an open game survives the round trip untouched.
 */
export default function App() {
  const state = useGame();
  const dispatch = useGameDispatch();
  useState(() => {
    replaceOldHash();
    const start = startRoute(parseRoute(location.pathname), state.phase);
    // Left as it is, with no page of the app under it: writing it again would lose the
    // hash, and signing in replaces it with a page that puts its own under itself.
    if (start.name === 'signInLink') return;
    // The report of the game in hand is reached from the game, so the game page goes
    // under it: back from a report opened directly is back to the game. A tournament
    // is reached from the list of them in the same way, and so on (`pagesUnder`).
    seedHistory(
      start.name === 'setup'
        ? []
        : start.name === 'report' && state.phase !== 'config'
          ? [{ name: 'game' }, start]
          : [...pagesUnder(start), start],
    );
  });
  const route = useRoute();
  const [backRequest, setBackRequest] = useState(0);

  const routeRef = useRef(route);
  routeRef.current = route;
  const { entries, released } = useTournament();
  const releasedRef = useRef(released);
  releasedRef.current = released;
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const prevGame = useRef({ phase: state.phase, id: state.id });
  useEffect(() => {
    const prev = prevGame.current;
    prevGame.current = { phase: state.phase, id: state.id };
    if (prev.phase === state.phase) return;
    const at = routeRef.current.name;
    if (state.phase === 'config') {
      // After a tournament game, back to its link, where the next one is started.
      // One this phone or tab has had to let go of leads to that game, not to the link.
      const token = entriesRef.current.find((e) => e.gameId === prev.id)?.token;
      const gameId = releasedRef.current === prev.id ? prev.id : undefined;
      home(token === undefined ? undefined : { name: 'scorekeeper', token, gameId });
    } else if (state.phase === 'game') {
      if (at === 'report') back({ name: 'game' });
      else if (at !== 'game') navigate({ name: 'game' });
    } else if (at !== 'report') navigate({ name: 'report' });
  }, [state.phase, state.id]);

  const stateRef = useRef(state);
  stateRef.current = state;
  const prevRoute = useRef(route.name);
  useEffect(() => {
    const prev = prevRoute.current;
    prevRoute.current = route.name;
    const { phase } = stateRef.current;
    // Backing out of the Teams page with unsaved work is the other back that asks:
    // the entry is put back and the page, mounting again over it, asks whether to
    // discard. Pages pushed over it (a guide from its menu) are not leaving it — the
    // draft waits for the way back (see state/teamsDraft.ts).
    if (
      prev === 'teams' &&
      (route.name === 'setup' || route.name === 'report') &&
      teamsDraftDirty()
    ) {
      requestTeamsLeave();
      undoBack();
      return;
    }
    if (route.name === 'game') {
      if (phase === 'report') dispatch({ type: 'BACK_TO_GAME' });
      else if (phase === 'config') navigate({ name: 'setup' }, { replace: true });
    } else if (route.name === 'report') {
      if (phase === 'config') navigate({ name: 'setup' }, { replace: true });
    } else if (route.name === 'setup' && prev !== 'setup') {
      if (phase === 'game') {
        if (gameStarted(stateRef.current)) {
          undoBack();
          setBackRequest((n) => n + 1);
        } else {
          dispatch({ type: 'BACK_TO_CONFIG' });
        }
      } else if (phase === 'report') {
        navigate({ name: 'report' });
      }
    }
  }, [route, dispatch]);

  const phase = state.phase;
  const overlay = (() => {
    switch (route.name) {
      case 'report':
        if (phase === 'report') return <ReportScreen />;
        if (phase === 'game')
          return <ReportScreen mode="live" onBack={() => back({ name: 'game' })} />;
        return null;
      case 'history':
      case 'historyGame':
        return <PastGamesScreen openId={route.name === 'historyGame' ? route.id : null} />;
      case 'shared':
        return <SharedGameScreen linkId={route.linkId} />;
      case 'teams':
        return <TeamsScreen onBack={() => back(phaseRoute(phase))} />;
      case 'guide':
        return <GuideScreen onBack={() => back(phaseRoute(phase))} />;
      case 'statsGuide':
        return <StatsGuideScreen onBack={() => back(phaseRoute(phase))} />;
      case 'signInLink':
        return <SignInLinkScreen />;
      case 'organize':
      case 'tournament':
      case 'tournamentGames':
      case 'tournamentGame':
      case 'tournamentShare':
        return <OrganizerScreen route={route} onBack={() => back(phaseRoute(phase))} />;
      case 'scorekeeper':
        return (
          <ScorekeeperLinkScreen
            key={`${route.token}/${route.gameId ?? ''}`}
            token={route.token}
            gameId={route.gameId}
          />
        );
      case 'publicTournament':
      case 'publicGame':
        return (
          <PublicTournamentScreen
            key={route.slug}
            slug={route.slug}
            openGame={route.name === 'publicGame' ? route.gameId : null}
          />
        );
      default:
        return null;
    }
  })();
  /** Opened from a link by someone who came for what it opens, not looking for an app to install. */
  const readingALink =
    route.name === 'shared' ||
    route.name === 'signInLink' ||
    route.name === 'scorekeeper' ||
    route.name === 'publicTournament' ||
    route.name === 'publicGame';
  usePreservedScroll(overlay !== null);

  // The game stays on screen for the moment between the back gesture from the report
  // and "back to the game" catching up, rather than flashing a blank page.
  const base =
    phase === 'config' ? (
      <ConfigScreen />
    ) : phase === 'game' || route.name === 'game' ? (
      <GameScreen key={state.id} backRequest={backRequest} />
    ) : null;

  return (
    <>
      {phase !== 'game' && !readingALink && <InstallBanner />}
      <div hidden={overlay !== null}>{base}</div>
      {overlay}
    </>
  );
}
