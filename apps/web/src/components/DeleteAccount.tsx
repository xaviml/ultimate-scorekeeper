import type { AccountRemoval } from '@scorekeeper/contracts';
import { useState } from 'react';
import { navigate } from '../hooks/useRoute';
import { useT } from '../i18n/useT';
import { refusalKey } from '../state/tournaments';
import { removeAccount } from '../state/tournamentsApi';
import { BinIcon, ChevronRightIcon } from './icons';
import { Modal } from './Modal';
import { dangerButton, errorText, secondaryButton } from './ui';

interface Props {
  email: string;
  onRemoved: () => void;
  onExpired: () => void;
}

/** The button that deletes the organizer's account, and the dialog that asks first. */
export function DeleteAccount(props: Props) {
  const { t } = useT();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button
        type="button"
        className="mx-auto flex min-h-11 items-center gap-1.5 px-3 text-xs text-danger active:scale-[0.99]"
        onClick={() => setAsking(true)}
      >
        <BinIcon size="w-3.5 h-3.5" />
        {t('accountDelete')}
      </button>
      {asking && <DeleteAccountDialog {...props} onClose={() => setAsking(false)} />}
    </>
  );
}

function DeleteAccountDialog({
  email,
  onRemoved,
  onExpired,
  onClose,
}: Props & { onClose: () => void }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<number | null>(null);
  const [removal, setRemoval] = useState<AccountRemoval>();

  const confirm = async () => {
    setBusy(true);
    setRefused(null);
    const answer = await removeAccount();
    setBusy(false);
    if (!answer.ok) {
      setRefused(answer.status);
      if (answer.status === 401) onExpired();
      return;
    }
    setRemoval(answer.data);
    if (answer.data.ok) onRemoved();
  };

  if (removal && !removal.ok)
    return (
      <Modal title={t('accountBlockedTitle')} onClose={onClose} size="sm">
        <p role="alert" className="text-sm text-chalk/80">
          {t('accountBlocked')}
        </p>
        <ul>
          {removal.tournaments.map(({ id, name }) => (
            <li key={id} className="border-t border-line first:border-t-0">
              <button
                type="button"
                className="flex min-h-11 w-full items-center gap-3 py-2 text-left active:scale-[0.99]"
                onClick={() => {
                  onClose();
                  navigate({ name: 'tournament', id });
                }}
              >
                <span className="min-w-0 flex-1 break-words font-board leading-tight">{name}</span>
                <span className="shrink-0 text-chalk/40">
                  <ChevronRightIcon size="w-4 h-4" />
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className={`${secondaryButton} w-full`} onClick={onClose}>
          {t('btnOk')}
        </button>
      </Modal>
    );

  return (
    <Modal title={t('accountDeleteTitle')} onClose={onClose} size="sm">
      <p className="text-sm text-chalk/80 break-words">{t('accountDeleteGoes', { email })}</p>
      <p className="text-sm text-chalk/80">{t('accountDeleteStays')}</p>
      {refused !== null && (
        <p role="alert" className={errorText}>
          {t(refusalKey(refused))}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={secondaryButton} onClick={onClose}>
          {t('btnCancel')}
        </button>
        <button
          type="button"
          className={dangerButton}
          // Deleted, it stays so until the page finds that there is no session.
          disabled={busy || removal !== undefined}
          onClick={() => void confirm()}
        >
          {t('accountDeleteButton')}
        </button>
      </div>
    </Modal>
  );
}
