import { useState } from 'react';
import { navigate } from '../hooks/useRoute';
import { useT } from '../i18n/useT';
import { fetchSignInMethods } from '../state/authClient';
import { PageHeader } from './PageHeader';
import { SectionCard } from './SectionCard';
import { bodyText, errorText, narrowBody, pageClass, primaryButton } from './ui';

/**
 * What the link of a sign-in email opens (/sign-in#token=…). Better Auth's address uses
 * the link as soon as it is fetched, so it is only gone to when the button is pressed:
 * mail scanners and link previews open this page too, and must not spend the link.
 *
 * The hash is that address's query, as the server wrote it (apps/server/src/signIn.ts).
 * The server checks it, opens the session and leads to the page that asked to sign in,
 * or to /organize/failed.
 */
export default function SignInLinkScreen() {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [unreachable, setUnreachable] = useState(false);

  const signIn = async () => {
    setBusy(true);
    setUnreachable(false);
    // Asked first, because leaving without a connection ends on the browser's error page.
    if (!(await fetchSignInMethods())) {
      setUnreachable(true);
      setBusy(false);
      return;
    }
    // Read now: another link pasted over this one changes only the hash.
    const link = location.hash.slice(1);
    // Either way this entry is replaced, so the token does not stay in the history.
    if (new URLSearchParams(link).has('token'))
      location.replace(`/api/auth/magic-link/verify?${link}`);
    else navigate({ name: 'organize', failed: true }, { replace: true });
  };

  return (
    <div className={`${pageClass} pb-10`}>
      <PageHeader title={t('organizeTitle')} />
      <div className={narrowBody}>
        <SectionCard>
          <p className={bodyText}>{t('signInLinkText')}</p>
          <button
            type="button"
            className={`${primaryButton} w-full`}
            disabled={busy}
            onClick={() => void signIn()}
          >
            {t('signInLinkButton')}
          </button>
          {unreachable && (
            <p role="alert" className={errorText}>
              {t('organizeUnreachable')}
            </p>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
