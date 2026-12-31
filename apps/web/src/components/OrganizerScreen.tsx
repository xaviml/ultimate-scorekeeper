import type { SignInMethods } from '@scorekeeper/contracts';
import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react';
import { usePreservedScroll } from '../hooks/usePreservedScroll';
import { useT } from '../i18n/useT';
import { authClient, fetchSignInMethods, statusOf } from '../state/authClient';
import { routePath, type OrganizerRoute, type Route } from '../state/route';
import { DeleteAccount } from './DeleteAccount';
import { PageHeader } from './PageHeader';
import { SectionCard } from './SectionCard';
import { TournamentGames } from './TournamentGames';
import { TournamentList } from './TournamentList';
import { TournamentPage } from './TournamentPage';
import { TournamentShare } from './TournamentShare';
import {
  bodyText,
  errorText,
  fieldLabel,
  inputClass,
  primaryButton,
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
  /** Back from a link or from Google without having signed in. */
  const failed = route.name === 'organize' && route.failed;
  const { t } = useT();
  const session = authClient.useSession();
  /** Undefined while asking, null when the server does not answer. */
  const [methods, setMethods] = useState<SignInMethods | null>();
  /** Why there is no session any more, unless the organizer signed out. */
  const [ended, setEnded] = useState<'expired' | 'removed' | null>(null);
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
                <SignedIn email={email} onSignOut={() => setEnded(null)} />
                <DeleteAccount email={email} onRemoved={onRemoved} onExpired={onExpired} />
              </SectionCard>
            </div>
          </div>
        </div>
      </Fragment>
    );
  }

  const content = () => {
    if (methods === undefined || session.isPending)
      return <p className={bodyText}>{t('organizeLoading')}</p>;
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

function SignInForm({
  methods,
  returnTo,
  problem,
  notice,
}: {
  methods: SignInMethods;
  /** The page that asked to sign in, which signing in leads back to. */
  returnTo: Route;
  /** Why the organizer is here again, if they were signed in or trying to. */
  problem: string;
  /** What has just happened, when it is no problem. */
  notice: string;
}) {
  const { t, lang } = useT();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(problem);
  const urls = {
    callbackURL: routePath(returnTo),
    errorCallbackURL: routePath({ name: 'organize', failed: true }),
  };

  /** Runs one of the ways to sign in, and says whether the server took it. */
  const attempt = async (request: Parameters<typeof statusOf>[0]) => {
    setBusy(true);
    setError('');
    const status = await statusOf(request);
    setBusy(false);
    if (status !== 200) setError(t(status === 429 ? 'organizeTooMany' : 'organizeError'));
    return status === 200;
  };

  const sendLink = async (e: FormEvent) => {
    e.preventDefault();
    const metadata = { language: lang };
    setSent(await attempt(authClient.signIn.magicLink({ email, metadata, ...urls })));
  };

  if (sent)
    return (
      <>
        <p className="text-sm break-words">{t('organizeLinkSent', { email })}</p>
        <button
          type="button"
          className={`${secondaryButton} w-full`}
          onClick={() => setSent(false)}
        >
          {t('organizeOtherEmail')}
        </button>
      </>
    );

  return (
    <>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      <p className={bodyText}>{t('organizeIntro')}</p>
      {methods.google && (
        <button
          type="button"
          className={`${secondaryButton} w-full`}
          disabled={busy}
          onClick={() => void attempt(authClient.signIn.social({ provider: 'google', ...urls }))}
        >
          {t('organizeGoogle')}
        </button>
      )}
      {methods.email && (
        <form className="space-y-3" onSubmit={(e) => void sendLink(e)}>
          <label className="block">
            <span className={fieldLabel}>{t('organizeEmail')}</span>
            <input
              type="email"
              required
              autoComplete="email"
              className={inputClass}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button type="submit" className={`${primaryButton} w-full`} disabled={busy}>
            {t('organizeSendLink')}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
    </>
  );
}
