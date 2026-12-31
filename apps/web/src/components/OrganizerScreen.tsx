import type { SignInMethods } from '@scorekeeper/contracts';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { usePreservedScroll } from '../hooks/usePreservedScroll';
import { useT } from '../i18n/useT';
import { authClient, fetchSignInMethods, statusOf } from '../state/authClient';
import type { OrganizerRoute } from '../state/route';
import { forgetCodeSent } from '../state/signInCode';
import { DeleteAccount } from './DeleteAccount';
import { PageHeader } from './PageHeader';
import { SectionCard } from './SectionCard';
import { SignInForm } from './SignInForm';
import { TournamentGames } from './TournamentGames';
import { TournamentList } from './TournamentList';
import { TournamentPage } from './TournamentPage';
import { TournamentShare } from './TournamentShare';
import {
  bodyText,
  errorText,
  narrowBody,
  pageBody,
  pageClass,
  pageColumns,
  secondaryButton,
  sideColumn,
} from './ui';

/**
 * The organizers' pages: signing in and their tournaments (/organize), one of those
 * tournaments (/organize/<id>), its games (/organize/<id>/games) and its links
 * (/organize/<id>/share). They are the only ones that know about accounts: the rest of the
 * app never asks for one.
 *
 * Each page stays mounted under the one opened from it, so backing out comes back to it
 * where it was.
 */
export default function OrganizerScreen({
  route,
  onBack,
}: {
  route: OrganizerRoute;
  onBack: () => void;
}) {
  /** The tournament that is open, or null on the list. */
  const openId = route.name === 'organize' ? null : route.id;
  /** Back from Google without having signed in. */
  const failed = route.name === 'organize' && route.failed;
  const { t } = useT();
  const session = authClient.useSession();
  /** Undefined while asking, null when the server does not answer. */
  const [methods, setMethods] = useState<SignInMethods | null>();
  /** Why there is no session any more, unless the organizer signed out. */
  const [ended, setEnded] = useState<'expired' | 'removed' | null>(null);
  /**
   * Whether the session has been asked for once. It is again on every way back to the tab,
   * from reading the code in the mail app too, and the form has to stay as it was.
   */
  const [asked, setAsked] = useState(false);
  if (!asked && !session.isPending) setAsked(true);
  usePreservedScroll(openId !== null);

  const load = useCallback(() => {
    setMethods(undefined);
    void fetchSignInMethods().then(setMethods);
  }, []);
  useEffect(load, [load]);

  // Asked again, the session is no longer there, and the way to sign in takes the page.
  const { refetch } = session;
  const onExpired = useCallback(() => {
    setEnded('expired');
    void refetch();
  }, [refetch]);
  const onRemoved = () => {
    setEnded('removed');
    void refetch();
  };

  if (methods && session.data) {
    const { id, email } = session.data.user;
    return (
      <Fragment key={id}>
        {openId !== null && (
          <Fragment key={openId}>
            <TournamentPage
              id={openId}
              covered={route.name !== 'tournament'}
              onExpired={onExpired}
            />
            {(route.name === 'tournamentGames' || route.name === 'tournamentGame') && (
              <TournamentGames
                tournamentId={openId}
                openGame={route.name === 'tournamentGame' ? route.gameId : null}
                onExpired={onExpired}
              />
            )}
            {route.name === 'tournamentShare' && (
              <TournamentShare tournamentId={openId} onExpired={onExpired} />
            )}
          </Fragment>
        )}
        <div hidden={openId !== null} className={`${pageClass} pb-10`}>
          <PageHeader title={t('organizeTitle')} backLabel={t('guideBackShort')} onBack={onBack} />
          <div className={pageBody}>
            <div className={pageColumns}>
              <TournamentList active={openId === null} onExpired={onExpired} />
              <SectionCard className={sideColumn}>
                <SignedIn
                  email={email}
                  onSignOut={() => {
                    setEnded(null);
                    // Signed in from the email's page, the form never got to forget it.
                    forgetCodeSent();
                  }}
                />
                <DeleteAccount email={email} onRemoved={onRemoved} onExpired={onExpired} />
              </SectionCard>
            </div>
          </div>
        </div>
      </Fragment>
    );
  }

  const content = () => {
    if (methods === undefined || !asked) return <p className={bodyText}>{t('organizeLoading')}</p>;
    if (methods === null)
      return (
        <>
          <p className={bodyText}>{t('organizeUnreachable')}</p>
          <button type="button" className={`${secondaryButton} w-full`} onClick={load}>
            {t('btnRetry')}
          </button>
        </>
      );
    if (!methods.google && !methods.email)
      return <p className={bodyText}>{t('organizeNotSetUp')}</p>;
    return (
      <SignInForm
        methods={methods}
        returnTo={route.name === 'organize' ? { name: 'organize', failed: false } : route}
        problem={failed ? t('organizeFailed') : ended === 'expired' ? t('organizeExpired') : ''}
        notice={ended === 'removed' ? t('accountDeleted') : ''}
      />
    );
  };

  return (
    <div className={`${pageClass} pb-10`}>
      <PageHeader title={t('organizeTitle')} backLabel={t('guideBackShort')} onBack={onBack} />
      <div className={narrowBody}>
        <SectionCard>{content()}</SectionCard>
      </div>
    </div>
  );
}

function SignedIn({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const { t } = useT();
  const [error, setError] = useState(false);
  const signOut = async () => {
    onSignOut();
    setError((await statusOf(authClient.signOut())) !== 200);
  };
  return (
    <>
      <p className="text-sm break-words">{t('organizeSignedIn', { email })}</p>
      <button type="button" className={`${secondaryButton} w-full`} onClick={() => void signOut()}>
        {t('organizeSignOut')}
      </button>
      {error && <p className={errorText}>{t('organizeError')}</p>}
    </>
  );
}
