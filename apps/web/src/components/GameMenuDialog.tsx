import { useT } from '../i18n/useT';
import {
  PlusIcon,
  CrossIcon,
  LineIcon,
  LinkIcon,
  LogIcon,
  PlayersIcon,
  ReportIcon,
  SettingsIcon,
  SetupIcon,
} from './icons';
import { MENU_ICON, MenuRow } from './MenuRow';
import { Modal } from './Modal';

/**
 * Which door off the game this status offers, or null before kickoff — when "Start
 * new game" at the top already goes back to setup, and costs nothing.
 */
export type LeaveKind = 'endGame' | 'openReport';

const LEAVE = {
  endGame: { Icon: CrossIcon, labelKey: 'btnEndGame' },
  openReport: { Icon: ReportIcon, labelKey: 'openReport' },
} as const;

/**
 * The header menu, and the only way off the game screen.
 *
 * It replaced a single header button that changed both its glyph and its
 * destination with the game's status, so what it did was legible only after
 * pressing it. The leave row still varies — that part is genuinely per-status —
 * but it now says where it goes in words, and the two read-only surfaces sit
 * above it. The guide in particular had no door at all once a game was under
 * way, which is exactly when a volunteer discovers they need it.
 */
export function GameMenuDialog({
  leave,
  onNewGame,
  onClose,
  onSetup,
  onSettings,
  onShare,
  onUnsent,
  onReport,
  onRoster,
  onLine,
  onLeave,
}: {
  leave: LeaveKind | null;
  /** Back to setup for another game — asking first, by the caller, while one is being played. */
  onNewGame: () => void;
  onClose: () => void;
  onSetup: () => void;
  /** Sound and vibration — about the phone, so it is here and not in the setup. */
  onSettings: () => void;
  /** The link to a tournament's game, for someone else to watch it or take it over. */
  onShare?: () => void;
  /** What this phone could not send before it took the game back. */
  onUnsent?: () => void;
  /**
   * The report on the game so far, readable mid-game (half-time is exactly when
   * a captain asks). Absent once the game is finished — the leave row is
   * already "Open report" there, and two doors to the same place would only ask
   * which one is different.
   */
  onReport?: () => void;
  /**
   * The roster editor, absent in a game that keeps no roster. It was the leftmost
   * action-row button until the Pass button needed the space — the row is capped
   * at five for a 360px phone, and Roster was the only one on it that just reads,
   * which is exactly what this menu is for.
   */
  onRoster?: () => void;
  /**
   * The line dialog, absent unless line tracking is on. It used to be the second
   * entry of a chooser the Roster button opened; here it is a row of its own,
   * because the menu has height the action row did not and the chooser only
   * existed to fit two doors through one button.
   */
  onLine?: () => void;
  onLeave: () => void;
}) {
  const { t } = useT();
  const leaveRow = leave ? LEAVE[leave] : null;

  return (
    <Modal title={t('menuTitle')} onClose={onClose} size="sm" showClose>
      <div className="flex flex-col gap-2">
        <MenuRow
          primary
          icon={<PlusIcon size={MENU_ICON} />}
          label={t('menuNewGame')}
          onClick={onNewGame}
        />
        <MenuRow
          icon={<SetupIcon size={MENU_ICON} />}
          label={t('menuGameSetup')}
          onClick={onSetup}
        />
        {onShare && (
          <MenuRow
            icon={<LinkIcon size={MENU_ICON} />}
            label={t('menuShareGame')}
            onClick={onShare}
          />
        )}
        {onUnsent && (
          <MenuRow
            icon={<LogIcon size={MENU_ICON} />}
            label={t('unsentTitle')}
            onClick={onUnsent}
          />
        )}
        {onReport && (
          <MenuRow
            icon={<ReportIcon size={MENU_ICON} />}
            label={t('menuReport')}
            onClick={onReport}
          />
        )}
        {/* Above the guide and below the report, with the rest of what only reads.
          Line sits under Roster because it is drawn from it, and it can never
          appear without it — line tracking needs a followed team's roster. */}
        {onRoster && (
          <MenuRow
            icon={<PlayersIcon size={MENU_ICON} />}
            label={t('menuRoster')}
            onClick={onRoster}
          />
        )}
        {onLine && (
          <MenuRow icon={<LineIcon size={MENU_ICON} />} label={t('menuLine')} onClick={onLine} />
        )}
        <MenuRow
          icon={<SettingsIcon size={MENU_ICON} />}
          label={t('settingsTitle')}
          onClick={onSettings}
        />
        {leaveRow && (
          <MenuRow
            icon={<leaveRow.Icon size={MENU_ICON} />}
            label={t(leaveRow.labelKey)}
            onClick={onLeave}
          />
        )}
      </div>
    </Modal>
  );
}
