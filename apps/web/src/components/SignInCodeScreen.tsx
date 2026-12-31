import type { SignInCode } from '@scorekeeper/contracts';
import { useCallback, useEffect, useState } from 'react';
import { useT } from '../i18n/useT';
import { authClient, fetchSignInCode, statusOf } from '../state/authClient';
import { copyText } from '../state/clipboard';
import { routePath } from '../state/route';
import { CodeLockIcon, CopyIcon } from './icons';
import { PageHeader } from './PageHeader';
import { SectionCard } from './SectionCard';
import { bodyText, errorText, narrowBody, pageClass, primaryButton, secondaryButton } from './ui';

/**
 * What the button of a sign-in email opens (/sign-in#<token>): the code, to type wherever the
 * organizer asked for it. That is often another device, or on an iPhone the installed app,
 * which shares no session with the browser that opens links.
 *
 * Opening it uses nothing up, because mail scanners and link previews open it first. Only the
 * button that signs in here does.
 */
export default function SignInCodeScreen() {
  const { t } = useT();
  /** Undefined while asking, null when the server does not answer. */
  const [found, setFound] = useState<SignInCode | 'gone' | null>();

  const load = useCallback(() => {
    setFound(undefined);
    void fetchSignInCode(location.hash.slice(1)).then(setFound);
  }, []);
  useEffect(() => {
    load();
    // Another email's link opened over this one changes only the hash.
    window.addEventListener('hashchange', load);
    return () => window.removeEventListener('hashchange', load);
  }, [load]);

  const content = () => {
    if (found === undefined) return <p className={bodyText}>{t('signInCodeLoading')}</p>;
    if (found === null)
      return (
        <>
          <p className={bodyText}>{t('organizeUnreachable')}</p>
          <button type="button" className={`${secondaryButton} w-full`} onClick={load}>
            {t('btnRetry')}
          </button>
        </>
      );
    if (found === 'gone')
      return (
        <>
          <p className={bodyText}>{t('signInCodeGone')}</p>
          <button type="button" className={`${primaryButton} w-full`} onClick={goToOrganize}>
            {t('signInCodeAgain')}
          </button>
        </>
      );
    return <Code {...found} />;
  };

  return (
    <div className={`${pageClass} pb-10`}>
      <PageHeader title={t('organizeTitle')} />
      <div className={narrowBody}>
        <SectionCard>{content()}</SectionCard>
      </div>
    </div>
  );
}

/** Loads the page again, so that the app puts its own pages under it, and the token leaves the history. */
const goToOrganize = () => location.replace(routePath({ name: 'organize', failed: false }));

function Code({ email, code }: SignInCode) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const signIn = async () => {
    setBusy(true);
    setError('');
    const status = await statusOf(authClient.signIn.emailOtp({ email, otp: code }));
    if (status === 200) return goToOrganize();
    setBusy(false);
    // It worked when the page opened: it has been used, or spent on mistakes, since then.
    if (status === 400 || status === 403) setError(t('signInCodeGone'));
    else setError(t(status === 429 ? 'organizeTooMany' : 'organizeError'));
  };

  return (
    <div className="flex flex-col items-center gap-4 py-4 text-center lscape:gap-2 lscape:py-0">
      <span className="text-accent">
        <CodeLockIcon size="w-16 h-16 lscape:w-8 lscape:h-8" />
      </span>
      <div className="space-y-1">
        <h2 className="font-board text-xl font-semibold">{t('signInCodeTitle')}</h2>
        <p className={`${bodyText} break-words`}>{t('signInCodeText', { email })}</p>
      </div>
      <p
        data-sign-in-code
        className="w-full max-w-xs select-all rounded-lg border border-line bg-pitch py-4 pl-[0.2em] lscape:py-1 font-clock text-6xl font-bold tracking-[0.2em] text-accent"
      >
        {code}
      </p>
      <div className="grid w-full max-w-md gap-3 sm:grid-cols-2">
        <button
          type="button"
          className={`${primaryButton} flex items-center justify-center gap-2`}
          onClick={() => void copyText(code).then(setCopied)}
        >
          <CopyIcon size="w-5 h-5" />
          {t(copied ? 'copied' : 'signInCodeCopy')}
        </button>
        <button
          type="button"
          className={secondaryButton}
          disabled={busy}
          onClick={() => void signIn()}
        >
          {t('signInCodeHere')}
        </button>
      </div>
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
    </div>
  );
}
