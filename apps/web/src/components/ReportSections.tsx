import { useMemo, useState } from 'react';
import { sortPlayerStatLines } from '@scorekeeper/core';
import type { GameState, PlayerStatView, TeamId } from '@scorekeeper/core';
import { useT } from '../i18n/useT';
import type { PointsModel } from '../state/pointsModel';
import { playerFigures, teamStatRows } from '../state/reportCard';
import { useGame } from '../state/gameHooks';
import { FullLogDialog } from './FullLogDialog';
import { FoldIcon, LogIcon, PlayersIcon, StatsIcon, UnfoldIcon } from './icons';
import { PlayerStatsTable } from './PlayerStatsTable';
import { playerStatColumns } from './playerStatColumns';
import { PointByPoint } from './PointByPoint';
import { SectionCard } from './SectionCard';
import { Segmented } from './Segmented';
import { teamOutline } from './ui';

/*
 * The sections of a game's report. The report (ReportScreen) and the live view of a game
 * being played (LiveGameScreen) lay the same ones out, so a figure cannot read one way in
 * one and another way in the other.
 */

/** A control in a section heading's corner — the same 32px height as the nav buttons. */
const smallControl =
  'inline-flex items-center justify-center h-8 min-w-8 rounded-md bg-pitch border border-line px-2 font-board text-xs font-semibold uppercase tracking-wide text-chalk/80 whitespace-nowrap active:scale-95';

const VIEW_KEY = {
  scoring: 'viewScoring',
  playing: 'viewPlaying',
  possession: 'viewPossession',
} as const;

/**
 * Modelled on a broadcast game summary: large figures, each followed by the
 * small rows that qualify it (the clean count under Holds, the average under
 * Passes) with no rule in between. The percentage shares the figure's cell
 * rather than taking a column of its own: at 360px a fifth column would leave
 * the labels between them a few words wide.
 */
export function TeamStatsCard({ state }: { state: GameState }) {
  const { t } = useT();
  const nameOf = (id: TeamId) => state.config.teams[id].name;
  const statRows = teamStatRows(state, t);
  return (
    <SectionCard title={t('reportTeamsTitle')} icon={<StatsIcon size="w-4 h-4" />}>
      {/* Named and dotted at the head of each column: the score card above uses the
          same left/right order, but a column of figures should say whose it is
          without sending the eye back up the page. */}
      <table className="w-full table-fixed text-sm" data-team-stats>
        <colgroup>
          <col className="w-[30%]" />
          <col />
          <col className="w-[30%]" />
        </colgroup>
        <thead>
          <tr className="font-board text-xs font-semibold uppercase tracking-wide">
            {(['A', null, 'B'] as const).map((id, i) =>
              id === null ? (
                <th key={i} />
              ) : (
                <th key={id} scope="col" data-team-column={id} className="pb-2 font-semibold">
                  <span
                    className={`flex items-center gap-1.5 ${id === 'A' ? 'flex-row-reverse' : ''}`}
                  >
                    <span
                      aria-hidden="true"
                      className="shrink-0 w-2.5 h-2.5 rounded-full"
                      style={{
                        backgroundColor: state.config.teams[id].color,
                        ...teamOutline(state.config.teams[id].color),
                      }}
                    />
                    <span className="truncate">{nameOf(id)}</span>
                  </span>
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {statRows.map((row, i) =>
            row.sub ? (
              <tr key={`${i}-${row.label}`} data-stat-tier="sub" className="text-chalk/60">
                <td className="pb-1.5 text-right font-clock text-sm">{row.a}</td>
                <td className="pb-1.5 text-center font-board text-[10px] uppercase tracking-wide">
                  {row.label}
                </td>
                <td className="pb-1.5 text-left font-clock text-sm">{row.b}</td>
              </tr>
            ) : (
              <tr key={`${i}-${row.label}`} className="border-t border-line" data-stat-tier="main">
                <td className="pt-1.5 pb-1 text-right whitespace-nowrap">
                  {row.aPct && (
                    <span className="font-clock text-xs text-chalk/50 mr-1.5" data-pct>
                      {row.aPct}
                    </span>
                  )}
                  <span className="font-clock text-xl font-semibold" data-value>
                    {row.a}
                  </span>
                </td>
                <td className="pt-1.5 pb-1 text-center font-board text-xs uppercase tracking-wide">
                  {row.label}
                </td>
                <td className="pt-1.5 pb-1 text-left whitespace-nowrap">
                  <span className="font-clock text-xl font-semibold" data-value>
                    {row.b}
                  </span>
                  {row.bPct && (
                    <span className="font-clock text-xs text-chalk/50 ml-1.5" data-pct>
                      {row.bPct}
                    </span>
                  )}
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </SectionCard>
  );
}

/** The player table with its team filter and views, or nothing when nobody was named. */
export function PlayerStatsCard({
  state,
  view,
  onViewChange: setView,
}: {
  state: GameState;
  view: PlayerStatView;
  onViewChange: (view: PlayerStatView) => void;
}) {
  const { t } = useT();
  const [teamFilter, setTeamFilter] = useState<TeamId | 'all'>('all');
  const nameOf = (id: TeamId) => state.config.teams[id].name;
  const {
    lines: playerLines,
    views: availableViews,
    bothTeams: showTeamFilter,
  } = playerFigures(state, t);
  // Possession drops the aggregate row: it has no figure to state there (see
  // `playerStatLines`), and a "not recorded" line of zeroes would read as a claim.
  const visiblePlayerLines = sortPlayerStatLines(
    playerLines.filter(
      (p) =>
        (teamFilter === 'all' || p.team === teamFilter) && !(view === 'possession' && p.unassigned),
    ),
    view,
  );
  if (playerLines.length === 0) return null;
  return (
    <SectionCard
      title={t('playerStatsTitle')}
      icon={<PlayersIcon size="w-4 h-4" />}
      className="overflow-x-auto"
    >
      {showTeamFilter && (
        <Segmented
          labelHidden
          label={t('playerStatsTeamLabel')}
          value={teamFilter}
          onChange={setTeamFilter}
          options={(['all', 'A', 'B'] as const).map((f) => ({
            value: f,
            label: f === 'all' ? t('filterAllTeams') : nameOf(f),
          }))}
        />
      )}
      {/* Three views over one roster, rather than one table too wide for a phone.
          Offered only for the views that have real data: Playing needs line
          tracking, Possession needs "Ask who turned it over" — the two are
          independent, so a game can offer either, both or neither. With only
          Scoring available the switch would be one choice onto the columns
          already on screen, so it stays hidden. */}
      {availableViews.length > 1 && (
        <Segmented
          labelHidden
          label={t('playerStatsViewLabel')}
          value={view}
          onChange={setView}
          options={availableViews.map((v) => ({ value: v, label: t(VIEW_KEY[v]) }))}
        />
      )}
      <PlayerStatsTable
        lines={visiblePlayerLines}
        columns={playerStatColumns(view)}
        teamColor={showTeamFilter ? (p) => state.config.teams[p.team].color : undefined}
        t={t}
      />
    </SectionCard>
  );
}

/**
 * Point by point — the game told one point at a time, folded here and painted
 * opened up on the image. The log itself, entry for entry, is behind the
 * button, which is what keeps the corrections out of the story.
 */
export function PointsCard({
  points,
  open: openPoints,
  onOpenChange: setOpenPoints,
  live = false,
}: {
  points: PointsModel;
  /** Which points are open: held by the caller, for the control that opens them all. */
  open: ReadonlySet<string>;
  onOpenChange: (open: ReadonlySet<string>) => void;
  /** See `PointByPoint`. */
  live?: boolean;
}) {
  const { t } = useT();
  const state = useGame();
  const [showFullLog, setShowFullLog] = useState(false);
  const pointNumbers = useMemo(
    () => points.rows.flatMap((r) => (r.kind === 'point' ? [r.number] : [])),
    [points],
  );
  const allPointsOpen = pointNumbers.length > 0 && pointNumbers.every((n) => openPoints.has(n));
  return (
    <>
      <SectionCard
        data-points-section
        title={points.title}
        icon={<LogIcon size="w-4 h-4" />}
        action={
          <>
            {/* Opens every point at once, or folds them all back — reading a whole
                game is otherwise a tap per point. An icon with a name rather than
                words: the heading has the room for one short label, and Full log
                is it. */}
            {pointNumbers.length > 0 && (
              <button
                type="button"
                data-points-fold={allPointsOpen ? 'open' : 'folded'}
                className={smallControl}
                aria-label={t(allPointsOpen ? 'pointsFoldAll' : 'pointsOpenAll')}
                title={t(allPointsOpen ? 'pointsFoldAll' : 'pointsOpenAll')}
                onClick={() => setOpenPoints(allPointsOpen ? new Set() : new Set(pointNumbers))}
              >
                {allPointsOpen ? <FoldIcon size="w-4 h-4" /> : <UnfoldIcon size="w-4 h-4" />}
              </button>
            )}
            <button type="button" className={smallControl} onClick={() => setShowFullLog(true)}>
              {t('btnFullLog')}
            </button>
          </>
        }
      >
        <PointByPoint
          model={points}
          teams={state.config.teams}
          open={openPoints}
          onOpenChange={setOpenPoints}
          live={live}
        />
      </SectionCard>
      {showFullLog && <FullLogDialog onClose={() => setShowFullLog(false)} />}
    </>
  );
}
