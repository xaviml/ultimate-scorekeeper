/**
 * What somebody watching a game wants to know first, in words: what is going on at this
 * moment (`liveNow`) and its points with the latest on top (`liveFeed`).
 */
import {
  capChipVisible,
  capTargetOptions,
  effectiveHalfTarget,
  effectiveTarget,
  isUniversePoint,
  pendingCapOutcomes,
  possessionTracked,
  type GameState,
  type TeamId,
} from '@scorekeeper/core';
import type { TFunc } from '../i18n/useT';
import { formatDateTime, formatInGameZone } from './dateFormat';
import type { PointsModel } from './pointsModel';

export interface LiveNow {
  text: string;
  /** The team it is about, for its colour; null when it is about both or neither. */
  team: TeamId | null;
  /** The clock that goes with it: how long it has lasted, or how long is left of a break. */
  seconds: number | null;
  /** Play goes on or is about to, rather than being stopped. */
  playing: boolean;
}

/**
 * What is going on. Whatever stops play comes before what it stopped, as on the
 * scorekeeper's screen: a stoppage or a pause can be raised over anything else.
 */
export function liveNow(state: GameState, t: TFunc): LiveNow {
  const { config, status, secondary, pendingStoppage, pendingCall } = state;
  const nameOf = (id: TeamId) => config.teams[id].name;
  const stopped = (text: string, team: TeamId | null | undefined, seconds: number | null) => ({
    text: team ? `${text} · ${nameOf(team)}` : text,
    team: team ?? null,
    seconds,
    playing: false,
  });
  const breakClock = secondary?.seconds ?? null;

  if (pendingStoppage)
    return stopped(
      t(pendingStoppage.kind === 'injury' ? 'stoppageKind_injury' : 'liveTechnical'),
      pendingStoppage.team,
      pendingStoppage.elapsedSeconds,
    );
  if (status === 'paused')
    return stopped(
      t(state.pauseSilent ? 'livePaused' : 'liveSpirit'),
      state.pauseTeam,
      state.pauseElapsedSeconds,
    );
  if (pendingCall)
    return stopped(
      t(`callKind_${pendingCall.kind}` as never),
      pendingCall.team,
      pendingCall.elapsedSeconds,
    );
  switch (status) {
    case 'timeout':
      return stopped(t('event_timeout'), state.timeoutTeam, breakClock);
    case 'halftime':
      return stopped(t('event_halftimeStart'), null, breakClock);
    case 'waterBreak':
      return stopped(t('event_waterBreakStart'), null, breakClock);
    case 'finished':
      return stopped(t('gameFinished'), null, null);
    case 'notStarted':
      return stopped(t('gameNotStarted'), null, null);
    case 'awaitingStart':
      return stopped(
        state.startingAtMs === null
          ? t('gameNotStarted')
          : t('liveStartsAt', {
              time: formatInGameZone(formatDateTime, state.startingAtMs, state.timeZone, t),
            }),
        null,
        null,
      );
    case 'awaitingPull':
      return {
        text: t('livePull', { a: nameOf(state.pullingTeam), b: nameOf(state.offenseTeam) }),
        team: null,
        seconds: breakClock,
        playing: true,
      };
    case 'live': {
      const seconds =
        state.pointStartSeconds === null ? null : state.gameSeconds - state.pointStartSeconds;
      // Without turnovers nobody says when the disc changes hands.
      const holder = possessionTracked(state) ? state.possessionTeam : null;
      return {
        text: holder ? t('livePossession', { team: nameOf(holder) }) : t('liveInPlay'),
        team: holder,
        seconds,
        playing: true,
      };
    }
  }
}

/** The score the game or the half goes to, once it is near or a cap has moved it. */
export function liveTarget(state: GameState, t: TFunc): { text: string; universe: boolean } | null {
  if (isUniversePoint(state))
    return { text: t('universePointChip', { n: effectiveTarget(state) }), universe: true };
  // The game's decides more than the half's, so it is the one said when both could be.
  for (const which of ['game', 'half'] as const) {
    if (!capChipVisible(state, which)) continue;
    const half = which === 'half';
    const [a, b] = pendingCapOutcomes(state, which);
    // As the scorekeeper's chip names it (CapChip in GameScreen).
    const capped = half ? state.halfCappedTarget : state.cappedTarget;
    const target = half ? effectiveHalfTarget(state) : effectiveTarget(state);
    const text =
      b !== undefined
        ? t(half ? 'halfCapChipRange' : 'gameCapChipRange', { a, b })
        : t(half ? 'halfCapChip' : 'gameCapChip', {
            n: capped ?? a ?? capTargetOptions(state, which)[0] ?? target,
          });
    return { text, universe: false };
  }
  return null;
}

/**
 * "Point by point" for whoever is watching: the latest first, down to the moments inside
 * each point, with the one being played on top.
 *
 * The tracks are drawn against the longest point already played: against the one in
 * progress, all of them would shrink with every second it goes on. It fills its own row
 * once it is the longest.
 */
export function liveFeed(model: PointsModel, t: TFunc): PointsModel {
  const played = model.rows.flatMap((row) =>
    row.kind === 'point' && row.scoredBy !== null && row.track
      ? [row.track.reduce((sum, { seconds }) => sum + (seconds ?? 0), 0)]
      : [],
  );
  return {
    ...model,
    trackScaleSeconds: Math.max(...played, 0) || model.trackScaleSeconds,
    rows: [...model.rows].reverse().map((row) =>
      row.kind === 'marker'
        ? row
        : {
            ...row,
            outcome: row.scoredBy === null ? t('gameInProgress') : row.outcome,
            timeline: [...row.timeline].reverse(),
          },
    ),
  };
}
