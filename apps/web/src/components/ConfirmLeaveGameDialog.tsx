import { useT } from '../i18n/useT';
import { Modal } from './Modal';
import { dangerButton, secondaryButton } from './ui';

export function ConfirmLeaveGameDialog({
  message,
  onConfirm,
  onCancel,
}: {
  /** What happens to the game, when it is not simply lost. */
  message?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useT();
  return (
    <Modal title={t('confirmLeaveGameTitle')} onClose={onCancel} size="sm">
      <p className="text-sm text-chalk/80">{message ?? t('confirmLeaveGame')}</p>
      <div className="grid grid-cols-2 gap-3">
        <button className={secondaryButton} onClick={onCancel}>
          {t('btnCancel')}
        </button>
        <button className={dangerButton} onClick={onConfirm}>
          {t('btnLeaveGameConfirm')}
        </button>
      </div>
    </Modal>
  );
}
