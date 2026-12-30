import {
  effectiveTarget,
  gameSummary,
  type GameState,
  type PlayerStatView,
  type TeamId,
} from '@scorekeeper/core';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useT } from '../i18n/useT';
import { formatClock } from '../state/durationFormat';
import { useGame } from '../state/gameHooks';
import { gameProgress } from '../state/gameList';
import { liveFeed, liveNow, liveTarget } from '../state/liveGame';
import { pointsModel } from '../state/pointsModel';
import { playerFigures } from '../state/reportCard';
import { GameProgressTag } from './GameListRow';
import { PageHeader } from './PageHeader';
import { PlayerStatsCard, PointsCard, TeamStatsCard } from './ReportSections';
import { SectionCard } from './SectionCard';
import { Segmented } from './Segmented';
import { bodyText, contrastText, pageBody, pageClass, teamOutline } from './ui';

const TEAMS: TeamId[] = ['A', 'B'];
type Tab = 'points' | 'teams' | 'players';

/**
 * A game being played, for whoever is watching it from elsewhere: the score, what is going
 * on at this moment and the points with the latest on top. Once it is over it is read as a
 * report instead (ReportScreen), which tells it from the beginning; FollowedGameScreen
 * changes one for the other.
 *
 * A phone shows one thing under the score at a time, since the points alone are several
 * screens long. A computer has room for the points and the figures side by side.
 */
export function LiveGameScreen({
  onBack,
  watch,
  problem,
}: {
  onBack?: () => void;
  /** The link to its video, if it is streamed. */
  watch?: ReactNode;
  /** Why it may be behind. */
  problem: string | null;
}) {
  const state = useGame();
  const { t } = useT();
  const [tab, setTab] = useState<Tab>('points');
  const [view, setView] = useState<PlayerStatView>('scoring');
  const { ref: board, away } = useScrolledAway();

  const points = useMemo(() => liveFeed(pointsModel(state, t), t), [state, t]);
  const current = points.rows.flatMap((row) =>
    row.kind === 'point' && row.scoredBy === null ? [row.number] : [],
  )[0];
  const { open, onOpenChange } = useOpenPoints(current);
  const hasPlayers = playerFigures(state, t).lines.length > 0;
  // Its tab goes with the last name, if that is corrected away.
  const shown = tab === 'players' && !hasPlayers ? 'points' : tab;
  const on = (own: Tab) => (shown === own ? '' : 'hidden lg:block');

  return (
    <div className={`${pageClass} pb-10`}>
      <PageHeader
        title={away ? <HeaderScore state={state} /> : t('liveTitle')}
        backLabel={t('btnBack')}
        onBack={onBack}
      />
      <div className={pageBody}>
        <div ref={board}>
          <Scoreboard state={state} watch={watch} problem={problem} />
        </div>
        {points.rows.length === 0 ? (
          <SectionCard>
            <p className={bodyText}>{t('livePointsEmpty')}</p>
          </SectionCard>
        ) : (
          <>
            <div className="lg:hidden">
              <Segmented<Tab>
                labelHidden
                label={t('liveTabs')}
                value={shown}
                onChange={setTab}
                options={[
                  { value: 'points', label: t('liveTabPoints') },
                  { value: 'teams', label: t('reportTeamsTitle') },
                  ...(hasPlayers
                    ? [{ value: 'players' as const, label: t('liveTabPlayers') }]
                    : []),
                ]}
              />
            </div>
            <div className="lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-4">
              <div className={on('points')}>
                <PointsCard points={points} open={open} onOpenChange={onOpenChange} live />
              </div>
              <div className="lg:space-y-4">
                <div className={on('teams')}>
                  <TeamStatsCard state={state} />
                </div>
                {hasPlayers && (
                  <div className={on('players')}>
                    <PlayerStatsCard state={state} view={view} onViewChange={setView} />
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Scoreboard({
  state,
  watch,
  problem,
}: {
  state: GameState;
  watch?: ReactNode;
  problem: string | null;
}) {
  const { t } = useT();
  const { config, scores } = state;
  const summary = gameSummary(state);
  const atMs = state.clockAnchorMs ?? 0;
  const waiting = gameProgress(summary, atMs) === 'waiting';
  const now = liveNow(state, t);
  const target = liveTarget(state, t);
  const field = config.fieldNumber.trim();
  const goesTo = effectiveTarget(state);
  const facts = [
    field && t('field', { n: field }),
    !waiting && config.halfTimeEnabled && t(state.half === 1 ? 'half1' : 'half2'),
    // Said once: the chip below names it when it is close.
    !target && Number.isFinite(goesTo) && t('gameCapChip', { n: goesTo }),
  ].filter(Boolean);

  return (
    <SectionCard data-score-card className="!space-y-0 !pt-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <GameProgressTag summary={summary} atMs={atMs} />
        {watch}
      </div>

      <div className="grid grid-cols-2 pb-4 pt-1">
        {TEAMS.map((id) => {
          const { name, color } = config.teams[id];
          return (
            <div
              key={id}
              className={`flex min-w-0 flex-col items-center gap-2 px-2 text-center sm:gap-x-6 ${
                id === 'A' ? 'border-r border-line sm:flex-row-reverse' : 'sm:flex-row'
              }`}
            >
              {/* A goal gives its number a nudge: a new key mounts it again. */}
              <span
                key={scores[id]}
                data-score={id}
                className="min-w-[1.2em] motion-safe:animate-badgePop font-clock text-7xl font-semibold leading-none sm:text-8xl"
              >
                {scores[id]}
              </span>
              <span
                className={`flex min-w-0 max-w-full flex-1 flex-col items-center gap-2 ${
                  id === 'A' ? 'sm:items-end sm:text-right' : 'sm:items-start sm:text-left'
                }`}
              >
                <span className="max-w-full break-words font-board font-semibold leading-tight sm:text-xl">
                  {name}
                </span>
                <span
                  aria-hidden="true"
                  className="mt-auto h-1.5 w-14 rounded-sm"
                  style={{ backgroundColor: color, ...teamOutline(color) }}
                />
              </span>
            </div>
          );
        })}
      </div>

      <div
        data-live-now
        className="flex min-h-11 items-center gap-2.5 rounded-md bg-pitch px-3 py-2"
      >
        <span
          aria-hidden="true"
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${now.team ? '' : now.playing ? 'bg-accent' : 'bg-chalk/40'}`}
          style={
            now.team
              ? {
                  backgroundColor: config.teams[now.team].color,
                  ...teamOutline(config.teams[now.team].color),
                }
              : undefined
          }
        />
        <span aria-live="polite" className="min-w-0 flex-1 break-words text-sm leading-tight">
          {now.text}
        </span>
        {now.seconds !== null && (
          <span className="shrink-0 font-clock text-xl font-semibold leading-none">
            {formatClock(now.seconds)}
          </span>
        )}
      </div>

      <ScoreFlow state={state} />

      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 pt-3">
        {target && (
          <span
            data-live-target
            className={`rounded-md border px-2 py-0.5 font-board text-xs font-semibold ${
              target.universe ? 'border-signal text-signal' : 'border-line'
            }`}
          >
            {target.text}
          </span>
        )}
        <span className="font-board text-xs uppercase tracking-wide text-chalk/60">
          {facts.join(' · ')}
        </span>
      </div>
      {problem && (
        <p role="status" className={`${bodyText} pt-2 text-center`}>
          {problem}
        </p>
      )}
    </SectionCard>
  );
}

/**
 * Who scored each point, from the first on the left: a row for each team, so that a run of
 * goals is seen without reading. Half-time is the gap.
 */
function ScoreFlow({ state }: { state: GameState }) {
  const { t } = useT();
  const { points, config } = state;
  if (points.length === 0) return null;
  const score: Record<TeamId, number> = { A: 0, B: 0 };
  return (
    <div
      role="img"
      aria-label={t('liveFlow')}
      data-live-flow
      className="flex justify-center gap-0.5 pt-3 sm:gap-1"
    >
      {points.map(({ scoredBy, half }, i) => {
        score[scoredBy] += 1;
        const { color } = config.teams[scoredBy];
        const secondHalf = half === 2 && points[i - 1]?.half === 1;
        return (
          <span
            key={i}
            className={`flex min-w-0 max-w-7 flex-1 flex-col gap-0.5 ${secondHalf ? 'ml-2 sm:ml-3' : ''}`}
          >
            {TEAMS.map((id) =>
              id === scoredBy ? (
                <span
                  key={id}
                  data-scored={id}
                  className="flex h-3 items-center justify-center rounded-sm sm:h-5"
                  style={{
                    backgroundColor: color,
                    ...teamOutline(color),
                    color: contrastText(color),
                  }}
                >
                  <span className="hidden font-clock text-xs font-semibold leading-none sm:inline">
                    {score[id]}
                  </span>
                </span>
              ) : (
                <span key={id} className="flex h-3 items-center sm:h-5">
                  <span className="h-px w-full bg-line" />
                </span>
              ),
            )}
          </span>
        );
      })}
    </div>
  );
}

/** The score in the page's header, once the scoreboard has been scrolled out of sight. */
function HeaderScore({ state: { config, scores } }: { state: GameState }) {
  return (
    <span data-header-score className="flex items-center gap-2 lg:justify-center">
      <span className="min-w-0 flex-1 truncate text-right">{config.teams.A.name}</span>
      <span className="shrink-0 font-clock text-xl leading-none">
        {scores.A}–{scores.B}
      </span>
      <span className="min-w-0 flex-1 truncate">{config.teams.B.name}</span>
    </span>
  );
}

/** The height of the PageHeader, which covers what is under it. */
const HEADER_PX = 52;

/** Whether an element has been scrolled up and out of sight. */
function useScrolledAway() {
  const ref = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setAway(!entry.isIntersecting && entry.boundingClientRect.top < 0),
      { rootMargin: `-${HEADER_PX}px 0px 0px` },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, away };
}

/**
 * Which points are open. The one being played is, unless it is folded by hand, and folds by
 * itself once it ends.
 */
function useOpenPoints(number: string | undefined) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set());
  const [folded, setFolded] = useState<string>();
  const open = useMemo(
    () => (number && folded !== number ? new Set([...chosen, number]) : chosen),
    [chosen, folded, number],
  );
  const onOpenChange = (next: ReadonlySet<string>) => {
    setFolded(number && !next.has(number) ? number : undefined);
    setChosen(new Set([...next].filter((each) => each !== number)));
  };
  return { open, onOpenChange };
}
