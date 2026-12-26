import { useState } from 'react';
import { useT } from '../i18n/useT';
import { useGame } from '../state/gameHooks';
import { copyText } from '../state/clipboard';
import { logTextLines } from '../state/logText';
import { GameLogTable } from './GameLogTable';
import { Modal } from './Modal';
import { CopyIcon } from './icons';

/**
 * Everything the game recorded, opened from the report's "Point by point" — which
 * tells each point with the corrections already applied (see pointStory.ts in packages/core).
 * This is the record itself, entry for entry and corrections included, in the same
 * table the in-game log dialog uses.
 *
 * Read-only, unlike that dialog: editing the log is fixing a mis-tap in a game
 * still being played, and this door is reached from the report.
 *
 * Its own copy button carries the log and nothing else — the stats tables are
 * what the report's copy button is for, and the two are wanted at different
 * moments (one for the team chat, this one for whoever is reconstructing an
 * incident). Just enough of a header goes with it to say which game it is.
 */
export function FullLogDialog({ onClose }: { onClose: () => void }) {
  const state = useGame();
  const { t } = useT();
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const buildText = () => {
    const name = (id: 'A' | 'B') => state.config.teams[id].name;
    return [
      `${t('appTitle')} — ${t('field', { n: state.config.fieldNumber })}`,
      `${name('A')} ${state.scores.A} — ${state.scores.B} ${name('B')}`,
      '',
      t('fullLogTitle'),
      ...logTextLines(state, state.log, t),
    ].join('\n');
  };

  const copy = async () => {
    const ok = await copyText(buildText());
    setCopyState(ok ? 'copied' : 'failed');
    setTimeout(() => setCopyState('idle'), 2000);
  };

  return (
    <Modal
      title={t('fullLogTitle')}
      onClose={onClose}
      showClose
      headerAction={
        // "Copy" with its glyph, the report's own button in small: one word for one
        // action wherever it appears.
        <button
          data-copy-log
          className="inline-flex items-center gap-1.5 rounded bg-pitch border border-line px-2 py-1.5 text-[11px] font-board uppercase tracking-wide text-chalk active:scale-95"
          onClick={copy}
        >
          <CopyIcon size="w-4 h-4" />
          {copyState === 'copied'
            ? t('copied')
            : copyState === 'failed'
              ? t('copyFailed')
              : t('copyReport')}
        </button>
      }
    >
      <GameLogTable />
    </Modal>
  );
}
