import { useState } from 'react';
import { useT } from '../i18n/useT';
import { loadGameHistory, shouldArchiveGame } from '../state/gameHistory';
import { forgetPersistedGame, lastPersistWorked, loadPersistedGame } from '../state/persistence';
import { parseRoute, phaseRoute, routePath } from '../state/route';
import { readEntries } from '../state/tournamentEntries';
import { loadTournamentGame } from '../state/tournamentGameStorage';
import { ConfirmLeaveGameDialog } from './ConfirmLeaveGameDialog';
import { SectionCard } from './SectionCard';
import { bodyText, narrowBody, pageClass, primaryButton, secondaryButton } from './ui';
import type { GameReplay } from '@scorekeeper/core';

/**
 * In place of the whole app when a screen, or `GameProvider`, throws while rendering. It is
 * outside every provider but the language's, so it can use neither the game's context nor
 * anything that does (PageHeader and its menu): what it knows of the game is what is stored.
 *
 * The tap that broke the app may be the one thing not stored, since a render that throws
 * never gets to its effects. That is also what lets a reload get past it.
 */
export function CrashScreen({ reload = () => location.reload() }: { reload?: () => void }) {
  const { t } = useT();
  const [game] = useState(loadPersistedGame);
  const [leaving, setLeaving] = useState(false);

  const openAt = (path: string, state: unknown) => {
    history.replaceState(state, '', path);
    reload();
  };
  const onReload = () =>
    // To the game itself: the page that broke may be another, opened over it.
    game ? openAt(routePath(phaseRoute(game.state.phase)), history.state) : reload();
  const openSetup = () => {
    forgetPersistedGame();
    openAt(routePath({ name: 'setup' }), { idx: 0 });
  };

  return (
    <div className={`${pageClass} pb-10`}>
      <div className={narrowBody}>
        <SectionCard role="alert" data-crash title={t('crashTitle')}>
          <p className={bodyText}>{t('crashMessage')}</p>
          {game && lastPersistWorked() && <p className="text-sm">{t('crashGameKept')}</p>}
          <button type="button" className={`${primaryButton} w-full`} onClick={onReload}>
            {t('btnReload')}
          </button>
          {game && <p className={`${bodyText} pt-2`}>{t('crashAgain')}</p>}
          {(game || parseRoute(location.pathname).name !== 'setup') && (
            <button
              type="button"
              className={`${secondaryButton} w-full`}
              onClick={() => (game ? setLeaving(true) : openSetup())}
            >
              {t(game ? 'btnOpenWithoutGame' : 'btnGoToSetup')}
            </button>
          )}
        </SectionCard>
      </div>
      {game && leaving && (
        <ConfirmLeaveGameDialog
          message={
            staysToBeSent(game)
              ? t('crashLeaveTournament')
              : isFiled(game)
                ? t('crashLeaveFiled')
                : undefined
          }
          onCancel={() => setLeaving(false)}
          onConfirm={openSetup}
        />
      )}
    </div>
  );
}

/** Whether it is a tournament's and all of it is stored apart from this tab. */
function staysToBeSent({ state, events }: GameReplay): boolean {
  return (
    readEntries().some((entry) => entry.gameId === state.id) &&
    (loadTournamentGame(state.id)?.events.length ?? 0) >= events.length
  );
}

/** Whether match history has it as it ended. */
function isFiled({ state }: GameReplay): boolean {
  return (
    shouldArchiveGame(state) &&
    loadGameHistory().some((g) => g.id === state.id && g.log.length === state.log.length)
  );
}
