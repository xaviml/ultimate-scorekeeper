import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameReplay } from '@scorekeeper/core';
import { useCurrentGame } from '../state/gameHooks';
import { forgetKeptGame, loadKeptGames } from '../state/keptGames';
import { readEntries } from '../state/tournamentEntries';
import { gamesOpenInTabs } from './useOneTab';

/**
 * The local games that were being played when the app was closed, for setup to offer. One
 * that another tab is scoring is not among them.
 *
 * They are looked up again when the page comes back into view, since a tab that is closed
 * tells nobody, and when another tab adds or removes one.
 */
export function useKeptGames() {
  const { goOn: open } = useCurrentGame();
  const [games, setGames] = useState<GameReplay[]>([]);

  const latest = useRef(0);
  const refresh = useCallback(() => {
    const turn = ++latest.current;
    const entries = readEntries();
    const kept = loadKeptGames().filter(({ state }) =>
      entries.every(({ gameId }) => gameId !== state.id),
    );
    if (kept.length === 0 || !navigator.locks) return setGames(kept);
    void gamesOpenInTabs().then((inTabs) => {
      if (turn === latest.current) setGames(kept.filter(({ state }) => !inTabs.has(state.id)));
    });
  }, []);

  useEffect(() => {
    refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    // Not with every tap of a game being scored in another tab.
    const onStorage = (e: StorageEvent) => {
      if (e.oldValue === null || e.newValue === null) refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, [refresh]);

  /** Asks again first: another tab may have opened or ended it since it was offered. */
  const goOn = async (gameId: string) => {
    const inTabs = await gamesOpenInTabs();
    const game = loadKeptGames().find(({ state }) => state.id === gameId);
    if (game && !inTabs.has(gameId)) open(game);
    else refresh();
  };
  const discard = (gameId: string) => {
    forgetKeptGame(gameId);
    refresh();
  };
  return { games, goOn, discard };
}
