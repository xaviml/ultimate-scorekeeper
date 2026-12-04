import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import { home } from '../hooks/useRoute';
import { useOnline } from '../hooks/useOnline';
import { useT } from '../i18n/useT';
import { DispatchCtx, StateCtx } from '../state/gameHooks';
import { fetchSharedGame, type FetchedGame } from '../state/shareApi';
import { PageHeader } from './PageHeader';
import ReportScreen from './ReportScreen';
import { SectionCard } from './SectionCard';
import { primaryButton, secondaryButtonOnPitch } from './ui';

/**
 * A game opened from a shared link (#/s/<linkId>), fetched from the share server.
 *
 * A page of its own, not opened from anywhere in the app — so its header carries no
 * way back, only the menu, whose "Start new game" is the door into the app. The game
 * is drawn by the report itself (`mode="shared"`), handed the fetched state through
 * the context the live report reads, with a dispatch that does nothing: nothing here
 * can touch the game this phone is setting up or playing underneath.
 *
 * Not found and could not load are different answers on purpose: telling a reader
 * with no signal that the game does not exist would send them away from a link that
 * works. Coming back online retries by itself.
 */
export default function SharedGameScreen({ linkId }: { linkId: string }) {
  const { t } = useT();
  const online = useOnline();
  const [result, setResult] = useState<FetchedGame | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setResult(null);
    void fetchSharedGame(linkId).then((r) => {
      if (alive) setResult(r);
    });
    return () => {
      alive = false;
    };
  }, [linkId, attempt]);

  // A connection coming back is a retry nobody had to ask for.
  useEffect(() => {
    if (online && result?.kind === 'unreachable') setAttempt((n) => n + 1);
    // Only on the connection changing, not on every failed answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (result?.kind === 'ok') {
    return (
      // A game that passes the shape check but breaks the report somewhere down the
      // page. The likeliest cause is an older copy of the app (a stale install)
      // reading a game saved by a newer one, so it says to update — not that the
      // game does not exist, which would send the reader away from a working link.
      <ReportErrorBoundary fallback={<CannotShow />}>
        <StateCtx.Provider value={result.game}>
          <DispatchCtx.Provider value={noopDispatch}>
            <ReportScreen mode="shared" linkId={linkId} />
          </DispatchCtx.Provider>
        </StateCtx.Provider>
      </ReportErrorBoundary>
    );
  }
  if (result?.kind === 'notFound') return <NotFound />;
  return (
    <SharedPage title={t('reportPageTitle')}>
      {result === null ? (
        <p data-shared-loading className="text-sm text-chalk/60">
          {t('sharedLoading')}
        </p>
      ) : (
        <SectionCard>
          <p data-shared-problem={result.kind} className="text-sm text-chalk/70">
            {t(result.kind === 'newerVersion' ? 'sharedNewerVersion' : 'sharedUnreachable')}
          </p>
          {result.kind === 'unreachable' && (
            <button type="button" className={`${secondaryButtonOnPitch} w-full`} onClick={retry}>
              {t('btnRetry')}
            </button>
          )}
        </SectionCard>
      )}
    </SharedPage>
  );
}

function SharedPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-pitch text-chalk p-4 max-w-2xl mx-auto space-y-4">
      <PageHeader title={title} />
      {children}
    </div>
  );
}

/** The game is there, but this copy of the app cannot draw it. */
function CannotShow() {
  const { t } = useT();
  return (
    <SharedPage title={t('reportPageTitle')}>
      <SectionCard>
        <p data-shared-problem="cannotShow" className="text-sm text-chalk/70">
          {t('sharedCannotShow')}
        </p>
      </SectionCard>
    </SharedPage>
  );
}

/** The link leads nowhere: never existed, deleted by whoever shared it, or expired. */
function NotFound() {
  const { t } = useT();
  return (
    <SharedPage title={t('sharedNotFoundTitle')}>
      <SectionCard>
        <p data-shared-problem="notFound" className="text-sm text-chalk/70">
          {t('sharedNotFound')}
        </p>
        <button type="button" className={`${primaryButton} w-full`} onClick={() => home()}>
          {t('menuNewGame')}
        </button>
      </SectionCard>
    </SharedPage>
  );
}

class ReportErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** See PastGamesScreen: nothing here may change a game. */
const noopDispatch = () => {};
