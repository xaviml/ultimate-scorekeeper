import { useCallback, useEffect, useRef, useState } from 'react';
import { replayGame, type GameReplay, type GameState } from '@scorekeeper/core';
import { navigate } from '../hooks/useRoute';
import { useT } from '../i18n/useT';
import { useCurrentGame, useTournament } from '../state/gameHooks';
import { newGameAsksFirst } from '../state/newGame';
import type { EntryNames } from '../state/tournamentEntries';
import { loadTournamentGame, unsentLists } from '../state/tournamentGameStorage';
import { fetchGameControl, linkEventsPath, takeControl } from '../state/tournamentsApi';
import { FollowedGameScreen } from './FollowedGameScreen';
import { Modal } from './Modal';
import { UnsentLists } from './UnsentDialog';
import {
  bodyText,
  bottomBarLook,
  dangerButton,
  errorText,
  primaryButton,
  secondaryButton,
} from './ui';

/** How often it asks whether the phone scoring is still there. */
const ASK_MS = 10_000;

type Problem = 'takeControlFailed' | 'takeControlFinished' | 'followNewerVersion';

/**
 * A game that another phone is scoring, opened from a scorekeeper link: live, with the way
 * to take it over. Nobody is asked for a name.
 */
export function WatchedGame({
  token,
  gameId,
  slug,
  names,
  ownLink,
  onBack,
}: {
  token: string;
  gameId: string;
  /** The tournament's, for the game's public address. */
  slug: string;
  names: EntryNames;
  /** The link is this game's own, rather than its division's. */
  ownLink: boolean;
  onBack?: () => void;
}) {
  const { t } = useT();
  const current = useCurrentGame();
  const tournament = useTournament();
  /** Undefined while our server has not said. */
  const [online, setOnline] = useState<boolean>();
  const [asking, setAsking] = useState(false);
  const [taking, setTaking] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const here = useRef(true);

  const ask = useCallback(async () => {
    const answer = await fetchGameControl(token, gameId);
    if (here.current) setOnline(answer.ok ? answer.data.online : undefined);
  }, [token, gameId]);
  useEffect(() => {
    here.current = true;
    void ask();
    const timer = setInterval(() => void ask(), ASK_MS);
    return () => {
      here.current = false;
      clearInterval(timer);
    };
  }, [ask]);

  const take = async () => {
    setTaking(true);
    setProblem(null);
    const answer = await takeControl(token, gameId);
    if (!here.current) return;
    setTaking(false);
    setAsking(false);
    if (!answer.ok) return setProblem('takeControlFailed');
    const { data } = answer;
    if (!data.ok)
      return setProblem(data.reason === 'finished' ? 'takeControlFinished' : 'followNewerVersion');
    let game: GameReplay;
    try {
      game = replayGame(gameId, data.events);
    } catch {
      return setProblem('followNewerVersion');
    }
    const { control, divisionId } = data;
    tournament.take(game, {
      gameId,
      token,
      divisionId,
      slug,
      control,
      ...names,
      ...(ownLink && { ownLink }),
    });
    navigate({ name: 'game' }, { replace: true });
    // A game left from the menu is on its report, which is reached from the game.
    if (game.state.phase === 'report') navigate({ name: 'report' });
  };

  const offline = online === false && (
    <p role="alert" className="text-sm text-signal">
      {t('takeControlOffline')}
    </p>
  );
  const leaves = newGameAsksFirst(current.state);
  // This phone was scoring it until another took it over.
  const lost = tournament.entries.some((e) => e.gameId === gameId && e.lost);

  const bar = (status: GameState['status']) => {
    const lists = unsentLists(loadTournamentGame(gameId));
    const over = status === 'finished';
    if (over && lists.length === 0) return null;
    return (
      <div
        data-take-control
        className={`sticky bottom-0 z-20 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${bottomBarLook}`}
      >
        <div className="mx-auto max-w-2xl space-y-2">
          {!over && lost && (
            <p role="status" className="text-center text-sm font-semibold">
              {t('watchingOther')}
            </p>
          )}
          {!over && offline}
          {problem && (
            <p role="alert" className={errorText}>
              {t(problem)}
            </p>
          )}
          <UnsentLists gameId={gameId} lists={lists} />
          {!over && (
            <button
              type="button"
              className={`${primaryButton} w-full`}
              onClick={() => {
                setProblem(null);
                setAsking(true);
                void ask();
              }}
            >
              {t('takeControl')}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <FollowedGameScreen
        gameId={gameId}
        url={linkEventsPath(token, gameId)}
        onBack={onBack}
        bar={bar}
      />
      {asking && (
        <Modal title={t('takeControlTitle')} onClose={() => setAsking(false)} size="sm">
          <p className={bodyText}>{t('takeControlConfirm')}</p>
          {offline}
          {leaves && <p className={bodyText}>{t('takeControlLeaves')}</p>}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className={secondaryButton} onClick={() => setAsking(false)}>
              {t('btnCancel')}
            </button>
            <button
              type="button"
              className={leaves ? dangerButton : primaryButton}
              disabled={taking}
              onClick={() => void take()}
            >
              {t('takeControl')}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
