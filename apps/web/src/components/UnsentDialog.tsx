import { useMemo, useState } from 'react';
import type { GameEvent } from '@scorekeeper/core';
import { useT } from '../i18n/useT';
import { copyText } from '../state/clipboard';
import type { OutboxStop } from '../state/eventOutbox';
import type { UnsentList } from '../state/tournamentGameStorage';
import { isTapped, unsentActions } from '../state/unsentActions';
import { CopyIcon } from './icons';
import { Modal } from './Modal';
import { bodyText, primaryButton, secondaryButton } from './ui';

/** Why they will not be sent, and what to do about it. */
function reasonKey(stop: OutboxStop) {
  if (stop.reason === 'wrongControl') return 'unsentControl';
  if (stop.reason === 'noSuchGame') return 'unsentRemoved';
  if (stop.reason === 'rejected' && (stop.status === 404 || stop.status === 410))
    return 'unsentRevoked';
  return 'unsentRefused';
}

/**
 * The actions of a tournament game that our server will not get, to read out or copy to
 * whoever is to have them.
 */
export function UnsentDialog({
  gameId,
  events,
  confirmed,
  stop,
  onClose,
}: {
  gameId: string;
  /** All of the game's, in order. */
  events: readonly GameEvent[];
  /** The server has those up to this order. */
  confirmed: number;
  stop: OutboxStop;
  onClose: () => void;
}) {
  const { t } = useT();
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const { state, lines } = useMemo(
    () => unsentActions(gameId, events, confirmed, t),
    [gameId, events, confirmed, t],
  );
  const { teams } = state.config;
  const game = `${teams.A.name} ${state.scores.A} — ${state.scores.B} ${teams.B.name}`;
  const why = t(reasonKey(stop));
  const texts = lines.map((l) => (l.times > 1 ? `${l.text} ×${l.times}` : l.text));

  const copy = async () => {
    const text = [
      `${t('field', { n: state.config.fieldNumber })} · ${game}`,
      t('unsentTitle'),
      ...lines.map((line, i) => `  [${line.clock}] ${texts[i]}`),
    ].join('\n');
    setCopyState((await copyText(text)) ? 'copied' : 'failed');
    setTimeout(() => setCopyState('idle'), 2000);
  };

  return (
    <Modal title={t('unsentTitle')} onClose={onClose} showClose>
      <p className={bodyText}>{why}</p>
      <div>
        <p className="break-words font-board text-lg font-bold leading-tight">{game}</p>
        <p className="text-xs text-chalk/60">{t('unsentScore')}</p>
      </div>
      <ol data-unsent className="divide-y divide-line border-y border-line">
        {lines.map((line, i) => (
          <li key={i} className="flex gap-3 py-2 text-sm">
            <span className="shrink-0 font-clock text-chalk/60 tabular-nums">{line.clock}</span>
            <span className="min-w-0 break-words">{texts[i]}</span>
          </li>
        ))}
      </ol>
      <button
        type="button"
        className={`${primaryButton} flex w-full items-center justify-center gap-2`}
        onClick={copy}
      >
        <CopyIcon size="w-4 h-4" />
        {t(
          copyState === 'copied' ? 'copied' : copyState === 'failed' ? 'copyFailed' : 'copyReport',
        )}
      </button>
    </Modal>
  );
}

/** Why the lists a phone is left with after losing control were not sent. */
const TAKEN_OVER = { reason: 'wrongControl', control: 1 } as const;

/** A button for each list of a game that another phone took over, which opens it. */
export function UnsentLists({ gameId, lists }: { gameId: string; lists: readonly UnsentList[] }) {
  const { t } = useT();
  const [shown, setShown] = useState<UnsentList | null>(null);
  return (
    <>
      {lists.map((list, i) => (
        <button
          key={i}
          type="button"
          className={`${secondaryButton} w-full`}
          onClick={() => setShown(list)}
        >
          {t('syncStopped', { n: list.events.slice(list.confirmed).filter(isTapped).length })}
        </button>
      ))}
      {shown && (
        <UnsentDialog
          gameId={gameId}
          events={shown.events}
          confirmed={shown.confirmed}
          stop={TAKEN_OVER}
          onClose={() => setShown(null)}
        />
      )}
    </>
  );
}
