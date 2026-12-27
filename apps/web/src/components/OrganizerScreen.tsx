import type { SignInMethods } from '@scorekeeper/contracts';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useT } from '../i18n/useT';
import { authClient, fetchSignInMethods, statusOf } from '../state/authClient';
import { routePath } from '../state/route';
import { PageHeader } from './PageHeader';
import { SectionCard } from './SectionCard';
import { errorText, fieldLabel, inputClass, primaryButton, secondaryButton } from './ui';

const bodyText = 'text-sm text-chalk/70';

/** Where signing in leads: this page, which then says whether it worked. */
const RETURN_TO = {
  callbackURL: routePath({ name: 'organize', failed: false }),
  errorCallbackURL: routePath({ name: 'organize', failed: true }),
};

/**
 * Where an organizer signs in and out (/organize). It is the only page that needs our
 * server or knows about accounts: the rest of the app never asks for one.
 */
export default function OrganizerScreen({
  failed,
  onBack,
}: {
  /** Back from a link or from Google without having signed in. */
  failed: boolean;
  onBack: () => void;
}) {
  const { t } = useT();
  const session = authClient.useSession();
  /** Undefined while asking, null when the server does not answer. */
  const [methods, setMethods] = useState<SignInMethods | null>();

  const load = useCallback(() => {
    setMethods(undefined);
    void fetchSignInMethods().then(setMethods);
  }, []);
  useEffect(load, [load]);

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
    if (session.data) return <SignedIn email={session.data.user.email} />;
    if (!methods.google && !methods.email)
      return <p className={bodyText}>{t('organizeNotSetUp')}</p>;
    return <SignInForm methods={methods} failed={failed} />;
  };

  return (
    <div className="min-h-dvh bg-pitch text-chalk p-4 max-w-2xl mx-auto space-y-4">
      <PageHeader title={t('organizeTitle')} backLabel={t('guideBackShort')} onBack={onBack} />
      <SectionCard>{content()}</SectionCard>
    </div>
  );
}

function SignedIn({ email }: { email: string }) {
  const { t } = useT();
  const [error, setError] = useState(false);
  const signOut = async () => {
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

function SignInForm({ methods, failed }: { methods: SignInMethods; failed: boolean }) {
  const { t, lang } = useT();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(failed ? t('organizeFailed') : '');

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
    setSent(await attempt(authClient.signIn.magicLink({ email, metadata, ...RETURN_TO })));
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
      <p className={bodyText}>{t('organizeIntro')}</p>
      {methods.google && (
        <button
          type="button"
          className={`${secondaryButton} w-full`}
          disabled={busy}
          onClick={() =>
            void attempt(authClient.signIn.social({ provider: 'google', ...RETURN_TO }))
          }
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
