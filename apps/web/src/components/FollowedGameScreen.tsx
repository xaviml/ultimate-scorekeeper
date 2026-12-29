import { gameSummary } from '@scorekeeper/core';
import { useEffect, type ReactNode } from 'react';
import { useLiveGame, type StoredEvents } from '../hooks/useLiveGame';
import { useT } from '../i18n/useT';
import { DispatchCtx, StateCtx } from '../state/gameHooks';
import { GameProgressTag } from './GameListRow';
import { PageHeader } from './PageHeader';
import { ReportErrorBoundary } from './ReportErrorBoundary';
import ReportScreen from './ReportScreen';
import { SectionCard } from './SectionCard';
import { bodyText, screenClass } from './ui';

interface Props {
  gameId: string;
  /** The game's stream (see `useLiveGame`). */
  url: string;
  /** How to get its events at once instead, while it is over (see `useLiveGame`). */
  stored?: StoredEvents | null;
  /** Whatever would say that it goes on again is out of reach. */
  lost?: boolean;
  onBack: () => void;
  /** Our server asks for a session that is no longer there. */
  onSignedOut?: () => void;
}

/**
 * A game that another device scores, as it happens: its report, read-only, over the list
 * it was opened from. Nothing in it is only for organizers.
 */
export function FollowedGameScreen(props: Props) {
  const { t } = useT();
  return (
    <ReportErrorBoundary
      fallback={<FollowMessage onBack={props.onBack}>{t('followCannotShow')}</FollowMessage>}
    >
      <Following {...props} />
    </ReportErrorBoundary>
  );
}

function Following({ gameId, url, stored, lost: unwatched, onBack, onSignedOut }: Props) {
  const { t } = useT();
  const { state, newerVersion, end, ...connection } = useLiveGame(gameId, url, stored);
  const lost = connection.lost || unwatched;
  useEffect(() => {
    if (end === 'signedOut') onSignedOut?.();
  }, [end, onSignedOut]);

  if (end === 'deleted') return <FollowMessage onBack={onBack}>{t('followDeleted')}</FollowMessage>;
  if (end === 'notFound')
    return <FollowMessage onBack={onBack}>{t('followNotFound')}</FollowMessage>;

  const problem = newerVersion ? t('followNewerVersion') : lost ? t('liveLost') : null;
  // No event yet, and no way to know whether one is on its way.
  if (state.phase === 'config')
    return <FollowMessage onBack={onBack}>{problem ?? t('followWaiting')}</FollowMessage>;

  return (
    <StateCtx.Provider value={state}>
      <DispatchCtx.Provider value={noopDispatch}>
        <ReportScreen
          mode="followed"
          onBack={onBack}
          notice={
            <>
              <div className="flex justify-center">
                <GameProgressTag summary={gameSummary(state)} atMs={state.clockAnchorMs ?? 0} />
              </div>
              {problem && (
                <p role="status" className={`${bodyText} text-center`}>
                  {problem}
                </p>
              )}
            </>
          }
        />
      </DispatchCtx.Provider>
    </StateCtx.Provider>
  );
}

/** In place of a game that cannot be shown. */
export function FollowMessage({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  const { t } = useT();
  return (
    <div className={screenClass}>
      <PageHeader title={t('reportPageTitle')} backLabel={t('btnBack')} onBack={onBack} />
      <SectionCard>
        <p role="status" className={bodyText}>
          {children}
        </p>
      </SectionCard>
    </div>
  );
}

/** See PastGamesScreen: nothing here may change a game. */
const noopDispatch = () => {};
