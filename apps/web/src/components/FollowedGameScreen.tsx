import { gameSummary, withTeamNames, type GameState, type TeamNames } from '@scorekeeper/core';
import { useEffect, useMemo, type ReactNode } from 'react';
import { useLiveGame, type StoredEvents } from '../hooks/useLiveGame';
import { useT } from '../i18n/useT';
import { DispatchCtx, StateCtx } from '../state/gameHooks';
import { gameProgress } from '../state/gameList';
import { GameProgressTag } from './GameListRow';
import { LiveGameScreen } from './LiveGameScreen';
import { PageHeader } from './PageHeader';
import { ReportErrorBoundary } from './ReportErrorBoundary';
import ReportScreen from './ReportScreen';
import { SectionCard } from './SectionCard';
import { bodyText, narrowBody, pageClass } from './ui';
import { WatchLink } from './WatchLink';

interface Props {
  gameId: string;
  /** The game's stream (see `useLiveGame`). */
  url: string;
  /** How to get its events at once instead, while it is over (see `useLiveGame`). */
  stored?: StoredEvents | null;
  /** Whatever would say that it goes on again is out of reach. */
  lost?: boolean;
  /** Left out by a page that is not opened from anywhere. */
  onBack?: () => void;
  /** What whoever opened it can do about it, at the foot of the window. */
  bar?: (status: GameState['status']) => ReactNode;
  /**
   * Offers to watch the game's stream: its link as whoever opens the game knows it, until
   * the game's own stream says.
   */
  listedStreamUrl?: string | null;
  /**
   * What its teams are called now, as the list says. Only read with `stored`: a game's own
   * stream says it too.
   */
  listedNames?: TeamNames;
  /** Our server asks for a session that is no longer there. */
  onSignedOut?: () => void;
}

/**
 * A game that another device scores, read-only, over the list it was opened from: live
 * while it goes on (LiveGameScreen) and its report once it is over. Nothing in it is only
 * for organizers.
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

function Following(props: Props) {
  const { gameId, url, stored, lost: unwatched, listedStreamUrl, onBack, onSignedOut } = props;
  const { t } = useT();
  const { state: played, newerVersion, end, ...connection } = useLiveGame(gameId, url, stored);
  const names = stored ? props.listedNames : connection.names;
  const state = useMemo(
    () =>
      names
        ? {
            ...played,
            config: { ...played.config, teams: withTeamNames(played.config.teams, names) },
          }
        : played,
    [played, names],
  );
  const lost = connection.lost || unwatched;
  useEffect(() => {
    if (end === 'signedOut') onSignedOut?.();
  }, [end, onSignedOut]);

  if (end === 'deleted') return <FollowMessage onBack={onBack}>{t('followDeleted')}</FollowMessage>;
  if (end === 'notFound')
    return <FollowMessage onBack={onBack}>{t('followNotFound')}</FollowMessage>;

  const streamUrl = connection.streamUrl !== undefined ? connection.streamUrl : listedStreamUrl;
  const streamed = listedStreamUrl !== undefined && streamUrl;
  const problem = newerVersion ? t('followNewerVersion') : lost ? t('liveLost') : null;
  // No event yet, and no way to know whether one is on its way.
  if (state.phase === 'config')
    return (
      <FollowMessage onBack={onBack} action={streamed && <WatchLink url={streamUrl} words />}>
        {problem ?? t('followWaiting')}
      </FollowMessage>
    );

  const summary = gameSummary(state);
  const atMs = state.clockAnchorMs ?? 0;
  const progress = gameProgress(summary, atMs);
  const over = progress === 'finished' || progress === 'left';
  const watch = streamed && <WatchLink url={streamUrl} words />;
  return (
    <StateCtx.Provider value={state}>
      <DispatchCtx.Provider value={noopDispatch}>
        {over ? (
          <ReportScreen
            mode="followed"
            onBack={onBack}
            notice={
              <>
                <div className="relative flex min-h-6 items-center justify-center">
                  <GameProgressTag summary={summary} atMs={atMs} />
                  {watch && <div className="absolute -top-2.5 right-0">{watch}</div>}
                </div>
                {problem && (
                  <p role="status" className={`${bodyText} text-center`}>
                    {problem}
                  </p>
                )}
              </>
            }
          />
        ) : (
          <LiveGameScreen onBack={onBack} watch={watch} problem={problem} />
        )}
        {props.bar?.(state.status)}
      </DispatchCtx.Provider>
    </StateCtx.Provider>
  );
}

/** In place of a game that cannot be shown. */
export function FollowMessage({
  onBack,
  action,
  children,
}: {
  onBack?: () => void;
  action?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useT();
  return (
    <div className={`${pageClass} pb-10`}>
      <PageHeader title={t('reportPageTitle')} backLabel={t('btnBack')} onBack={onBack} />
      <div className={narrowBody}>
        <SectionCard>
          <p role="status" className={bodyText}>
            {children}
          </p>
          {action}
        </SectionCard>
      </div>
    </div>
  );
}

/** See PastGamesScreen: nothing here may change a game. */
const noopDispatch = () => {};
