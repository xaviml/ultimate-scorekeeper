import type { SignInMethods } from '@scorekeeper/contracts';
import { useState, type FormEvent } from 'react';
import { navigate } from '../hooks/useRoute';
import { useT } from '../i18n/useT';
import { authClient, statusOf } from '../state/authClient';
import { routePath, type Route } from '../state/route';
import { codeSentTo, forgetCodeSent, rememberCodeSent } from '../state/signInCode';
import { bodyText, errorText, fieldLabel, inputClass, primaryButton, secondaryButton } from './ui';

const CODE_LENGTH = 6;

/** Signing in, with Google or with a code sent by email: first the address, then the code. */
export function SignInForm({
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
  const [email, setEmail] = useState(() => codeSentTo() ?? '');
  /** Whether a code has been sent to `email`. */
  const [sent, setSent] = useState(email !== '');
  const [code, setCode] = useState('');
  /** Whether the code sent is another one, asked for from the second step. */
  const [resent, setResent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(problem);

  /** Runs one step of signing in, and says whether the server took it. */
  const attempt = async (
    request: Parameters<typeof statusOf>[0],
    refusals: Record<number, string> = {},
  ) => {
    setBusy(true);
    setError('');
    const status = await statusOf(request);
    setBusy(false);
    if (status !== 200)
      setError(refusals[status] ?? t(status === 429 ? 'organizeTooMany' : 'organizeError'));
    return status === 200;
  };

  const sendCode = async () => {
    const headers = { 'Accept-Language': lang };
    const request = authClient.emailOtp.sendVerificationOtp(
      { email, type: 'sign-in' },
      { headers },
    );
    if (!(await attempt(request))) return false;
    rememberCodeSent(email);
    setSent(true);
    setCode('');
    return true;
  };

  const enterCode = async (e: FormEvent) => {
    e.preventDefault();
    const request = authClient.signIn.emailOtp({ email, otp: code });
    const refusals = { 400: t('organizeWrongCode'), 403: t('organizeSpentCode') };
    if (!(await attempt(request, refusals))) return;
    // The session is asked for by itself, and takes the page.
    forgetCodeSent();
    navigate(returnTo, { replace: true });
  };

  const alert = error && (
    <p role="alert" className={errorText}>
      {error}
    </p>
  );

  if (sent)
    return (
      <form className="space-y-3" onSubmit={(e) => void enterCode(e)}>
        <p className="text-sm break-words">{t('organizeCodeSent', { email })}</p>
        <label className="block">
          <span className={fieldLabel}>{t('organizeCode')}</span>
          <input
            autoFocus
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern={`[0-9]{${CODE_LENGTH}}`}
            title={t('organizeCodeHint')}
            className="h-16 w-full rounded-md border border-line bg-pitch pl-[0.35em] text-center font-clock text-4xl font-bold tracking-[0.35em] text-chalk focus:border-accent focus:outline-none"
            value={code}
            // Pasted, it can come with spaces around or in the middle.
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
          />
        </label>
        {alert}
        {resent && !error && (
          <p role="status" className="text-sm">
            {t('organizeCodeResent')}
          </p>
        )}
        <button type="submit" className={`${primaryButton} w-full`} disabled={busy}>
          {t('organizeEnter')}
        </button>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            className={secondaryButton}
            disabled={busy}
            onClick={() => void sendCode().then(setResent)}
          >
            {t('organizeResend')}
          </button>
          <button
            type="button"
            className={secondaryButton}
            disabled={busy}
            onClick={() => {
              forgetCodeSent();
              setSent(false);
              setResent(false);
              setCode('');
              setError('');
            }}
          >
            {t('organizeOtherEmail')}
          </button>
        </div>
      </form>
    );

  const googleUrls = {
    callbackURL: routePath(returnTo),
    errorCallbackURL: routePath({ name: 'organize', failed: true }),
  };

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
          onClick={() =>
            void attempt(authClient.signIn.social({ provider: 'google', ...googleUrls }))
          }
        >
          {t('organizeGoogle')}
        </button>
      )}
      {methods.email && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void sendCode();
          }}
        >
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
            {t('organizeSendCode')}
          </button>
        </form>
      )}
      {alert}
    </>
  );
}
