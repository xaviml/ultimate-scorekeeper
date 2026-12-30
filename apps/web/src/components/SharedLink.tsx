import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/useT';
import { copyText } from '../state/clipboard';
import { CopyIcon, QrIcon } from './icons';
import { Modal } from './Modal';
import { QrCode } from './QrCode';
import { secondaryButton } from './ui';

export type LinkChange = 'renew' | 'revoke';

/** Replacing or revoking a link that works. Whoever hears it asks before doing it. */
export function LinkChanges({ onChange }: { onChange: (change: LinkChange) => void }) {
  const { t } = useT();
  return (
    <div className="flex justify-between gap-3">
      {(['renew', 'revoke'] as const).map((kind) => (
        <button
          key={kind}
          type="button"
          className="min-h-11 font-board text-sm text-chalk/70 underline underline-offset-4"
          onClick={() => onChange(kind)}
        >
          {t(kind === 'renew' ? 'shareRenew' : 'shareRevoke')}
        </button>
      ))}
    </div>
  );
}

/** A link written out, to be copied or shown as a QR code for another phone to read. */
export function SharedLink({ name, url }: { name: string; url: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState<boolean | null>(null);
  const [showQr, setShowQr] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  // A new link has not been copied.
  useEffect(() => setCopied(null), [url]);

  const copy = async () => {
    setCopied(await copyText(url));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 2000);
  };

  return (
    <>
      <p data-link className="break-all text-sm select-all">
        {url}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          className={`${secondaryButton} flex items-center justify-center gap-2`}
          onClick={() => void copy()}
        >
          <CopyIcon size="w-4 h-4" />
          <span aria-live="polite">
            {t(copied === null ? 'copyReport' : copied ? 'copied' : 'copyFailed')}
          </span>
        </button>
        <button
          type="button"
          className={`${secondaryButton} flex items-center justify-center gap-2`}
          onClick={() => setShowQr(true)}
        >
          <QrIcon size="w-4 h-4" />
          {t('shareQr')}
        </button>
      </div>
      {showQr && (
        <Modal title={name} onClose={() => setShowQr(false)} size="sm" showClose>
          <QrCode text={url} label={`${t('shareQr')}: ${name}`} />
          <p className="break-all text-center text-xs text-chalk/60">{url}</p>
        </Modal>
      )}
    </>
  );
}
