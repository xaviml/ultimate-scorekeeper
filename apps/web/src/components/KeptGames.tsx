import { useState } from 'react';
import type { GameState } from '@scorekeeper/core';
import { useKeptGames } from '../hooks/useKeptGames';
import { useT } from '../i18n/useT';
import { formatDateTime, formatInGameZone } from '../state/dateFormat';
import { gameStartedAtMs } from '../state/gameHistory';
import { ConfirmDeleteGameDialog } from './ConfirmDeleteGameDialog';
import { GameScoreline } from './GameScoreline';
import { PlayIcon } from './icons';
import { SectionCard } from './SectionCard';
import { primaryButton, secondaryButton } from './ui';

/** On setup, the games that were being played when the app was closed: to go on with, or delete. */
export function KeptGames() {
  const { t } = useT();
  const { games, goOn, discard } = useKeptGames();
  const [deleting, setDeleting] = useState<GameState | null>(null);

  return (
    <>
      {games.map(({ state }) => (
        <SectionCard
          key={state.id}
          data-kept-game={state.id}
          title={t('joinInProgress')}
          icon={<PlayIcon size="w-4 h-4" />}
          action={
            <span className="font-clock text-sm text-chalk/60">
              {formatInGameZone(formatDateTime, gameStartedAtMs(state), state.timeZone, t)}
            </span>
          }
        >
          <GameScoreline teams={state.config.teams} scores={state.scores} />
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className={secondaryButton} onClick={() => setDeleting(state)}>
              {t('keptGameDelete')}
            </button>
            <button type="button" className={primaryButton} onClick={() => void goOn(state.id)}>
              {t('keptGameContinue')}
            </button>
          </div>
        </SectionCard>
      ))}
      {deleting && (
        <ConfirmDeleteGameDialog
          match={`${deleting.config.teams.A.name} ${deleting.scores.A} — ${deleting.scores.B} ${deleting.config.teams.B.name}`}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            discard(deleting.id);
            setDeleting(null);
          }}
        />
      )}
    </>
  );
}
