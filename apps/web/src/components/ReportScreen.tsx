import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { useShareGame, type ShareAction, type ShareStatus } from '../hooks/useShareGame';
import { useT, type TFunc } from '../i18n/useT';
import { useGame, useGameDispatch } from '../state/gameHooks';
import { gameLoser, sortPlayerStatLines, teamStats } from '@scorekeeper/core';
import type { PlayerStatView, TeamId } from '@scorekeeper/core';
import { formatInGameZone, formatTimeWithSeconds } from '../state/dateFormat';
import { formatClock } from '../state/durationFormat';
import { pointsModel, pointsTextLines } from '../state/pointsModel';
import { copyText } from '../state/clipboard';
import { APP_URL, playerFigures, reportMeta, teamStatRows } from '../state/reportCard';
import { playerStatColumns, statCellText } from './playerStatColumns';
import { CopyIcon, LinkIcon } from './icons';
import { PageHeader } from './PageHeader';
import { PlayerStatsCard, PointsCard, TeamStatsCard } from './ReportSections';
import { SectionCard } from './SectionCard';
import {
  contrastText,
  barPageClass,
  bottomBar,
  bottomBarLook,
  pageBody,
  primaryButton,
  secondaryButtonOnPitch,
  teamOutline,
} from './ui';

/**
 * The report on a game, in five modes.
 *
 * - `phase` (the default): the report the reducer switched to — reached from the
 *   game screen once the scoreline finished it, or from the header menu on the way
 *   out of one still in progress. It guards the back gesture itself and offers
 *   "New game", the one tap that actually discards the game.
 * - `live`: read over the top of the dashboard mid-game, so a captain can lean over
 *   the stats at half-time. The way back is the caller's callback (GameScreen is
 *   still mounted underneath, and peels this layer off with the guard it already
 *   has), and there is no "New game" — this game has not been left.
 * - `archived`: a finished game opened out of the past-games list. Behaves exactly
 *   like `live` — a layer over a screen that owns the back guard, with a callback
 *   out and nothing that discards anything — because it is read-only in a stronger
 *   sense still: the state it draws comes from storage through a context whose
 *   dispatch does nothing (see PastGamesScreen).
 * - `shared`: a game opened from a shared link (SharedGameScreen). Read-only the same
 *   way as `archived`, but a page on its own rather than over another, so it has no
 *   way back at all — its header carries only the menu — and its share buttons send
 *   on the link it was opened from (`linkId`).
 * - `followed`: a game that another device scored (FollowedGameScreen), once it is over:
 *   while it goes on it is LiveGameScreen's. Like `archived`, a layer over the list it was
 *   opened from, but it is not this device's to share: it has no share buttons at all.
 *
 * None of them carries a "Final report" heading or a "Final score" label over the
 * score boxes: in most of them coming back to the game is a door, so nothing here
 * claims the game is over.
 *
 * The bar at the foot shares the report as a link (see useShareGame), and only once
 * the game has ended — never in `live` mode over a game still being played.
 */
export default function ReportScreen({
  mode = 'phase',
  onBack,
  linkId,
  notice,
}: {
  mode?: 'phase' | 'live' | 'archived' | 'shared' | 'followed';
  onBack?: () => void;
  /** `shared` mode: the link the game was opened from, which its share buttons send on. */
  linkId?: string;
  /** What there is to say of the game before its score. */
  notice?: ReactNode;
} = {}) {
  const state = useGame();
  const dispatch = useGameDispatch();
  const { t } = useT();
  const [view, setView] = useState<PlayerStatView>('scoring');
  const [openPoints, setOpenPoints] = useState<ReadonlySet<string>>(() => new Set());

  // Live (over the game) and archived (over match history) are pages opened over
  // another screen, and their way back is the caller's. The report of a game that has
  // been left goes back by dispatching, like every other move of the game itself —
  // App turns "back to the game" and "new game" into the matching navigation.
  const layered = mode !== 'phase';
  const backToGame = () => dispatch({ type: 'BACK_TO_GAME' });

  const nameOf = (id: TeamId) => state.config.teams[id].name;

  const statRows = teamStatRows(state, t);

  const {
    lines: playerLines,
    views: availableViews,
    bothTeams: showTeamFilter,
  } = playerFigures(state, t);
  // Point by point, one model for the screen (see state/pointsModel.ts).
  const points = useMemo(() => pointsModel(state, t), [state, t]);
  // The line over the score (state/reportCard.ts) and who lost.
  const meta = reportMeta(state, t);
  const loser = gameLoser(state);

  const sharing = useShareGame(state, mode === 'shared' ? linkId : undefined, mode !== 'followed');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const A = teamStats(state, 'A');
  const B = teamStats(state, 'B');

  /**
   * The whole report as plain text — the archive, for a spreadsheet or an email:
   * every stat, every available player view's columns on one line per player, and
   * every point opened up. Offered beside the link and on the same condition.
   */
  const buildPlainText = () => {
    const lines: string[] = [];
    lines.push(`${t('appTitle')} — ${t('field', { n: state.config.fieldNumber })}`);

    const startEntry = state.log.find((e) => e.type === 'gameStart');
    const endEntry = [...state.log].reverse().find((e) => e.type === 'gameEnd');
    const time = (atMs: number) => formatInGameZone(formatTimeWithSeconds, atMs, state.timeZone, t);
    if (startEntry) lines.push(t('reportStarted', { time: time(startEntry.atMs) }));
    if (endEntry) lines.push(t('reportFinished', { time: time(endEntry.atMs) }));
    if (startEntry && endEntry) {
      const durationSeconds = Math.round((endEntry.atMs - startEntry.atMs) / 1000);
      lines.push(t('reportDuration', { duration: formatClock(durationSeconds) }));
    }
    lines.push('');

    lines.push(`${t('finalScore')}: ${nameOf('A')} ${A.score} — ${B.score} ${nameOf('B')}`);
    lines.push('');
    for (const id of ['A', 'B'] as const) {
      lines.push(`${nameOf(id)}:`);
      // The same rows the table shows, in the same order — a fraction carries its
      // percentage in brackets, and a small row is indented under its parent.
      for (const row of statRows) {
        const value = id === 'A' ? row.a : row.b;
        const pct = id === 'A' ? row.aPct : row.bPct;
        lines.push(`${row.sub ? '    ' : '  '}${row.label}: ${value}${pct ? ` (${pct})` : ''}`);
      }
      lines.push('');
    }

    if (playerLines.length > 0) {
      lines.push(t('playerStatsTitle'));
      // The archive's job is the spreadsheet, not the phone, so it carries every
      // available view's columns on one line per player rather than paging through them.
      const columns = availableViews.flatMap(playerStatColumns);
      for (const p of sortPlayerStatLines(playerLines, view)) {
        const teamPrefix = showTeamFilter ? `${nameOf(p.team)} — ` : '';
        const cells = columns.map((c) => `${t(c.key)} ${statCellText(c, p)}`).join(', ');
        lines.push(`  ${teamPrefix}${p.label}: ${cells}`);
      }
      lines.push('');
    }

    // Every point, opened up. The full log, corrections and all, has its own copy
    // button inside the dialog that shows it (FullLogDialog).
    lines.push(points.title);
    lines.push(...pointsTextLines(state, points));

    lines.push('');
    lines.push(t('reportFooterCredit'));
    lines.push('');
    lines.push(APP_URL);
    return lines.join('\n');
  };

  const copy = async () => {
    const ok = await copyText(buildPlainText());
    setCopyState(ok ? 'copied' : 'failed');
    setTimeout(() => setCopyState('idle'), 2000);
  };

  return (
    <div className={barPageClass}>
      {/* The way back, in every mode: the game for a report reached from it (live
          mode hands its own callback in, the dashboard being mounted underneath; the
          report of a left game goes back by dispatching), the list for an archived or
          a followed one — named per mode, since "Back to the game" is a lie there.
          Neutral title: nothing on this page claims the game is over. */}
      <PageHeader
        title={t('reportPageTitle')}
        backLabel={t(mode === 'archived' || mode === 'followed' ? 'btnBack' : 'btnBackToGame')}
        onBack={mode === 'shared' ? undefined : layered ? onBack! : backToGame}
      />

      <div className={`${pageBody} pb-4`}>
        <SectionCard data-score-card>
          {notice}
          <p
            data-report-meta
            className="text-center font-board text-xs uppercase tracking-wide text-chalk/60"
          >
            {meta.join(' · ')}
          </p>
          {/* Two rows, not one: a name that wraps to a second line must never nudge its
            own score box out of alignment with the other team's. The name row mirrors
            the dash with an invisible twin so both name columns still land under their
            score boxes. */}
          <div className="flex items-center justify-center gap-4">
            {(['A', 'B'] as TeamId[]).map((id, i) => (
              <Fragment key={id}>
                {i === 1 && <span className="font-clock text-3xl text-chalk/40">—</span>}
                <div className="flex w-28 justify-center sm:w-60">
                  <div
                    data-result={loser === null ? undefined : loser === id ? 'loss' : 'win'}
                    className={`w-28 text-center font-clock text-6xl font-semibold rounded-md px-4 py-2 ${
                      loser === id ? 'opacity-40' : ''
                    }`}
                    style={{
                      backgroundColor: state.config.teams[id].color,
                      ...teamOutline(state.config.teams[id].color),
                      color: contrastText(state.config.teams[id].color),
                    }}
                  >
                    {state.scores[id]}
                  </div>
                </div>
              </Fragment>
            ))}
          </div>
          <div className="flex items-start justify-center gap-4 mt-1">
            {(['A', 'B'] as TeamId[]).map((id, i) => (
              <Fragment key={id}>
                {i === 1 && <span className="font-clock text-3xl invisible">—</span>}
                <div
                  className={`w-28 sm:w-60 text-center font-board break-words ${
                    loser === id ? 'text-chalk/50' : loser !== null ? 'font-semibold' : ''
                  }`}
                >
                  {nameOf(id)}
                </div>
              </Fragment>
            ))}
          </div>
        </SectionCard>

        {/* One column on a phone. On a computer the figures sit beside the points, which are
          the long part, so neither is a scroll away from the other. */}
        <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-4 lg:space-y-0">
          <div className="space-y-4">
            <TeamStatsCard state={state} />
            <PlayerStatsCard state={state} view={view} onViewChange={setView} />
          </div>
          <PointsCard points={points} open={openPoints} onOpenChange={setOpenPoints} />
        </div>

        {/* Starting a new game is what actually discards this one, the game screen
          having been left behind — so it is offered here and not in live mode.
          Setup guards nothing, so the trapped entry is spent rather than passed on. */}
        {!layered && (
          <button
            className={`${secondaryButtonOnPitch} block w-full lg:mx-auto lg:max-w-sm`}
            onClick={() => {
              dispatch({ type: 'BACK_TO_CONFIG' });
            }}
          >
            {t('newGame')}
          </button>
        )}
      </div>
      {/* Always within reach once the game has ended: sending the report on is what
          this screen is mostly for, and with a whole game of points above them the
          buttons would be a long scroll away. The setup screen's Start bar, the same
          ground, hairline and safe-area padding, so the two read as one pattern. Both
          buttons share one condition (`sharing.available`: an ended game and a share
          server that answers), so the bar is either whole or absent.
          - The link (useShareGame): Share through the phone's share sheet, or Copy
            link where there is none (a computer, `yarn dev` over http).
          - Copy: the whole report as plain text. */}
      {sharing.available && (
        <div data-report-actions className={`${bottomBar} ${bottomBarLook}`}>
          <div className="mx-auto grid max-w-2xl grid-cols-2 gap-3">
            {sharing.canShareSheet ? (
              <button
                className={primaryButton}
                disabled={sharing.status.kind === 'working'}
                onClick={sharing.share}
              >
                {shareLabel(sharing.status, 'share', t)}
              </button>
            ) : (
              <button
                className={`${primaryButton} inline-flex items-center justify-center gap-2`}
                disabled={sharing.status.kind === 'working'}
                onClick={sharing.copy}
              >
                <LinkIcon size="w-5 h-5" />
                {shareLabel(sharing.status, 'copy', t)}
              </button>
            )}
            <button
              className={`${secondaryButtonOnPitch} inline-flex items-center justify-center gap-2`}
              onClick={copy}
            >
              <CopyIcon size="w-5 h-5" />
              {copyState === 'copied'
                ? t('copied')
                : copyState === 'failed'
                  ? t('copyFailed')
                  : t('copyReportText')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** What each button says, given what the last press is doing. */
function shareLabel(status: ShareStatus, button: ShareAction, t: TFunc): string {
  const mine = status.kind !== 'idle' && status.kind !== 'copied' && status.action === button;
  if (mine && status.kind === 'working') return t('sharePreparing');
  if (mine && status.kind === 'tapAgain')
    return t(button === 'share' ? 'shareTapAgain' : 'shareCopyTapAgain');
  if (mine && status.kind === 'failed') return t('shareFailed');
  if (button === 'copy' && status.kind === 'copied') return t('copied');
  return t(button === 'share' ? 'shareGame' : 'shareCopyLink');
}
