import { useCallback, useEffect } from 'react';
import { useAnswer } from '../hooks/useAnswer';
import { useT } from '../i18n/useT';
import { fetchScorekeeperEntry } from '../state/tournamentsApi';
import { PageHeader } from './PageHeader';
import { SectionCard } from './SectionCard';
import { bodyText, narrowBody, pageClass, secondaryButton } from './ui';

/** Nobody signs in here, so there is no session to run out. */
const noSession = () => {};

/**
 * What a scorekeeper link opens (/join/<token>): for now, which tournament and division it
 * is for. Like the public page it is not opened from anywhere in the app, so it has no way
 * back, only the menu.
 */
export default function ScorekeeperLinkScreen({ token }: { token: string }) {
  const { t } = useT();
  const load = useCallback(() => fetchScorekeeperEntry(token), [token]);
  const { answer, retry } = useAnswer(load, noSession);

  // A connection coming back is a retry nobody had to ask for.
  const unreachable = answer?.ok === false && (answer.status === 0 || answer.status >= 500);
  useEffect(() => {
    if (!unreachable) return;
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [unreachable, retry]);

  const content = () => {
    if (!answer) return <p className={bodyText}>{t('joinLoading')}</p>;
    if (!answer.ok) {
      const { status } = answer;
      if (status === 404) return <p className={bodyText}>{t('joinNotFound')}</p>;
      return (
        <>
          <p className={bodyText}>{t(status === 429 ? 'joinTooMany' : 'organizeUnreachable')}</p>
          <button type="button" className={`${secondaryButton} w-full`} onClick={retry}>
            {t('btnRetry')}
          </button>
        </>
      );
    }
    const { tournament, division, revoked } = answer.data;
    return (
      <>
        <p className="break-words font-board text-lg leading-tight">{tournament}</p>
        <p className={`${bodyText} break-words`}>
          {t('division')}: {division}
        </p>
        <p role={revoked ? 'alert' : undefined} className="text-sm">
          {t(revoked ? 'joinRevoked' : 'joinSoon')}
        </p>
      </>
    );
  };

  return (
    <div className={`${pageClass} pb-10`}>
      <PageHeader title={t('joinTitle')} />
      <div className={narrowBody}>
        <SectionCard>{content()}</SectionCard>
      </div>
    </div>
  );
}
