import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  canEditGameInfo,
  canPass,
  canRecordEvent,
  canScore,
  canStoppage,
  canTurnover,
  canUndo,
  canUndoPass,
  canUndoTurnover,
  canSetLine,
  canWaterBreak,
  capTargetOptions,
  pendingCapOutcomes,
  createInitialState,
  defaultConfig,
  gameHasEnded,
  gameLoser,
  gameReducer,
  halfTargetApplies,
  isUniversePoint,
  leftEndzoneTeam,
  passAverageFor,
  passTeam,
  passesFor,
  passesTracked,
  playerTrackingFor,
  possessionTracked,
  pullFromSide,
  ratioBlockPosition,
  ruleARatio,
  statsTrackingEnabled,
  timeoutAvailability,
  timeoutsConfigured,
} from '../gameReducer';
import { currentWhistle } from '../whistleSignal';
import type { Action, GameConfig, GameState } from '../types';

const cfg = (patch: Partial<GameConfig> = {}): GameConfig => ({ ...defaultConfig, ...patch });

function run(state: GameState, ...actions: Action[]): GameState {
  return actions.reduce(gameReducer, state);
}
function started(config = cfg()): GameState {
  const s = gameReducer(createInitialState(config), { type: 'START_GAME', config });
  return gameReducer(s, { type: 'BEGIN_PLAY' });
}
function live(config = cfg()): GameState {
  return run(started(config), { type: 'PULL_THROWN' });
}
function ticks(state: GameState, n: number): GameState {
  let s = state;
  for (let i = 0; i < n; i++) s = gameReducer(s, { type: 'TICK' });
  return s;
}

describe('score validation', () => {
  it('blocks scoring before the game starts', () => {
    const s = createInitialState(cfg());
    expect(canScore(s).ok).toBe(false);
    expect(gameReducer(s, { type: 'GOAL', team: 'A' }).scores.A).toBe(0);
  });

  it('blocks scoring before the pull is thrown', () => {
    const s = started();
    expect(s.status).toBe('awaitingPull');
    expect(gameReducer(s, { type: 'GOAL', team: 'A' }).scores.A).toBe(0);
  });

  it('allows scoring once the pull is thrown', () => {
    const s = gameReducer(live(), { type: 'GOAL', team: 'A' });
    expect(s.scores.A).toBe(1);
    expect(s.status).toBe('awaitingPull'); // next point frozen until next pull
  });

  it('blocks scoring while paused, in timeout, and during half-time', () => {
    const sotg = gameReducer(live(), { type: 'SOTG_TOGGLE' });
    expect(gameReducer(sotg, { type: 'GOAL', team: 'B' }).scores.B).toBe(0);

    const to = gameReducer(live(), { type: 'TIMEOUT_START', team: 'A' });
    expect(to.status).toBe('timeout');
    expect(gameReducer(to, { type: 'GOAL', team: 'A' }).scores.A).toBe(0);

    const half = gameReducer(live(cfg({ halfScore: 1 })), { type: 'GOAL', team: 'A' });
    expect(half.status).toBe('halftime');
    expect(gameReducer(half, { type: 'GOAL', team: 'B' }).scores.B).toBe(0);
  });

  it('blocks scoring after a goal until the next pull is thrown', () => {
    let s = gameReducer(live(), { type: 'GOAL', team: 'A' });
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.scores.A).toBe(1);
    s = gameReducer(s, { type: 'PULL_THROWN' });
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.scores.A).toBe(2);
  });

  it('blocks scoring and turnovers while a call is unresolved, and unblocks on resolution', () => {
    const s = gameReducer(live(), { type: 'CALL_MADE', kind: 'foul', team: 'A' });
    expect(canScore(s).ok).toBe(false);
    expect(canScore(s).reason).toBe('callPending');
    expect(gameReducer(s, { type: 'GOAL', team: 'A' }).scores.A).toBe(0);

    expect(canTurnover(s).ok).toBe(false);
    expect(canTurnover(s).reason).toBe('callPending');
    expect(gameReducer(s, { type: 'TURNOVER' }).possessionTeam).toBe(s.possessionTeam);

    const resolved = gameReducer(s, { type: 'CALL_RESOLVED', resolution: 'accepted' });
    expect(canScore(resolved).ok).toBe(true);
    expect(gameReducer(resolved, { type: 'GOAL', team: 'A' }).scores.A).toBe(1);
  });
});

describe('late pull', () => {
  it('logs nothing when the pull is thrown within 75s', () => {
    let s = started();
    s = ticks(s, 74);
    s = gameReducer(s, { type: 'PULL_THROWN' });
    expect(s.log.some((e) => e.type === 'latePull')).toBe(false);
  });

  it('logs a latePull entry with the team and how long it took once past 75s', () => {
    let s = started(cfg({ startingOffense: 'A' })); // B pulls first
    s = ticks(s, 82);
    s = gameReducer(s, { type: 'PULL_THROWN' });
    expect(s.log[s.log.length - 1]).toMatchObject({
      type: 'latePull',
      team: 'B',
      resolutionSeconds: 82,
    });
  });

  it('a pull exactly at 75s is not late', () => {
    let s = started();
    s = ticks(s, 75);
    s = gameReducer(s, { type: 'PULL_THROWN' });
    expect(s.log.some((e) => e.type === 'latePull')).toBe(false);
  });
});

describe('undo', () => {
  it('never lets a score go below 0', () => {
    const s = gameReducer(live(), { type: 'UNDO_GOAL', team: 'A' });
    expect(s.scores.A).toBe(0);
  });

  it('reverts score AND gender ratio flawlessly', () => {
    const config = cfg({ division: 'mixed', mixedRule: 'A', startingRatio: 'female' });
    let s = live(config);
    const ratioBefore = s.ratio;
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.nextRatio).not.toBeNull();
    // Undo works right away, before the next pull is thrown.
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    expect(s.scores.A).toBe(0);
    expect(s.ratio).toBe(ratioBefore);
    expect(s.pullingTeam).toBe('B'); // back to pre-goal puller
  });

  it('allows undoing a goal before the next pull is thrown', () => {
    const before = live();
    let s = gameReducer(before, { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('awaitingPull');
    expect(canUndo(s, 'A').ok).toBe(true);
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    expect(s.scores.A).toBe(0);
    // Undo rewinds to the live point that was in progress right before the
    // goal, not to the post-goal awaitingPull state — no pull to re-throw.
    expect(s.status).toBe('live');
    expect(s.secondary).toBeNull();
    expect(s.possessionTeam).toBe(before.possessionTeam);
  });

  it('only undoes the most recent goal', () => {
    const s = run(
      live(),
      { type: 'GOAL', team: 'A' },
      { type: 'PULL_THROWN' },
      { type: 'GOAL', team: 'B' },
      { type: 'PULL_THROWN' },
    );
    // TEAM A did not score last: undo on A does nothing.
    const afterWrongUndo = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    expect(afterWrongUndo.scores).toEqual({ A: 1, B: 1 });
    // Undo on B (last scorer) works.
    const afterUndo = gameReducer(s, { type: 'UNDO_GOAL', team: 'B' });
    expect(afterUndo.scores).toEqual({ A: 1, B: 0 });
  });

  it('removes the goal entry outright when nothing was logged since the goal', () => {
    let s = gameReducer(live(), { type: 'GOAL', team: 'A' });
    expect(s.log.some((e) => e.type === 'goal')).toBe(true);
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    expect(s.log.some((e) => e.type === 'goal')).toBe(false);
    expect(s.log.some((e) => e.type === 'undo')).toBe(false);
  });

  it('logs a correction entry instead when something was recorded after the goal', () => {
    let s = gameReducer(live(), { type: 'GOAL', team: 'A' });
    s = gameReducer(s, { type: 'NOTE', text: 'checked in with captains' });
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    expect(s.log.some((e) => e.type === 'goal')).toBe(true);
    expect(s.log.some((e) => e.type === 'undo')).toBe(true);
  });

  it('allows undoing the goal that just reached half-time by score', () => {
    const config = cfg({ halfScore: 1 });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('halftime');
    expect(s.halftimePlayed).toBe(true);
    expect(canUndo(s, 'A').ok).toBe(true);

    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    expect(s.scores.A).toBe(0);
    expect(s.status).toBe('live');
    expect(s.half).toBe(1);
    // Reverting the goal also reverts the half itself, not just the score, so
    // half-time is eligible to trigger again once the point is replayed.
    expect(s.halftimePlayed).toBe(false);
    expect(s.secondary).toBeNull();
    // Nothing else was recorded in between, so both the goal and the automatic
    // halftimeStart entry it triggered are dropped rather than left dangling.
    expect(s.log.some((e) => e.type === 'goal')).toBe(false);
    expect(s.log.some((e) => e.type === 'halftimeStart')).toBe(false);
  });

  it('re-triggers half-time once the corrected goal is replayed', () => {
    const config = cfg({ halfScore: 1 });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' }); // mis-tap
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    s = gameReducer(s, { type: 'GOAL', team: 'B' }); // actual scorer
    expect(s.status).toBe('halftime');
    expect(s.scores).toEqual({ A: 0, B: 1 });
  });

  it('undoes the goal cleanly when nothing was recorded during the break', () => {
    const config = cfg({ halfScore: 1 });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('halftime');
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    expect(s.log.some((e) => e.type === 'goal')).toBe(false);
    expect(s.log.some((e) => e.type === 'halftimeStart')).toBe(false);
    expect(s.log.some((e) => e.type === 'undo')).toBe(false);
    expect(s.status).toBe('live');
    expect(s.halftimePlayed).toBe(false);
  });

  it('falls back to a visible correction when a note was written during the break', () => {
    const config = cfg({ halfScore: 1 });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('halftime');
    // A note is the one thing recordable during a break — the volunteer has a
    // free hand exactly then, so it must not be swallowed.
    s = gameReducer(s, { type: 'NOTE', text: 'checked in with captains' });
    expect(s.log.some((e) => e.type === 'note')).toBe(true);

    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    // Something was logged in between, so this is no longer a silent mis-tap fix:
    // the goal stays and the undo is recorded on top of it, the same fallback a
    // timeout called after the goal already produces.
    expect(s.log.some((e) => e.type === 'undo')).toBe(true);
    expect(s.log.some((e) => e.type === 'note')).toBe(true);
    // The score and the half are still rewound — only the log is more talkative.
    expect(s.scores).toEqual({ A: 0, B: 0 });
    expect(s.status).toBe('live');
    expect(s.halftimePlayed).toBe(false);
  });
});

describe('mixed gender ratio (Rule A)', () => {
  it('alternates every two points after the first (A B B A A B B ...)', () => {
    expect(
      ['female', 'male', 'male', 'female', 'female', 'male', 'male', 'female'].map((_, i) =>
        ruleARatio('female', i),
      ),
    ).toEqual(['female', 'male', 'male', 'female', 'female', 'male', 'male', 'female']);
  });

  it('labels which of the two points a gender is on, and leaves point 1 unpaired', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(ratioBlockPosition)).toEqual([null, 1, 2, 1, 2, 1, 2, 1]);
  });
});

describe('SHOW_RATIO_SIGNAL', () => {
  it('sets assist to nextRatio and bumps ratioSignalId so the signal card re-arms', () => {
    const config = cfg({ division: 'mixed', mixedRule: 'A', startingRatio: 'female' });
    const before = live(config);
    const idBefore = before.ratioSignalId;
    let s = gameReducer(before, { type: 'SHOW_RATIO_SIGNAL' });
    expect(s.assist).toBe('nextRatio');
    expect(s.ratioSignalId).toBe(idBefore + 1);
    // Tapping again while assist is already 'nextRatio' still bumps the id.
    s = gameReducer(s, { type: 'SHOW_RATIO_SIGNAL' });
    expect(s.ratioSignalId).toBe(idBefore + 2);
  });

  it('is a no-op when the division has no active ratio', () => {
    const config = cfg({ division: 'open' });
    const s = gameReducer(live(config), { type: 'SHOW_RATIO_SIGNAL' });
    expect(s.assist).not.toBe('nextRatio');
    expect(s.ratioSignalId).toBe(0);
  });
});

describe('caps', () => {
  it('resolves end cap +1 only once the point in progress has finished (Option B)', () => {
    const config = cfg({ timeLimitMinutes: 1, endCap: { kind: 'cap', plus: 1 } });
    let s = run(live(config), { type: 'GOAL', team: 'A' }, { type: 'PULL_THROWN' }); // 1-0
    s = ticks(s, 60);
    expect(s.timeCapReached).toBe(true);
    // The horn names no number yet — the point still being played counts towards it.
    expect(s.cappedTarget).toBeNull();
    expect(s.assist).toBe('capPending');
    // That point finishes 2-0, so the game lands on the leader (2) plus the cap.
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.cappedTarget).toBe(3);
    expect(s.assist).toBe('capReached');
    expect(s.status).not.toBe('finished');
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' }); // 3-0 reaches it
    expect(s.status).toBe('finished');
  });

  it('caps the game on the score after the point, not the score at the horn', () => {
    // Horn at 9-9 with CAP +1: the point finishes 9-10, so the game is to 11 — not the
    // 10 that capping on the horn score would have given, which would have ended it.
    const config = cfg({
      timeLimitMinutes: 1,
      endCap: { kind: 'cap', plus: 1 },
      targetScore: 15,
      halfScore: 99, // keep half-time out of the way; this is about the end cap
    });
    let s = live(config);
    for (let i = 0; i < 9; i++) {
      s = run(s, { type: 'GOAL', team: 'A' }, { type: 'PULL_THROWN' });
      s = run(s, { type: 'GOAL', team: 'B' }, { type: 'PULL_THROWN' });
    }
    expect(s.scores).toEqual({ A: 9, B: 9 });
    s = ticks(s, 60); // horn sounds mid-point
    expect(s.cappedTarget).toBeNull();
    s = gameReducer(s, { type: 'GOAL', team: 'B' }); // point finishes 9-10
    expect(s.cappedTarget).toBe(11);
    expect(s.status).not.toBe('finished');
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'B' }); // 9-11 wins it
    expect(s.status).toBe('finished');
  });

  it('never caps the game beyond the configured target score', () => {
    const config = cfg({ timeLimitMinutes: 1, endCap: { kind: 'cap', plus: 1 }, targetScore: 1 });
    let s = ticks(live(config), 60); // horn during the opening point, still 0-0
    s = gameReducer(s, { type: 'GOAL', team: 'A' }); // leader 1 + 1 = 2, clamped to 1
    expect(s.cappedTarget).toBe(1);
    expect(s.status).toBe('finished');
  });

  it('Option A: finishes the current point and ends the game', () => {
    const config = cfg({ timeLimitMinutes: 1, endCap: { kind: 'none' } });
    let s = ticks(live(config), 60);
    expect(s.timeCapReached).toBe(true);
    s = gameReducer(s, { type: 'GOAL', team: 'B' });
    expect(s.status).toBe('finished');
    expect(s.scores.B).toBe(1);
  });

  it('Option C: ends immediately if diff after current point > X, otherwise caps', () => {
    const config = cfg({
      timeLimitMinutes: 1,
      endCap: { kind: 'conditional', plus: 1, minDiff: 1 },
    });
    // Case 1: A leads 2-0, cap hits, A scores -> diff 3 > 1 -> game over.
    let s = run(
      live(config),
      { type: 'GOAL', team: 'A' },
      { type: 'PULL_THROWN' },
      { type: 'GOAL', team: 'A' },
      { type: 'PULL_THROWN' },
    );
    s = ticks(s, 60);
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('finished');

    // Case 2: tied 1-1 after the point -> diff 0, not > 1 -> capped target set, play on.
    let s2 = run(live(config), { type: 'GOAL', team: 'A' }, { type: 'PULL_THROWN' });
    s2 = ticks(s2, 60);
    s2 = gameReducer(s2, { type: 'GOAL', team: 'B' });
    expect(s2.status).not.toBe('finished');
    expect(s2.cappedTarget).toBe(2); // max(1,1)+1
  });

  it('resolves the half-time cap only once the point in progress has finished', () => {
    const config = cfg({
      halfTimeLimitMinutes: 1,
      halfCap: { kind: 'cap', plus: 1 },
      halfScore: 8,
    });
    let s = run(live(config), { type: 'GOAL', team: 'A' }, { type: 'PULL_THROWN' }); // 1-0
    s = ticks(s, 60);
    expect(s.halfTimeCapReached).toBe(true);
    // The horn names no number yet — the point still being played counts towards it.
    expect(s.halfCappedTarget).toBeNull();
    expect(s.assist).toBe('halfCapPending');
    // That point finishes 2-0, so the half lands on the leader (2) plus the cap.
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.halfCappedTarget).toBe(3);
    expect(s.assist).toBe('halfCapReached');
    expect(s.status).not.toBe('halftime');
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' }); // 3-0 reaches the cap
    expect(s.status).toBe('halftime');
  });

  it('caps the half on the score after the point, not the score at the horn', () => {
    // Horn at 4-5 with CAP +1: the point finishes 4-6, so the half is at 7 — not the
    // 6 that capping on the horn score would have given.
    const config = cfg({
      halfTimeLimitMinutes: 1,
      halfCap: { kind: 'cap', plus: 1 },
      halfScore: 8,
      startingOffense: 'A',
    });
    let s = live(config);
    // Walk to 4-5 without touching the clock: only TICK advances it.
    for (const team of ['A', 'B', 'A', 'B', 'A', 'B', 'A', 'B', 'B'] as const) {
      s = run(s, { type: 'GOAL', team }, { type: 'PULL_THROWN' });
    }
    expect(s.scores).toEqual({ A: 4, B: 5 });
    s = ticks(s, 60); // horn sounds mid-point
    expect(s.halfCappedTarget).toBeNull();
    s = gameReducer(s, { type: 'GOAL', team: 'B' }); // point finishes 4-6
    expect(s.halfCappedTarget).toBe(7);
    expect(s.status).not.toBe('halftime');
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'B' }); // 4-7 reaches it
    expect(s.status).toBe('halftime');
  });

  it('never caps the half beyond the configured half score', () => {
    const config = cfg({
      halfTimeLimitMinutes: 1,
      halfCap: { kind: 'cap', plus: 1 },
      halfScore: 1,
    });
    let s = ticks(live(config), 60); // horn during the opening point, still 0-0
    s = gameReducer(s, { type: 'GOAL', team: 'A' }); // leader 1 + 1 = 2, clamped to 1
    expect(s.halfCappedTarget).toBe(1);
    expect(s.status).toBe('halftime');
  });
});

describe('naming a capped target by hand', () => {
  const halfConfig = cfg({
    halfTimeLimitMinutes: 1,
    halfCap: { kind: 'cap', plus: 1 },
    halfScore: 8,
    startingOffense: 'A',
  });

  /** 5-3 with the disc live and nothing on the clock yet — only TICK advances it. */
  function at5_3(config = halfConfig): GameState {
    let s = live(config);
    for (const team of ['A', 'A', 'A', 'A', 'B', 'B', 'B', 'A'] as const) {
      s = run(s, { type: 'GOAL', team }, { type: 'PULL_THROWN' });
    }
    expect(s.scores).toEqual({ A: 5, B: 3 });
    return s;
  }

  it('offers both numbers the point in progress could still settle on', () => {
    const s = ticks(at5_3(), 60);
    expect(s.halfCappedTarget).toBeNull();
    // Leader 5 either stays put (half at 6) or goes to 6 (half at 7).
    expect(capTargetOptions(s, 'half')).toEqual([6, 7]);
    // Nothing to choose before the horn, and nothing to choose about a target no
    // cap has touched.
    expect(capTargetOptions(at5_3(), 'half')).toEqual([]);
    expect(capTargetOptions(s, 'game')).toEqual([]);
  });

  it('names only the one target a tied point can resolve to, but keeps both pickable', () => {
    // 5-5 at the horn: whoever scores leads 6-5, so the half is at 7 either way.
    let s = run(at5_3(), { type: 'GOAL', team: 'B' }, { type: 'PULL_THROWN' });
    s = run(s, { type: 'GOAL', team: 'B' }, { type: 'PULL_THROWN' });
    expect(s.scores).toEqual({ A: 5, B: 5 });
    s = ticks(s, 60);
    expect(s.halfCappedTarget).toBeNull();
    expect(pendingCapOutcomes(s, 'half')).toEqual([7]);
    // 6 stays on offer: the goal that tied it may have come after the horn.
    expect(capTargetOptions(s, 'half')).toEqual([6, 7]);
    expect(gameReducer(s, { type: 'GOAL', team: 'A' }).halfCappedTarget).toBe(7);
    expect(gameReducer(s, { type: 'GOAL', team: 'B' }).halfCappedTarget).toBe(7);
  });

  it('names both targets an untied point can resolve to', () => {
    const s = ticks(at5_3(), 60);
    expect(pendingCapOutcomes(s, 'half')).toEqual([6, 7]);
    // Nothing pending once it has resolved.
    expect(pendingCapOutcomes(gameReducer(s, { type: 'GOAL', team: 'B' }), 'half')).toEqual([]);
  });

  it('names one target from a tie for the end cap too', () => {
    const config = cfg({ timeLimitMinutes: 1, endCap: { kind: 'cap', plus: 1 }, targetScore: 15 });
    let s = at5_3(config);
    s = run(s, { type: 'GOAL', team: 'B' }, { type: 'PULL_THROWN' });
    s = run(s, { type: 'GOAL', team: 'B' }, { type: 'PULL_THROWN' });
    s = ticks(s, 60);
    expect(s.timeCapReached).toBe(true);
    expect(pendingCapOutcomes(s, 'game')).toEqual([7]);
    expect(capTargetOptions(s, 'game')).toEqual([6, 7]);
  });

  it('takes the hand-named half target and lets the next goal alone', () => {
    // The case the picker exists for: the goal that made it 5-3 was scored before the
    // horn, so the point it interrupted is the one already over and the half is 6 —
    // not "6 or 7, we'll see".
    let s = ticks(at5_3(), 60);
    s = gameReducer(s, { type: 'SET_CAP_TARGET', which: 'half', target: 6 });
    expect(s.halfCappedTarget).toBe(6);
    expect(s.halfAnnounced).toBe(true);
    // Silent: a correction to the bookkeeping, not a second cap to announce.
    expect(s.assist).toBe('capTargetSet');
    expect(currentWhistle(s)).toBeNull();
    expect(s.log[s.log.length - 1]).toMatchObject({ type: 'capTargetSet', detail: 'half:6' });
    // GOAL resolves a cap only while its target is null, so the point that finishes
    // after the pick leaves the named number alone rather than recomputing 6 or 7.
    s = gameReducer(s, { type: 'GOAL', team: 'B' }); // 5-4
    expect(s.halfCappedTarget).toBe(6);
    expect(s.status).not.toBe('halftime');
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' }); // 6-4 reaches it
    expect(s.status).toBe('halftime');
  });

  it('keeps the number movable by one after it has resolved', () => {
    let s = ticks(at5_3(), 60);
    s = gameReducer(s, { type: 'GOAL', team: 'B' }); // 5-4, half resolves to 6
    expect(s.halfCappedTarget).toBe(6);
    // The mirror mistake — that goal was scored before the horn too, so the point the
    // horn landed in is still being played and the half is one higher.
    expect(capTargetOptions(s, 'half')).toEqual([6, 7]);
    s = gameReducer(s, { type: 'SET_CAP_TARGET', which: 'half', target: 7 });
    expect(s.halfCappedTarget).toBe(7);
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' }); // 6-4
    expect(s.status).not.toBe('halftime');
  });

  it('refuses a target the score or the configuration has ruled out', () => {
    const s = ticks(at5_3(), 60);
    for (const target of [5, 8, 0, 6.5]) {
      // 5 is already on the board, 8 is two points of doubt away, and the configured
      // half score is the ceiling.
      expect(gameReducer(s, { type: 'SET_CAP_TARGET', which: 'half', target })).toBe(s);
    }
    // No cap on that side of the game at all.
    expect(gameReducer(s, { type: 'SET_CAP_TARGET', which: 'game', target: 6 })).toBe(s);
  });

  it('offers nothing when the bounds leave a single number', () => {
    // Ceiling from the configured half score...
    let s = ticks(at5_3(cfg({ ...halfConfig, halfScore: 6 })), 60);
    expect(capTargetOptions(s, 'half')).toEqual([6]);
    // ...and from the game target, which the half has to stay below to ever arrive:
    // both horns sounded, the game named at 7, so the half can only be 6.
    const bothCaps = cfg({ ...halfConfig, timeLimitMinutes: 1, endCap: { kind: 'cap', plus: 1 } });
    s = ticks(at5_3(bothCaps), 60);
    s = run(
      s,
      { type: 'SET_CAP_TARGET', which: 'game', target: 7 },
      { type: 'SET_CAP_TARGET', which: 'half', target: 6 },
    );
    expect(capTargetOptions(s, 'half')).toEqual([6]);
    expect(halfTargetApplies(s)).toBe(true);
  });

  it('does the same for the end cap', () => {
    const config = cfg({ timeLimitMinutes: 1, endCap: { kind: 'cap', plus: 1 }, targetScore: 15 });
    let s = ticks(at5_3(config), 60);
    expect(s.timeCapReached).toBe(true);
    expect(capTargetOptions(s, 'game')).toEqual([6, 7]);
    s = gameReducer(s, { type: 'SET_CAP_TARGET', which: 'game', target: 6 });
    expect(s.cappedTarget).toBe(6);
    expect(s.gameAnnounced).toBe(true);
    expect(s.assist).toBe('capTargetSet');
    expect(currentWhistle(s)).toBeNull();
    s = gameReducer(s, { type: 'GOAL', team: 'A' }); // 6-3 ends it
    expect(s.status).toBe('finished');
  });

  it('offers nothing for a cap with no number to name', () => {
    // Option A ends the game on the point in progress, so there is no target to move.
    let s = ticks(at5_3(cfg({ timeLimitMinutes: 1, endCap: { kind: 'none' } })), 60);
    expect(capTargetOptions(s, 'game')).toEqual([]);
    // Option C before it resolves: one of its two outcomes is "the game is already
    // over", which a list of targets cannot say. Once resolved it moves like any other.
    const conditional = cfg({
      timeLimitMinutes: 1,
      endCap: { kind: 'conditional', plus: 1, minDiff: 3 },
      targetScore: 15,
    });
    s = ticks(at5_3(conditional), 60);
    expect(capTargetOptions(s, 'game')).toEqual([]);
    s = gameReducer(s, { type: 'GOAL', team: 'B' }); // 5-4, diff 1: game to 6
    expect(s.cappedTarget).toBe(6);
    expect(capTargetOptions(s, 'game')).toEqual([6, 7]);
  });

  it('lets undo take back a hand-named target with the goal it was named over', () => {
    let s = ticks(at5_3(), 60);
    s = gameReducer(s, { type: 'GOAL', team: 'B' }); // 5-4, half resolves to 6
    s = gameReducer(s, { type: 'SET_CAP_TARGET', which: 'half', target: 7 });
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'B' });
    expect(s.scores).toEqual({ A: 5, B: 3 });
    // Back to the horn's own state: pending, with both numbers on offer again.
    expect(s.halfCappedTarget).toBeNull();
    expect(capTargetOptions(s, 'half')).toEqual([6, 7]);
  });

  it('offers nothing once the cap has been spent', () => {
    let s = ticks(at5_3(), 60);
    s = gameReducer(s, { type: 'SET_CAP_TARGET', which: 'half', target: 6 });
    s = run(s, { type: 'GOAL', team: 'A' }); // 6-3 reaches the half
    expect(s.status).toBe('halftime');
    expect(capTargetOptions(s, 'half')).toEqual([]);
  });
});

describe('game target announcement', () => {
  it('names where the game ends the first time a team is one goal short', () => {
    const config = cfg({ targetScore: 3, halfScore: 99, startingOffense: 'A' });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' }); // 1-0
    expect(s.gameAnnounced).toBe(false);
    expect(s.assist).toBe('goalScored');
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' }); // 2-0, one short of 3
    expect(s.assist).toBe('gameAt');
    expect(s.gameAnnounced).toBe(true);
    expect(s.status).not.toBe('finished');
  });

  it('announces it only once, even when both teams get one short', () => {
    const config = cfg({ targetScore: 3, halfScore: 99, startingOffense: 'A' });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' }); // 1-0
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' }); // 2-0
    expect(s.assist).toBe('gameAt');
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'B' }); // 2-1
    // 2-2 leaves B one short too, and is a universe point — the more urgent shout wins,
    // but either way the target is not announced a second time.
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'B' }); // 2-2
    expect(s.assist).toBe('universePoint');
  });

  it('marks the target announced on a universe point even though the shout differs', () => {
    // The chip keys off gameAnnounced, so it must be set whenever the target becomes
    // known — including when "Universe point!" is what actually gets shouted.
    const config = cfg({ targetScore: 3, halfScore: 99, startingOffense: 'A' });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' }); // 1-0
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'B' }); // 1-1
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'B' }); // 1-2, B one short
    expect(s.gameAnnounced).toBe(true);
  });

  it('a resolved end cap announces the target instead of a separate call-out', () => {
    const config = cfg({ timeLimitMinutes: 1, endCap: { kind: 'cap', plus: 1 }, halfScore: 99 });
    let s = run(live(config), { type: 'GOAL', team: 'A' }, { type: 'PULL_THROWN' }); // 1-0
    s = ticks(s, 60);
    expect(s.gameAnnounced).toBe(false);
    s = gameReducer(s, { type: 'GOAL', team: 'A' }); // 2-0, game capped to 3
    expect(s.assist).toBe('capReached');
    expect(s.gameAnnounced).toBe(true);
  });

  it('undoing the announcing goal lets it be announced again', () => {
    const config = cfg({ targetScore: 3, halfScore: 99, startingOffense: 'A' });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' }); // 1-0
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' }); // 2-0
    expect(s.gameAnnounced).toBe(true);
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    expect(s.gameAnnounced).toBe(false);
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.assist).toBe('gameAt');
  });
});

describe('half target applies', () => {
  it('is true while the half score is still what decides half-time', () => {
    expect(halfTargetApplies(live(cfg({ halfScore: 8, targetScore: 15 })))).toBe(true);
  });

  it('is false once half has been played', () => {
    const s = gameReducer(live(cfg({ halfScore: 1 })), { type: 'GOAL', team: 'A' });
    expect(s.halftimePlayed).toBe(true);
    expect(halfTargetApplies(s)).toBe(false);
  });

  it('is false when the game target is at or below the half target', () => {
    // The game-end check runs before the half check, so half can never be reached.
    expect(halfTargetApplies(live(cfg({ halfScore: 8, targetScore: 8 })))).toBe(false);
    expect(halfTargetApplies(live(cfg({ halfScore: 8, targetScore: 5 })))).toBe(false);
  });

  it('is false once an end cap has dropped the game target below the half target', () => {
    const config = cfg({
      halfScore: 8,
      targetScore: 15,
      timeLimitMinutes: 1,
      endCap: { kind: 'cap', plus: 1 },
    });
    let s = run(live(config), { type: 'GOAL', team: 'A' }, { type: 'PULL_THROWN' }); // 1-0
    expect(halfTargetApplies(s)).toBe(true);
    s = ticks(s, 60);
    s = gameReducer(s, { type: 'GOAL', team: 'A' }); // 2-0 -> game capped to 3
    expect(s.cappedTarget).toBe(3);
    // Half was at 8; the game now ends at 3, so naming the half score is meaningless.
    expect(halfTargetApplies(s)).toBe(false);
  });

  it('is false when an Option A time cap will end the game on the next goal', () => {
    const config = cfg({ halfScore: 8, targetScore: 15, timeLimitMinutes: 1 });
    const s = ticks(live({ ...config, endCap: { kind: 'none' } }), 60);
    expect(s.timeCapReached).toBe(true);
    expect(halfTargetApplies(s)).toBe(false);
  });

  it('is false when the half time limit passed with no half cap', () => {
    // Half comes on the next goal whatever the score, so the threshold governs nothing.
    const config = cfg({ halfScore: 8, halfTimeLimitMinutes: 1, halfCap: { kind: 'none' } });
    const s = ticks(live(config), 60);
    expect(s.halfTimeCapReached).toBe(true);
    expect(halfTargetApplies(s)).toBe(false);
  });
});

describe('universe point', () => {
  it('flags a tie one point below the plain target', () => {
    const config = cfg({ targetScore: 3 });
    let s = run(live(config), { type: 'GOAL', team: 'A' }, { type: 'PULL_THROWN' }); // 1-0
    expect(isUniversePoint(s)).toBe(false);
    s = run(s, { type: 'GOAL', team: 'B' }, { type: 'PULL_THROWN' }); // 1-1, not yet at target-1
    expect(isUniversePoint(s)).toBe(false);
    s = gameReducer(s, { type: 'GOAL', team: 'A' }); // 2-1, not tied
    expect(isUniversePoint(s)).toBe(false);
    s = gameReducer(s, { type: 'PULL_THROWN' });
    s = gameReducer(s, { type: 'GOAL', team: 'B' }); // 2-2, tied one below target 3
    expect(s.assist).toBe('universePoint');
    expect(isUniversePoint(s)).toBe(true);
    // The next goal, by either team, ends the game outright.
    s = gameReducer(s, { type: 'PULL_THROWN' });
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('finished');
  });

  it('flags a tie one point below a target just lowered by a time cap', () => {
    // The cap resolves on the goal that ends the point, so the universe point it
    // creates only appears then — never at the horn, which names no target yet.
    const config = cfg({ timeLimitMinutes: 1, endCap: { kind: 'cap', plus: 1 } });
    let s = run(live(config), { type: 'GOAL', team: 'A' }, { type: 'PULL_THROWN' }); // 1-0
    s = run(s, { type: 'GOAL', team: 'B' }, { type: 'PULL_THROWN' }); // 1-1
    s = run(s, { type: 'GOAL', team: 'B' }, { type: 'PULL_THROWN' }); // 1-2
    s = ticks(s, 60);
    expect(s.timeCapReached).toBe(true);
    expect(s.cappedTarget).toBeNull();
    expect(isUniversePoint(s)).toBe(false);
    s = gameReducer(s, { type: 'GOAL', team: 'A' }); // 2-2 -> target = 2 + 1 = 3
    expect(s.cappedTarget).toBe(3);
    expect(isUniversePoint(s)).toBe(true);
    // Universe point outranks the cap announcement: it is the more urgent thing to shout.
    expect(s.assist).toBe('universePoint');
  });

  it('is false once the game has finished', () => {
    const config = cfg({ targetScore: 1 });
    const s = gameReducer(live(config), { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('finished');
    expect(isUniversePoint(s)).toBe(false);
  });
});

describe('game finish', () => {
  it('stays in phase game, status finished, once the target is reached', () => {
    const config = cfg({ targetScore: 1 });
    const s = gameReducer(live(config), { type: 'GOAL', team: 'A' });
    expect(s.phase).toBe('game');
    expect(s.status).toBe('finished');
  });

  it('blocks scoring, timeouts and record events once finished', () => {
    const config = cfg({ targetScore: 1 });
    const s = gameReducer(live(config), { type: 'GOAL', team: 'A' });
    expect(canScore(s).reason).toBe('gameFinished');
    expect(canRecordEvent(s).reason).toBe('gameFinished');
    expect(timeoutAvailability(s, 'A').ok).toBe(false);
    expect(timeoutAvailability(s, 'B').ok).toBe(false);
  });

  it('keeps the game clock running underneath while finished, but stops applying caps', () => {
    const config = cfg({ targetScore: 1, timeLimitMinutes: 1 });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('finished');
    const before = s.gameSeconds;
    s = ticks(s, 60);
    expect(s.gameSeconds).toBe(before + 60);
    // The time limit was blown right through, but a finished game has nothing left
    // for the end-game cap to do.
    expect(s.timeCapReached).toBe(false);
  });

  it('allows undoing the goal that finished the game, resuming with the elapsed clock', () => {
    const config = cfg({ targetScore: 1 });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('finished');
    expect(canUndo(s, 'A').ok).toBe(true);
    s = ticks(s, 10); // reviewing the finished screen for a while
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    expect(s.phase).toBe('game');
    expect(s.status).toBe('live');
    expect(s.scores.A).toBe(0);
    // Undo never touches the game clock — it kept advancing while finished, so the
    // resumed game picks up from there rather than losing the review time.
    expect(s.gameSeconds).toBe(10);
    // Nothing else was recorded in between, so both the goal and the automatic
    // gameEnd entry it triggered are dropped rather than left dangling.
    expect(s.log.some((e) => e.type === 'goal')).toBe(false);
    expect(s.log.some((e) => e.type === 'gameEnd')).toBe(false);
  });

  it('re-finishes once the corrected goal is replayed', () => {
    const config = cfg({ targetScore: 1 });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' }); // mis-tap
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    s = gameReducer(s, { type: 'GOAL', team: 'B' }); // actual scorer
    expect(s.status).toBe('finished');
    expect(s.scores).toEqual({ A: 0, B: 1 });
  });

  it('OPEN_REPORT only moves to the report phase once the game has finished', () => {
    let s = live(cfg({ targetScore: 1 }));
    s = gameReducer(s, { type: 'OPEN_REPORT' });
    expect(s.phase).toBe('game'); // no-op: game not finished yet
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('finished');
    s = gameReducer(s, { type: 'OPEN_REPORT' });
    expect(s.phase).toBe('report');
  });

  it('BACK_TO_GAME returns to the dashboard a finished game left exactly as it was', () => {
    let s = run(
      live(cfg({ targetScore: 1 })),
      { type: 'GOAL', team: 'A' },
      { type: 'OPEN_REPORT' },
    );
    expect(s.phase).toBe('report');
    s = gameReducer(s, { type: 'BACK_TO_GAME' });
    // Still finished, which is what puts "Open report" back on the action row.
    expect(s.phase).toBe('game');
    expect(s.status).toBe('finished');
  });

  it('END_GAME stops the clock and opens the report, without finishing the game', () => {
    // Leaving a game in progress is an interruption, not a result: the report is a
    // layer over it, so the clock stops the way the pause button stops it and the
    // dashboard is waiting on "Resume game" if the volunteer comes back.
    const s = gameReducer(live(), { type: 'END_GAME' });
    expect(s.phase).toBe('report');
    expect(s.status).toBe('paused');
    expect(s.statusBeforePause).toBe('live');
    // The 'gameEnd' entry is still written — it is what gives the report a finish
    // time and a duration.
    expect(s.log[s.log.length - 1].type).toBe('gameEnd');
    expect(gameReducer(s, { type: 'BACK_TO_GAME' })).toMatchObject({
      phase: 'game',
      status: 'paused',
    });
  });

  it('drops the leave entry once play resumes, and the game clock picks up where it stopped', () => {
    let s = ticks(live(), 5);
    s = run(s, { type: 'END_GAME' }, { type: 'BACK_TO_GAME' });
    const stoppedAt = s.gameSeconds;
    s = gameReducer(s, { type: 'SOTG_TOGGLE' });
    expect(s.status).toBe('live');
    expect(s.log.some((e) => e.type === 'gameEnd')).toBe(false);
    // The pause it opened is closed like any other: 'pauseStart' then 'pauseEnd'.
    expect(s.log.slice(-2).map((e) => e.type)).toEqual(['pauseStart', 'pauseEnd']);
    expect(ticks(s, 3).gameSeconds).toBe(stoppedAt + 3);
  });

  it('keeps the leave entry once something else has been recorded over it', () => {
    // Same fallback UNDO_GOAL takes: a note written back on the dashboard, which a
    // pause does not block, is after the entry and rewriting the log under it would
    // be claiming an order that never happened.
    let s = run(
      live(),
      { type: 'END_GAME' },
      { type: 'BACK_TO_GAME' },
      { type: 'NOTE', text: 'x' },
    );
    s = gameReducer(s, { type: 'SOTG_TOGGLE' });
    expect(s.log.filter((e) => e.type === 'gameEnd').length).toBe(1);
  });

  it('records no second end when a game already left is left again', () => {
    const s = run(live(), { type: 'END_GAME' }, { type: 'BACK_TO_GAME' }, { type: 'END_GAME' });
    expect(s.log.filter((e) => e.type === 'gameEnd').length).toBe(1);
    expect(s.phase).toBe('report');
  });
});

describe('timeouts', () => {
  it('enforces the per-half allowance', () => {
    const config = cfg({ timeouts: { ...defaultConfig.timeouts, perHalf: 1 } });
    const s = run(live(config), { type: 'TIMEOUT_START', team: 'A' }, { type: 'TIMEOUT_END' });
    const blocked = gameReducer(s, { type: 'TIMEOUT_START', team: 'A' });
    expect(blocked.status).not.toBe('timeout');
    // Other team still has theirs.
    const okB = gameReducer(s, { type: 'TIMEOUT_START', team: 'B' });
    expect(okB.status).toBe('timeout');
  });

  it('treats both budgets being null the same as zero, never going negative', () => {
    const config = cfg({ timeouts: { ...defaultConfig.timeouts, perHalf: null, perGame: null } });
    expect(timeoutsConfigured(config.timeouts)).toBe(false);
    const s = live(config);
    const blocked = gameReducer(s, { type: 'TIMEOUT_START', team: 'A' });
    expect(blocked.status).not.toBe('timeout');
    expect(blocked.timeoutsUsed.A.half1).toBe(0);
  });

  it('blocks all timeouts when disabled, regardless of budget', () => {
    const config = cfg({
      timeouts: { ...defaultConfig.timeouts, enabled: false, perHalf: 2, perGame: null },
    });
    expect(timeoutsConfigured(config.timeouts)).toBe(false);
    const blocked = gameReducer(live(config), { type: 'TIMEOUT_START', team: 'A' });
    expect(blocked.status).not.toBe('timeout');
  });

  it('blocks timeouts in the last 5 minutes when configured', () => {
    const config = cfg({
      timeLimitMinutes: 10,
      timeouts: { ...defaultConfig.timeouts, disallowLastFiveMinutes: true },
    });
    const s = ticks(live(config), 5 * 60 + 1); // inside the last 5 minutes
    const blocked = gameReducer(s, { type: 'TIMEOUT_START', team: 'A' });
    expect(blocked.status).not.toBe('timeout');
  });

  it('blocks a timeout while a call is unresolved', () => {
    const s = gameReducer(live(), { type: 'CALL_MADE', kind: 'foul', team: 'A' });
    expect(timeoutAvailability(s, 'A').ok).toBe(false);
    expect(timeoutAvailability(s, 'A').reason).toBe('callPending');
    const blocked = gameReducer(s, { type: 'TIMEOUT_START', team: 'A' });
    expect(blocked.status).not.toBe('timeout');

    const resolved = gameReducer(s, { type: 'CALL_RESOLVED', resolution: 'accepted' });
    expect(timeoutAvailability(resolved, 'A').ok).toBe(true);
  });

  it('keeps the game clock running during a regular timeout, but not during SOTG', () => {
    let s = gameReducer(live(), { type: 'TIMEOUT_START', team: 'A' });
    expect(s.status).toBe('timeout');
    s = ticks(s, 10);
    expect(s.gameSeconds).toBe(10);

    const sotg = gameReducer(live(), { type: 'SOTG_TOGGLE' });
    expect(ticks(sotg, 10).gameSeconds).toBe(0);
  });

  it('restarts the pull clock at 0 after a before-pull timeout ends', () => {
    let s = gameReducer(live(), { type: 'GOAL', team: 'A' }); // back to awaitingPull, pull clock at 0
    expect(s.status).toBe('awaitingPull');
    s = ticks(s, 27);
    expect(s.secondary).toMatchObject({ kind: 'pull', seconds: 27 });

    s = gameReducer(s, { type: 'TIMEOUT_START', team: 'A' });
    expect(s.status).toBe('timeout');
    // Before the pull, the timeout runs its plain configured duration (no +15).
    expect(s.secondary).toMatchObject({ kind: 'timeout', afterPull: false, total: 75 });

    s = gameReducer(s, { type: 'TIMEOUT_END' });
    expect(s.status).toBe('awaitingPull');
    expect(s.assist).toBe('timeoutOver');
    // The pull count restarts from 0 (WFDF: the standard pre-pull limits recommence),
    // NOT resumed at the 27 it had reached before the timeout.
    expect(s.secondary).toMatchObject({ kind: 'pull', seconds: 0 });
    s = ticks(s, 1);
    expect(s.secondary).toMatchObject({ kind: 'pull', seconds: 1 });
  });

  it('runs an after-pull timeout for duration + 15 and restarts play live', () => {
    let s = gameReducer(live(), { type: 'TIMEOUT_START', team: 'A' });
    expect(s.status).toBe('timeout');
    // After the pull, the disc stays dead for the configured duration plus a 15 s
    // "offence set" window before it goes live again (a 75 s timeout → 90 s).
    expect(s.secondary).toMatchObject({ kind: 'timeout', afterPull: true, total: 90, seconds: 90 });

    s = ticks(s, 89);
    expect(s.status).toBe('timeout');
    expect(s.secondary).toMatchObject({ seconds: 1 });
    // The second the countdown reaches 0 ends it — no separate TIMEOUT_END needed.
    s = ticks(s, 1);
    expect(s.status).toBe('live'); // disc back in play, not awaiting a pull
    expect(s.assist).toBe('timeoutRestart');
    expect(s.secondary).toBeNull();
  });
});

describe('halves and pulls', () => {
  it('reaching the half score triggers half-time and the second half swaps the pull', () => {
    const config = cfg({ halfScore: 1, startingOffense: 'A' });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'B' });
    expect(s.status).toBe('halftime');
    s = gameReducer(s, { type: 'HALFTIME_END' });
    expect(s.half).toBe(2);
    expect(s.pullingTeam).toBe('A'); // A received first, so A pulls the second half
    expect(s.status).toBe('awaitingPull');
  });

  it('second-half message: no physical swap after an odd number of first-half points', () => {
    const config = cfg({ halfScore: 1, startingOffense: 'A' });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' }); // 1 point (odd)
    expect(s.assist).toBe('goHalftime');
    s = gameReducer(s, { type: 'HALFTIME_END' });
    expect(s.assist).toBe('secondHalfNoSwap');
  });

  it('second-half message: a physical swap is needed after an even number of first-half points', () => {
    const config = cfg({ halfScore: 2, startingOffense: 'A' });
    let s = run(
      live(config),
      { type: 'GOAL', team: 'A' },
      { type: 'PULL_THROWN' },
      { type: 'GOAL', team: 'A' }, // 2 points (even)
    );
    expect(s.status).toBe('halftime');
    expect(s.assist).toBe('goHalftime');
    s = gameReducer(s, { type: 'HALFTIME_END' });
    expect(s.assist).toBe('secondHalfPull');
  });

  it('keeps the game clock running during halftime', () => {
    const config = cfg({ halfScore: 1, startingOffense: 'A' });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'B' });
    expect(s.status).toBe('halftime');
    const before = s.gameSeconds;
    s = ticks(s, 10);
    expect(s.gameSeconds).toBe(before + 10);
  });

  it('names where half is the first time a team is one goal short', () => {
    const config = cfg({ halfScore: 3, startingOffense: 'A' });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' }); // 1-0
    expect(s.assist).toBe('goalScored');
    s = gameReducer(s, { type: 'PULL_THROWN' });
    s = gameReducer(s, { type: 'GOAL', team: 'A' }); // 2-0, one short of halfScore 3
    expect(s.assist).toBe('halfAt');
    expect(s.halfAnnounced).toBe(true);
    expect(s.status).not.toBe('halftime');
    s = gameReducer(s, { type: 'PULL_THROWN' });
    s = gameReducer(s, { type: 'GOAL', team: 'A' }); // 3-0 reaches half
    expect(s.assist).toBe('goHalftime');
    expect(s.status).toBe('halftime');
  });

  it('announces where half is only once, even when both teams get one short', () => {
    // 2-0 announces it; 2-2 must not, or the same fact is shouted twice a game.
    const config = cfg({ halfScore: 3, startingOffense: 'A' });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' }); // 1-0
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' }); // 2-0
    expect(s.assist).toBe('halfAt');
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'B' }); // 2-1
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'B' }); // 2-2, B one short too
    expect(s.assist).toBe('goalScored');
  });

  it('undoing the announcing goal lets it be announced again', () => {
    const config = cfg({ halfScore: 3, startingOffense: 'A' });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' }); // 1-0
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' }); // 2-0
    expect(s.halfAnnounced).toBe(true);
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' }); // back to 1-0
    expect(s.halfAnnounced).toBe(false);
    s = gameReducer(s, { type: 'GOAL', team: 'A' }); // 2-0 again
    expect(s.assist).toBe('halfAt');
  });

  it('a resolved half cap announces the new target instead of a separate call-out', () => {
    const config = cfg({
      halfTimeLimitMinutes: 1,
      halfCap: { kind: 'cap', plus: 1 },
      halfScore: 8,
    });
    let s = run(live(config), { type: 'GOAL', team: 'A' }, { type: 'PULL_THROWN' }); // 1-0
    s = ticks(s, 60);
    s = gameReducer(s, { type: 'GOAL', team: 'B' }); // 1-1, half capped to 2
    expect(s.halfCappedTarget).toBe(2);
    // The cap message already says "half at 2", so it stands in for the one-time
    // call-out rather than being followed by it.
    expect(s.assist).toBe('halfCapReached');
    expect(s.halfAnnounced).toBe(true);
    expect(s.status).not.toBe('halftime');
  });

  it('half by time with no cap: finishes the current point, then goes to half', () => {
    const config = cfg({ halfTimeLimitMinutes: 1, halfCap: { kind: 'none' }, halfScore: 8 });
    // 1-1, still far from the half score, then the half time limit is reached mid-point.
    let s = run(
      live(config),
      { type: 'GOAL', team: 'A' },
      { type: 'PULL_THROWN' },
      { type: 'GOAL', team: 'B' },
      { type: 'PULL_THROWN' },
    );
    s = ticks(s, 60);
    expect(s.halfTimeCapReached).toBe(true);
    expect(s.halfCappedTarget).toBeNull(); // no cap: the half target is untouched
    expect(s.status).not.toBe('halftime'); // the point in progress must finish first
    // The next goal (finishing the current point) sends the game to half-time.
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('halftime');
    expect(s.scores).toEqual({ A: 2, B: 1 });
  });

  it('half by time called right after a goal still plays one more point before half', () => {
    const config = cfg({ halfTimeLimitMinutes: 1, halfCap: { kind: 'none' }, halfScore: 8 });
    // Reach the half time limit during the gap after a goal (status awaitingPull).
    let s = run(live(config), { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('awaitingPull');
    s = ticks(s, 60);
    expect(s.halfTimeCapReached).toBe(true);
    expect(s.status).toBe('awaitingPull'); // no half yet — a point must still be played
    // Play out the ensuing point; only when it finishes does half apply.
    s = gameReducer(s, { type: 'PULL_THROWN' });
    expect(s.status).toBe('live');
    s = gameReducer(s, { type: 'GOAL', team: 'B' });
    expect(s.status).toBe('halftime');
  });

  describe('with half-time switched off', () => {
    const noHalf = (patch: Partial<GameConfig> = {}) =>
      cfg({ halfTimeEnabled: false, halfScore: 2, startingOffense: 'A', ...patch });

    it('plays straight past the half score, with no call-out and no break', () => {
      let s = gameReducer(live(noHalf()), { type: 'GOAL', team: 'A' }); // 1-0, one short
      expect(s.assist).toBe('goalScored');
      expect(s.halfAnnounced).toBe(false);
      s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' }); // 2-0
      expect(s.status).toBe('awaitingPull');
      expect(s.half).toBe(1);
      expect(s.halftimePlayed).toBe(false);
      expect(s.log.some((e) => e.type === 'halftimeStart')).toBe(false);
      expect(halfTargetApplies(s)).toBe(false);
    });

    it('never reaches the half time limit, so neither cap nor chip appears', () => {
      let s = ticks(live(noHalf({ halfTimeLimitMinutes: 1, halfScore: 8 })), 120);
      expect(s.halfTimeCapReached).toBe(false);
      expect(s.log.some((e) => e.type === 'halfTimeCap')).toBe(false);
      s = gameReducer(s, { type: 'GOAL', team: 'A' });
      expect(s.status).toBe('awaitingPull');
      expect(s.halfCappedTarget).toBeNull();
      expect(capTargetOptions(s, 'half')).toEqual([]);
    });

    it('still finishes the game at the target', () => {
      const s = run(
        live(noHalf({ targetScore: 3 })),
        { type: 'GOAL', team: 'A' },
        { type: 'PULL_THROWN' },
        { type: 'GOAL', team: 'A' },
        { type: 'PULL_THROWN' },
        { type: 'GOAL', team: 'A' },
      );
      expect(s.status).toBe('finished');
    });
  });

  describe('with the win conditions switched off', () => {
    const noLimit = (patch: Partial<GameConfig> = {}) =>
      cfg({
        winConditionsEnabled: false,
        targetScore: 2,
        timeLimitMinutes: 1,
        halfTimeEnabled: false,
        startingOffense: 'A',
        ...patch,
      });

    it('plays straight past the target score, with no game point and no universe point', () => {
      let s = gameReducer(live(noLimit()), { type: 'GOAL', team: 'A' }); // 1-0, one short
      expect(s.assist).toBe('goalScored');
      expect(s.gameAnnounced).toBe(false);
      s = run(
        s,
        { type: 'PULL_THROWN' },
        { type: 'GOAL', team: 'B' }, // 1-1: would be universe point at a target of 2
      );
      expect(isUniversePoint(s)).toBe(false);
      expect(s.assist).toBe('goalScored');
      s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' }); // 2-1
      s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' }); // 3-1
      expect(s.status).toBe('awaitingPull');
      expect(s.scores).toEqual({ A: 3, B: 1 });
      expect(capTargetOptions(s, 'game')).toEqual([]);
    });

    it('never reaches the time cap', () => {
      const s = ticks(live(noLimit()), 120);
      expect(s.timeCapReached).toBe(false);
      expect(s.log.some((e) => e.type === 'timeCap')).toBe(false);
      expect(gameReducer(s, { type: 'GOAL', team: 'A' }).status).toBe('awaitingPull');
    });

    it('has no last five minutes to refuse a timeout in', () => {
      const s = ticks(
        live(
          noLimit({
            timeouts: { ...defaultConfig.timeouts, disallowLastFiveMinutes: true },
          }),
        ),
        60,
      );
      expect(timeoutAvailability(s, 'A').ok).toBe(true);
    });

    it('keeps half-time, which is independent of them', () => {
      const s = run(
        live(noLimit({ halfTimeEnabled: true, halfScore: 3 })),
        { type: 'GOAL', team: 'A' },
        { type: 'PULL_THROWN' },
        { type: 'GOAL', team: 'A' },
        { type: 'PULL_THROWN' },
        { type: 'GOAL', team: 'A' },
      );
      expect(s.status).toBe('halftime');
    });

    it('ends only from the menu, and counts as ended there', () => {
      const s = gameReducer(gameReducer(live(noLimit()), { type: 'GOAL', team: 'A' }), {
        type: 'END_GAME',
      });
      expect(s.phase).toBe('report');
      expect(s.status).toBe('paused');
      expect(gameHasEnded(s)).toBe(true);
      // A game played to a target and left the same way may yet be played on.
      const left = gameReducer(gameReducer(live(cfg()), { type: 'GOAL', team: 'A' }), {
        type: 'END_GAME',
      });
      expect(gameHasEnded(left)).toBe(false);
    });
  });

  it('records holds vs breaks correctly', () => {
    // A receives the first pull (offense). A scores = hold; then B receives, A scores = break.
    const s = run(
      live(cfg({ startingOffense: 'A' })),
      { type: 'GOAL', team: 'A' }, // hold for A
      { type: 'PULL_THROWN' },
      { type: 'GOAL', team: 'A' }, // A was pulling -> defense -> break
    );
    expect(s.points[0].isBreak).toBe(false);
    expect(s.points[1].isBreak).toBe(true);
  });

  // The log prints the point length off the goal entry, so it has to carry the
  // same duration the point record does — see pointDurationDetail.
  it('stamps the point duration on the goal log entry', () => {
    const s = gameReducer(ticks(live(), 90), { type: 'GOAL', team: 'A' });
    const goal = s.log[s.log.length - 1];
    expect(s.points[0].durationSeconds).toBe(90);
    expect(goal.pointSeconds).toBe(90);
  });
});

describe('physical endzone sides', () => {
  it('opens with the puller on their starting end and swaps ends every point', () => {
    // startingSide A => A on the left end; startingOffense A => B pulls first, from the right.
    const config = cfg({ startingSide: 'A', startingOffense: 'A' });
    const s0 = started(config);
    expect(leftEndzoneTeam(s0)).toBe('A');
    expect(s0.pullingTeam).toBe('B');
    expect(pullFromSide(s0)).toBe('right');

    // After a point the ends swap: the left end is now the other team.
    const s1 = gameReducer(live(config), { type: 'GOAL', team: 'A' });
    expect(leftEndzoneTeam(s1)).toBe('B');
    expect(s1.pullingTeam).toBe('A'); // scorer pulls next
    expect(pullFromSide(s1)).toBe('right');
  });

  it('a break flips the pulling end (A pulls left, A breaks, A then pulls right)', () => {
    // startingOffense B => A pulls first; startingSide A => A pulls from the left.
    const config = cfg({ startingSide: 'A', startingOffense: 'B' });
    const s0 = started(config);
    expect(s0.pullingTeam).toBe('A');
    expect(pullFromSide(s0)).toBe('left');

    // A pulls (defense); A scores => break; A now pulls from the right end.
    const s1 = gameReducer(live(config), { type: 'GOAL', team: 'A' });
    expect(s1.points[0].isBreak).toBe(true);
    expect(s1.pullingTeam).toBe('A');
    expect(pullFromSide(s1)).toBe('right');
  });

  it('half-time mirrors the opening ends regardless of the first-half flow', () => {
    const config = cfg({ startingSide: 'A', startingOffense: 'A', halfScore: 1 });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('halftime');
    s = gameReducer(s, { type: 'HALFTIME_END' });
    expect(s.half).toBe(2);
    // A opened on the left end; the second half mirrors it, so B is on the left now.
    expect(leftEndzoneTeam(s)).toBe('B');
    expect(s.pullingTeam).toBe('A'); // the opening receiver pulls the second half
    expect(pullFromSide(s)).toBe('right');
  });

  it('restores the endzone side after an undo', () => {
    const config = cfg({ startingSide: 'A', startingOffense: 'A' });
    const before = pullFromSide(started(config));
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' });
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    expect(pullFromSide(s)).toBe(before);
  });
});

describe('player tracking', () => {
  it('adds a player to the right team roster', () => {
    const s = gameReducer(live(), {
      type: 'ADD_PLAYER',
      team: 'A',
      id: 'a7',
      number: '7',
      name: 'Alex',
    });
    expect(s.config.players.A).toHaveLength(1);
    expect(s.config.players.A[0]).toMatchObject({ number: '7', name: 'Alex' });
    expect(s.config.players.B).toHaveLength(0);
  });

  it('ignores an add-player call with no number and no name', () => {
    const before = live();
    const s = gameReducer(before, {
      type: 'ADD_PLAYER',
      team: 'A',
      id: 'a',
      number: '  ',
      name: '',
    });
    expect(s.config.players.A).toHaveLength(0);
  });

  it('removes a player from the roster without touching the other team', () => {
    let s = gameReducer(live(), {
      type: 'ADD_PLAYER',
      team: 'A',
      id: 'a7',
      number: '7',
      name: 'Alex',
    });
    s = gameReducer(s, { type: 'ADD_PLAYER', team: 'A', id: 'a9', number: '9', name: 'Sam' });
    s = gameReducer(s, { type: 'ADD_PLAYER', team: 'B', id: 'b3', number: '3', name: 'Jo' });
    const removedId = s.config.players.A[0].id;

    s = gameReducer(s, { type: 'REMOVE_PLAYER', team: 'A', id: removedId });

    expect(s.config.players.A).toHaveLength(1);
    expect(s.config.players.A[0]).toMatchObject({ number: '9', name: 'Sam' });
    expect(s.config.players.B).toHaveLength(1);
  });

  it('keeps a scored goal log entry after the scorer is removed from the roster', () => {
    let s = gameReducer(live(), {
      type: 'ADD_PLAYER',
      team: 'A',
      id: 'a7',
      number: '7',
      name: 'Alex',
    });
    const scorerId = s.config.players.A[0].id;
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    s = gameReducer(s, { type: 'SET_GOAL_PLAYERS', team: 'A', scorerId, assistId: null });

    s = gameReducer(s, { type: 'REMOVE_PLAYER', team: 'A', id: scorerId });

    expect(s.config.players.A).toHaveLength(0);
    expect(s.points[0].scorerId).toBe(scorerId);
    const goalEntry = [...s.log].reverse().find((e) => e.type === 'goal');
    expect(goalEntry).toMatchObject({ scorerId });
    // Kept aside rather than forgotten, so the log and the report can still name them.
    expect(s.removedPlayers.A).toEqual([{ id: scorerId, number: '7', name: 'Alex' }]);
  });

  it('ignores a remove for a player who is not on the roster', () => {
    const before = gameReducer(live(), {
      type: 'ADD_PLAYER',
      team: 'A',
      id: 'a7',
      number: '7',
      name: 'Alex',
    });
    const s = gameReducer(before, { type: 'REMOVE_PLAYER', team: 'A', id: 'nobody' });
    expect(s).toBe(before);
  });

  it('records scorer and assist on the last point and the matching goal log entry', () => {
    let s = gameReducer(live(), {
      type: 'ADD_PLAYER',
      team: 'A',
      id: 'a7',
      number: '7',
      name: 'Alex',
    });
    s = gameReducer(s, { type: 'ADD_PLAYER', team: 'A', id: 'a9', number: '9', name: 'Sam' });
    const scorerId = s.config.players.A[0].id;
    const assistId = s.config.players.A[1].id;

    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    s = gameReducer(s, { type: 'SET_GOAL_PLAYERS', team: 'A', scorerId, assistId });

    expect(s.points[0]).toMatchObject({ scorerId, assistId });
    const goalEntry = [...s.log].reverse().find((e) => e.type === 'goal');
    expect(goalEntry).toMatchObject({ scorerId, assistId });
  });

  // A Callahan is the answer to "who assisted?" — nobody, by the rules — so it
  // clears the assist rather than sitting beside a stale one, on the point and
  // the log entry alike.
  it('a Callahan clears the assist on both the point and the goal entry', () => {
    let s = gameReducer(live(), {
      type: 'ADD_PLAYER',
      team: 'A',
      id: 'a7',
      number: '7',
      name: 'Alex',
    });
    s = gameReducer(s, { type: 'ADD_PLAYER', team: 'A', id: 'a9', number: '9', name: 'Sam' });
    const scorerId = s.config.players.A[0].id;
    const assistId = s.config.players.A[1].id;

    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    s = gameReducer(s, { type: 'SET_GOAL_PLAYERS', team: 'A', scorerId, assistId, callahan: true });

    expect(s.points[0]).toMatchObject({ scorerId, callahan: true });
    expect(s.points[0].assistId).toBeUndefined();
    const goalEntry = [...s.log].reverse().find((e) => e.type === 'goal');
    expect(goalEntry).toMatchObject({ scorerId, callahan: true });
    expect(goalEntry?.assistId).toBeUndefined();
  });

  it('unticking the Callahan lets the assist be recorded again', () => {
    let s = gameReducer(live(), {
      type: 'ADD_PLAYER',
      team: 'A',
      id: 'a9',
      number: '9',
      name: 'Sam',
    });
    const assistId = s.config.players.A[0].id;
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    s = gameReducer(s, {
      type: 'SET_GOAL_PLAYERS',
      team: 'A',
      scorerId: null,
      assistId: null,
      callahan: true,
    });
    s = gameReducer(s, { type: 'SET_GOAL_PLAYERS', team: 'A', scorerId: null, assistId });

    expect(s.points[0].assistId).toBe(assistId);
    expect(s.points[0].callahan).toBeUndefined();
  });

  it('does nothing if the team does not match the most recent scorer', () => {
    let s = gameReducer(live(), {
      type: 'ADD_PLAYER',
      team: 'B',
      id: 'b3',
      number: '3',
      name: 'Jo',
    });
    const assistId = s.config.players.B[0].id;
    s = gameReducer(s, { type: 'GOAL', team: 'A' }); // A scored, not B
    s = gameReducer(s, { type: 'SET_GOAL_PLAYERS', team: 'B', scorerId: null, assistId });
    expect(s.points[0].scorerId).toBeUndefined();
  });

  it('undo removes the attributed point along with the score', () => {
    let s = gameReducer(live(), {
      type: 'ADD_PLAYER',
      team: 'A',
      id: 'a7',
      number: '7',
      name: 'Alex',
    });
    const scorerId = s.config.players.A[0].id;
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    s = gameReducer(s, { type: 'SET_GOAL_PLAYERS', team: 'A', scorerId, assistId: null });
    expect(s.points).toHaveLength(1);

    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    expect(s.points).toHaveLength(0);
  });
});

describe('turnovers', () => {
  it('is blocked until the pull is thrown, and allowed once the disc is live', () => {
    expect(canTurnover(started()).ok).toBe(false);
    expect(
      gameReducer(started(), { type: 'TURNOVER' }).log.some((e) => e.type === 'turnover'),
    ).toBe(false);

    const s = live(); // default config: A receives the first pull
    expect(canTurnover(s).ok).toBe(true);
    expect(s.possessionTeam).toBe('A');
  });

  it('flips possession without touching who is on offense for the point', () => {
    const s = gameReducer(live(), { type: 'TURNOVER' });
    expect(s.possessionTeam).toBe('B');
    expect(s.offenseTeam).toBe('A'); // fixed for the point, so hold/break stays right
    expect(s.log[s.log.length - 1]).toMatchObject({ type: 'turnover', team: 'A' });

    const back = gameReducer(s, { type: 'TURNOVER' });
    expect(back.possessionTeam).toBe('A');
    expect(back.log[back.log.length - 1]).toMatchObject({ type: 'turnover', team: 'B' });
  });

  it('still counts a goal after a turnover as a break for the defending team', () => {
    let s = gameReducer(live(), { type: 'TURNOVER' }); // A turns it over to B
    s = gameReducer(s, { type: 'GOAL', team: 'B' });
    expect(s.points[0]).toMatchObject({ scoredBy: 'B', offense: 'A', isBreak: true });
  });

  it('records the attacker and defender on the log entry', () => {
    let s = gameReducer(live(), {
      type: 'ADD_PLAYER',
      team: 'A',
      id: 'a7',
      number: '7',
      name: 'Alex',
    });
    s = gameReducer(s, { type: 'ADD_PLAYER', team: 'B', id: 'b3', number: '3', name: 'Sam' });
    const turnoverId = s.config.players.A[0].id;
    const defenseId = s.config.players.B[0].id;

    s = gameReducer(s, { type: 'TURNOVER', turnoverId, defenseId });
    expect(s.log[s.log.length - 1]).toMatchObject({
      type: 'turnover',
      team: 'A',
      turnoverId,
      defenseId,
    });
  });

  it('is blocked while paused, in a timeout and at half-time', () => {
    for (const action of [
      { type: 'SOTG_TOGGLE' },
      { type: 'TIMEOUT_START', team: 'A' },
    ] as Action[]) {
      const s = gameReducer(live(), action);
      expect(canTurnover(s).ok).toBe(false);
      expect(gameReducer(s, { type: 'TURNOVER' }).possessionTeam).toBe(s.possessionTeam);
    }
  });

  it('clears possession between points, so a stale turnover cannot be logged', () => {
    const s = gameReducer(live(), { type: 'GOAL', team: 'A' });
    expect(s.possessionTeam).toBeNull();
    expect(canTurnover(s).ok).toBe(false);

    const next = gameReducer(s, { type: 'PULL_THROWN' });
    expect(next.possessionTeam).toBe('B'); // A scored, so B receives
  });
});

describe('undoing a turnover', () => {
  it('gives the disc back and drops the entry when the turnover is the last thing logged', () => {
    const s = gameReducer(live(), { type: 'TURNOVER' });
    expect(canUndoTurnover(s).ok).toBe(true);

    const back = gameReducer(s, { type: 'UNDO_TURNOVER' });
    expect(back.possessionTeam).toBe('A');
    expect(back.log.some((e) => e.type === 'turnover')).toBe(false);
    expect(back.log.some((e) => e.type === 'undoTurnover')).toBe(false);
  });

  it('logs a visible correction instead once something else has been recorded since', () => {
    let s = gameReducer(live(), { type: 'TURNOVER' });
    s = gameReducer(s, { type: 'TRAVEL', team: 'B' });
    s = gameReducer(s, { type: 'UNDO_TURNOVER' });

    expect(s.possessionTeam).toBe('A');
    expect(s.log.filter((e) => e.type === 'turnover')).toHaveLength(1);
    expect(s.log[s.log.length - 1]).toMatchObject({ type: 'undoTurnover', team: 'A' });
  });

  it('refuses on a point where nothing has been turned over', () => {
    const s = live();
    expect(canUndoTurnover(s).reason).toBe('noTurnoverToUndo');
    expect(gameReducer(s, { type: 'UNDO_TURNOVER' })).toBe(s);
  });

  it('unwinds several turnovers one at a time, and no further', () => {
    let s = run(live(), { type: 'TURNOVER' }, { type: 'TURNOVER' });
    expect(s.possessionTeam).toBe('A');

    s = gameReducer(s, { type: 'UNDO_TURNOVER' });
    expect(s.possessionTeam).toBe('B');
    s = gameReducer(s, { type: 'UNDO_TURNOVER' });
    expect(s.possessionTeam).toBe('A');
    expect(canUndoTurnover(s).ok).toBe(false);
  });

  it('does not reach back into the previous point', () => {
    let s = gameReducer(live(), { type: 'TURNOVER' });
    s = run(s, { type: 'GOAL', team: 'B' }, { type: 'PULL_THROWN' });
    expect(s.possessionTeam).toBe('A'); // B scored, so A receives
    expect(canUndoTurnover(s).ok).toBe(false);
    expect(gameReducer(s, { type: 'UNDO_TURNOVER' }).possessionTeam).toBe('A');
  });

  it('comes back with the point when the goal that ended it is undone', () => {
    let s = gameReducer(live(), { type: 'TURNOVER' });
    s = gameReducer(s, { type: 'GOAL', team: 'B' });
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'B' });

    expect(s.possessionTeam).toBe('B');
    expect(canUndoTurnover(s).ok).toBe(true);
    expect(gameReducer(s, { type: 'UNDO_TURNOVER' }).possessionTeam).toBe('A');
  });

  it('is refused wherever a turnover itself would be', () => {
    const s = gameReducer(live(), { type: 'TURNOVER' });
    for (const action of [
      { type: 'SOTG_TOGGLE' },
      { type: 'TIMEOUT_START', team: 'B' },
    ] as Action[]) {
      const blocked = gameReducer(s, action);
      expect(canUndoTurnover(blocked).ok).toBe(false);
      expect(gameReducer(blocked, { type: 'UNDO_TURNOVER' }).possessionTeam).toBe('B');
    }
  });

  it('puts the possession chip on screen for any tracked mode from the first pull, with no need to wait for a turnover', () => {
    expect(possessionTracked(live())).toBe(false); // statsMode 'none' by default
    expect(possessionTracked(live(cfg({ statsMode: 'teams', trackTurnovers: true })))).toBe(true);
    expect(
      possessionTracked(
        live(cfg({ statsMode: 'players', trackTurnovers: true, trackedTeam: 'A' })),
      ),
    ).toBe(true);
    expect(possessionTracked(live(cfg({ statsMode: 'players', trackTurnovers: true })))).toBe(true);

    // A turnover (or undoing one) never changes whether the chip is on the board —
    // only statsMode does — just what it currently says.
    const s = gameReducer(live(cfg({ statsMode: 'teams', trackTurnovers: true })), {
      type: 'TURNOVER',
    });
    expect(possessionTracked(s)).toBe(true);
    expect(possessionTracked(gameReducer(s, { type: 'UNDO_TURNOVER' }))).toBe(true);
  });
});

/**
 * Passes: the quietest thing the reducer records. Two counters, no log entry, no
 * call-out, no signal, and possession deliberately untouched — a pass completing
 * is exactly what makes it not a turnover.
 */
describe('passes', () => {
  const bothTeams = cfg({ statsMode: 'teams', trackTurnovers: true, trackPasses: true });
  /** A followed team: the other side's passes are optional (see passesFor). */
  const followA = cfg({
    statsMode: 'players',
    trackTurnovers: true,
    trackPasses: true,
    trackedTeam: 'A',
  });

  it('needs turnovers, because possession only moves when the Turn button exists', () => {
    expect(passesTracked(cfg({ statsMode: 'teams', trackPasses: true }))).toBe(false);
    expect(passesTracked(bothTeams)).toBe(true);
    // And nothing to attribute to means nothing to count, whatever the flag says.
    expect(passesTracked(cfg({ statsMode: 'none', trackTurnovers: true, trackPasses: true }))).toBe(
      false,
    );
  });

  it('counts one for whoever holds the disc, and moves nothing else', () => {
    const before = live(bothTeams); // A received the pull
    const s = gameReducer(before, { type: 'PASS' });

    expect(s.passRuns).toEqual([{ team: 'A', passes: 1 }]);
    expect(s.passesCompleted).toEqual({ A: 1, B: 0 });
    // The whole point of a completed pass: the disc stays where it was.
    expect(s.possessionTeam).toBe('A');
    expect(s.scores).toEqual(before.scores);
    expect(s.gameSeconds).toBe(before.gameSeconds);
    // No log entry, and no call-out or signal to fight for the bar.
    expect(s.log).toEqual(before.log);
    expect(s.assist).toBe(before.assist);
  });

  // Each possession is its own run, which is what the badge restarts on and what
  // the per-possession average divides by.
  it('opens a fresh possession on every turnover, and follows the disc into it', () => {
    let s = run(live(bothTeams), { type: 'PASS' }, { type: 'PASS' });
    s = gameReducer(s, { type: 'TURNOVER' }); // A → B
    s = gameReducer(s, { type: 'PASS' });

    expect(s.passRuns).toEqual([
      { team: 'A', passes: 2 },
      { team: 'B', passes: 1 },
    ]);
    // The lifetime totals are unaffected by the split.
    expect(s.passesCompleted).toEqual({ A: 2, B: 1 });
  });

  it('opens the point on one possession for the receiving team', () => {
    expect(live(bothTeams).passRuns).toEqual([{ team: 'A', passes: 0 }]);
    // A game counting no passes keeps no runs at all.
    expect(live(cfg({ statsMode: 'teams', trackTurnovers: true })).passRuns).toEqual([]);
  });

  it('is refused between points, where there is no disc to throw', () => {
    const s = started(bothTeams);
    expect(canPass(s).ok).toBe(false);
    expect(gameReducer(s, { type: 'PASS' })).toBe(s);
  });

  it('counts whoever has the disc, the unfollowed team included', () => {
    const s = live(followA); // A received the pull, and A is the followed team
    expect(canPass(s).ok).toBe(true);
    expect(passTeam(s)).toBe('A');

    const afterTurn = gameReducer(gameReducer(s, { type: 'PASS' }), { type: 'TURNOVER' });
    expect(passTeam(afterTurn)).toBe('B');
    expect(canPass(afterTurn).ok).toBe(true);
    const passed = gameReducer(afterTurn, { type: 'PASS' });
    expect(passed.passRuns).toEqual([
      { team: 'A', passes: 1 },
      { team: 'B', passes: 1 },
    ]);
    expect(passed.passesCompleted).toEqual({ A: 1, B: 1 });
  });

  it('reports the unfollowed team as null until a pass is recorded for them', () => {
    let s = gameReducer(live(followA), { type: 'PASS' });
    expect(passesFor(s, 'A')).toBe(1);
    // Not 0: nobody was counting B, which is a different claim from "B threw none".
    expect(passesFor(s, 'B')).toBeNull();
    expect(passAverageFor(s, 'B')).toBeNull();

    // One pass for B and they get every figure a both-teams game gives them.
    s = run(s, { type: 'TURNOVER' }, { type: 'PASS' }, { type: 'PASS' });
    expect(passesFor(s, 'B')).toBe(2);
    expect(passAverageFor(s, 'B')).toBe(2);
    // Taking it back puts them back to a dash.
    s = run(s, { type: 'UNDO_PASS' }, { type: 'UNDO_PASS' });
    expect(passesFor(s, 'B')).toBeNull();

    // The followed team always has a figure, 0 included.
    expect(passesFor(live(followA), 'A')).toBe(0);
    // And with passes off entirely, neither team has a figure.
    expect(passesFor(live(cfg({ statsMode: 'teams', trackTurnovers: true })), 'A')).toBeNull();
  });

  describe('undo', () => {
    it('takes the last one back off both counters', () => {
      let s = run(live(bothTeams), { type: 'PASS' }, { type: 'PASS' });
      s = gameReducer(s, { type: 'UNDO_PASS' });

      expect(s.passRuns).toEqual([{ team: 'A', passes: 1 }]);
      expect(s.passesCompleted).toEqual({ A: 1, B: 0 });
      expect(s.possessionTeam).toBe('A'); // still nothing to do with possession
    });

    it('refuses with nothing of the holder’s to take back', () => {
      const s = live(bothTeams);
      expect(canUndoPass(s).reason).toBe('noPassToUndo');
      expect(gameReducer(s, { type: 'UNDO_PASS' })).toBe(s);
    });

    // A mis-tap is corrected on the spot. Once the disc has changed hands the
    // preceding pass belongs to the team that gave it away, and silently taking one
    // off them would be worse than refusing. With runs this is structural rather
    // than a rule of its own: the new possession simply has nothing in it.
    it('does not reach back across a turnover', () => {
      let s = gameReducer(live(bothTeams), { type: 'PASS' }); // A: 1
      s = gameReducer(s, { type: 'TURNOVER' }); // now B holds it, with none of their own
      expect(canUndoPass(s).reason).toBe('noPassToUndo');
      expect(gameReducer(s, { type: 'UNDO_PASS' })).toBe(s);
      expect(s.passRuns).toEqual([
        { team: 'A', passes: 1 },
        { team: 'B', passes: 0 },
      ]);
    });

    // Undoing the turnover says that possession never happened, so anything counted
    // into it goes too — including off the lifetime total, which has to stay equal
    // to the sum of the runs for the average to mean anything.
    it('drops the possession an undone turnover opened, passes and all', () => {
      let s = gameReducer(live(bothTeams), { type: 'PASS' }); // A: 1
      s = gameReducer(s, { type: 'TURNOVER' });
      s = run(s, { type: 'PASS' }, { type: 'PASS' }); // B: 2, into a phantom possession
      expect(s.passesCompleted).toEqual({ A: 1, B: 2 });

      s = gameReducer(s, { type: 'UNDO_TURNOVER' });
      expect(s.passRuns).toEqual([{ team: 'A', passes: 1 }]);
      expect(s.passesCompleted).toEqual({ A: 1, B: 0 });
      expect(s.possessionTeam).toBe('A');
    });
  });

  describe('the point boundary', () => {
    it('writes the point’s possessions onto the record and consumes them', () => {
      let s = run(live(bothTeams), { type: 'PASS' }, { type: 'PASS' });
      s = gameReducer(s, { type: 'TURNOVER' });
      s = gameReducer(s, { type: 'PASS' });
      s = gameReducer(s, { type: 'GOAL', team: 'B' });

      expect(s.points[0].passRuns).toEqual([
        { team: 'A', passes: 2 },
        { team: 'B', passes: 1 },
      ]);
      expect(s.passRuns).toEqual([]);
      // The lifetime figure is not reset by the goal — it is what the report reads.
      expect(s.passesCompleted).toEqual({ A: 2, B: 1 });
    });

    // The runs are consumed in the same update the point is appended in, which is
    // what keeps a game-winning goal — where GOAL returns early through finishGame,
    // before the "set up the next point" block — from leaving them counted twice.
    it('consumes them on the goal that finishes the game too', () => {
      const target = cfg({ ...bothTeams, targetScore: 1 });
      let s = run(live(target), { type: 'PASS' }, { type: 'PASS' });
      s = gameReducer(s, { type: 'GOAL', team: 'A' });

      expect(s.status).toBe('finished');
      expect(s.points[0].passRuns).toEqual([{ team: 'A', passes: 2 }]);
      expect(s.passRuns).toEqual([]);
      // Two passes over one possession, counted once.
      expect(passAverageFor(s, 'A')).toBe(2);
    });

    it('leaves the possessions off a point in a game that does not count them', () => {
      const s = gameReducer(live(cfg({ statsMode: 'teams', trackTurnovers: true })), {
        type: 'GOAL',
        team: 'A',
      });
      // Absent, not an empty list: the two would otherwise be indistinguishable.
      expect(s.points[0].passRuns).toBeUndefined();
    });

    it('opens a single fresh possession on the next pull', () => {
      let s = run(live(bothTeams), { type: 'PASS' });
      s = gameReducer(s, { type: 'GOAL', team: 'A' });
      s = gameReducer(s, { type: 'PULL_THROWN' });
      expect(s.passRuns).toEqual([{ team: 'B', passes: 0 }]);
    });

    // Same rule turnoversCommitted follows: undoing the goal puts you back inside
    // the point, so the passes thrown in it are restored — but the lifetime count
    // keeps them, because they really were thrown.
    it('restores the possessions on an undone goal, without rewinding the lifetime count', () => {
      let s = run(live(bothTeams), { type: 'PASS' }, { type: 'PASS' });
      s = gameReducer(s, { type: 'GOAL', team: 'A' });
      s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });

      expect(s.passRuns).toEqual([{ team: 'A', passes: 2 }]);
      expect(s.passesCompleted).toEqual({ A: 2, B: 0 });
      expect(s.points).toEqual([]);
    });
  });

  /**
   * Passes per possession: the team's passes over the number of times they held
   * the disc. A point nobody turned over is one possession, so "the average over
   * the whole point" is the same rule with a denominator of one, not a fallback.
   */
  describe('the per-possession average', () => {
    it('divides by the possessions that team actually had', () => {
      // A: 5 → turn, B: 3 → turn, A: 4 → turn, B: 2 → goal.
      let s = live(bothTeams);
      const passes = (n: number) => {
        for (let i = 0; i < n; i++) s = gameReducer(s, { type: 'PASS' });
      };
      passes(5);
      s = gameReducer(s, { type: 'TURNOVER' });
      passes(3);
      s = gameReducer(s, { type: 'TURNOVER' });
      passes(4);
      s = gameReducer(s, { type: 'TURNOVER' });
      passes(2);

      expect(passAverageFor(s, 'A')).toBe(4.5); // 9 over two possessions
      expect(passAverageFor(s, 'B')).toBe(2.5); // 5 over two possessions
    });

    it('averages over the whole point when nobody turned it over', () => {
      let s = live(bothTeams);
      for (let i = 0; i < 8; i++) s = gameReducer(s, { type: 'PASS' });
      // One possession, so the average is the point's own count.
      expect(passAverageFor(s, 'A')).toBe(8);
    });

    it('carries across points, counting every possession of the game', () => {
      let s = live(bothTeams);
      for (let i = 0; i < 4; i++) s = gameReducer(s, { type: 'PASS' });
      s = gameReducer(s, { type: 'GOAL', team: 'A' }); // A: 4 over 1 possession
      s = gameReducer(s, { type: 'PULL_THROWN' }); // B receives now
      s = gameReducer(s, { type: 'TURNOVER' }); // B → A, no passes for B
      for (let i = 0; i < 2; i++) s = gameReducer(s, { type: 'PASS' });

      expect(passAverageFor(s, 'A')).toBe(3); // (4 + 2) over two possessions
      expect(passAverageFor(s, 'B')).toBe(0); // held once, threw none
    });

    it('is null for a team nobody counted, and for one yet to hold the disc', () => {
      const followed = gameReducer(live(followA), { type: 'PASS' });
      expect(passAverageFor(followed, 'A')).toBe(1);
      expect(passAverageFor(followed, 'B')).toBeNull();
      // Before the first pull there is no possession to divide by.
      expect(passAverageFor(started(bothTeams), 'A')).toBeNull();
      // And a game counting no passes has no average on either side.
      expect(
        passAverageFor(live(cfg({ statsMode: 'teams', trackTurnovers: true })), 'A'),
      ).toBeNull();
    });

    // A game stored before runs were recorded carries a per-team total but not the
    // possessions to divide it by, so the total row reads and this one says nothing
    // rather than inventing a denominator.
    it('is null for a point recorded before possessions were', () => {
      const s: GameState = {
        ...live(bothTeams),
        points: [
          {
            scoredBy: 'A',
            offense: 'A',
            isBreak: false,
            durationSeconds: 30,
            half: 1,
            turnovers: 0,
          },
        ],
        passRuns: [],
        passesCompleted: { A: 12, B: 0 },
      };
      expect(passesFor(s, 'A')).toBe(12);
      expect(passAverageFor(s, 'A')).toBeNull();
    });
  });
});

describe('recorded events (travel, calls, notes)', () => {
  const lastLog = (s: GameState) => s.log[s.log.length - 1];

  it('records a travel against the calling team with no effect on the game', () => {
    const before = live();
    const s = gameReducer(before, { type: 'TRAVEL', team: 'B' });
    expect(lastLog(s)).toMatchObject({ type: 'travel', team: 'B' });
    expect(s.assist).toBe('travel');
    // Nothing about the game itself moved.
    expect(s.scores).toEqual(before.scores);
    expect(s.gameSeconds).toBe(before.gameSeconds);
    expect(s.status).toBe(before.status);
    expect(s.possessionTeam).toBe(before.possessionTeam);
  });

  it('records a travel with no team when the game is not tracking activity', () => {
    const s = gameReducer(live(), { type: 'TRAVEL' });
    expect(lastLog(s)).toMatchObject({ type: 'travel', team: undefined });
  });

  it('opens a pending call with no team when the game is not tracking activity', () => {
    const s = gameReducer(live(), { type: 'CALL_MADE', kind: 'foul' });
    expect(lastLog(s)).toMatchObject({ type: 'call', team: undefined, callKind: 'foul' });
    expect(s.pendingCall).toMatchObject({ kind: 'foul', team: undefined });
  });

  it('stays available during an SOTG pause', () => {
    // A foul called as the teams line up mid-dispute still has to be written down.
    const s = gameReducer(live(), { type: 'SOTG_TOGGLE' });
    expect(canRecordEvent(s).ok).toBe(true);
    expect(gameReducer(s, { type: 'TRAVEL', team: 'A' }).log.some((e) => e.type === 'travel')).toBe(
      true,
    );
  });

  it('blocks recording during a timeout or half-time', () => {
    // Unlike an SOTG pause, a timeout or half-time is a break in play — recording
    // waits for the game to resume, same as scoring does.
    const timeout = gameReducer(live(), { type: 'TIMEOUT_START', team: 'A' });
    expect(canRecordEvent(timeout).ok).toBe(false);
    expect(
      gameReducer(timeout, { type: 'TRAVEL', team: 'A' }).log.some((e) => e.type === 'travel'),
    ).toBe(false);

    const half = gameReducer(live(cfg({ halfScore: 1 })), { type: 'GOAL', team: 'A' });
    expect(half.status).toBe('halftime');
    expect(canRecordEvent(half).ok).toBe(false);
    expect(
      gameReducer(half, { type: 'TRAVEL', team: 'A' }).log.some((e) => e.type === 'travel'),
    ).toBe(false);
  });

  it('blocks travel and every call before the pull is thrown', () => {
    // The disc isn't in play yet, so there's no play for these to describe —
    // off-side included, since nothing has happened yet for the marker to call.
    const s = started();
    expect(s.status).toBe('awaitingPull');
    expect(canRecordEvent(s, { requiresPull: true }).ok).toBe(false);
    expect(canRecordEvent(s, { requiresPull: true }).reason).toBe('pullNotThrown');

    const afterTravel = gameReducer(s, { type: 'TRAVEL', team: 'A' });
    expect(afterTravel.log.some((e) => e.type === 'travel')).toBe(false);

    for (const kind of [
      'foul',
      'stallOut',
      'pick',
      'discDown',
      'out',
      'offside',
      'generic',
    ] as const) {
      const after = gameReducer(s, { type: 'CALL_MADE', kind, team: 'A' });
      expect(after.pendingCall).toBeNull();
    }

    // A note and a stoppage of any kind are still recordable while the teams are
    // lining up: neither is about the disc being live.
    expect(
      gameReducer(s, { type: 'NOTE', text: 'lining up' }).log.some((e) => e.type === 'note'),
    ).toBe(true);
    expect(canStoppage(s).ok).toBe(true);
    expect(
      gameReducer(s, { type: 'STOPPAGE', kind: 'injury', team: 'A' }).pendingStoppage,
    ).toMatchObject({ kind: 'injury' });
  });

  it('records nothing before the game starts or after it ends', () => {
    const finished = run(live(cfg({ targetScore: 1 })), { type: 'GOAL', team: 'A' });
    expect(finished.status).toBe('finished');
    for (const s of [createInitialState(cfg()), finished]) {
      expect(canRecordEvent(s).ok).toBe(false);
      const after = run(
        s,
        { type: 'TRAVEL', team: 'A' },
        { type: 'CALL_MADE', kind: 'foul', team: 'A' },
        { type: 'NOTE', text: 'nope' },
        { type: 'STOPPAGE', kind: 'injury', team: 'A' },
      );
      expect(after.log.length).toBe(s.log.length);
      expect(after.pendingCall).toBeNull();
      expect(after.pendingStoppage).toBeNull();
    }
  });

  it('opens a call against the team that made it, and shows its own signal', () => {
    const s = gameReducer(live(), { type: 'CALL_MADE', kind: 'foul', team: 'B' });
    expect(s.pendingCall).toEqual({ kind: 'foul', team: 'B', elapsedSeconds: 0 });
    expect(lastLog(s)).toMatchObject({ type: 'call', team: 'B', callKind: 'foul' });
    expect(s.assist).toBe('call_foul');
    expect(s.possessionTeam).toBe('A'); // a call never hands the disc over
  });

  it('logs the resolution with how long it took on the game clock', () => {
    let s = gameReducer(live(), { type: 'CALL_MADE', kind: 'pick', team: 'A' });
    s = ticks(s, 14);
    s = gameReducer(s, { type: 'CALL_RESOLVED', resolution: 'contested' });

    expect(s.pendingCall).toBeNull();
    expect(lastLog(s)).toMatchObject({
      type: 'callResolved',
      team: 'A', // still the caller, so the pair reads as one story
      callKind: 'pick',
      resolution: 'contested',
      resolutionSeconds: 14,
    });
    expect(s.assist).toBe('resolution_contested');
  });

  it.each(['stallOut', 'discDown'] as const)(
    'marks a turnover when an accepted %s call is tracked',
    (kind) => {
      let s = gameReducer(live(cfg({ statsMode: 'teams', trackTurnovers: true })), {
        type: 'CALL_MADE',
        kind,
        team: 'B',
      });
      const before = s.possessionTeam; // A, by default config
      s = gameReducer(s, { type: 'CALL_RESOLVED', resolution: 'accepted' });

      expect(s.pendingCall).toBeNull();
      expect(s.possessionTeam).toBe(before === 'A' ? 'B' : 'A');
      expect(s.pointTurnovers).toBe(1);
      expect(s.turnoversCommitted[before!]).toBe(1);
      expect(lastLog(s)).toMatchObject({ type: 'turnover', team: before });
      // The resolution is still what gets announced — the turnover is bookkeeping,
      // same as one tapped by hand.
      expect(s.assist).toBe('resolution_accepted');

      // It reads and undoes exactly like a manually-tapped turnover.
      expect(canUndoTurnover(s).ok).toBe(true);
      const undone = gameReducer(s, { type: 'UNDO_TURNOVER' });
      expect(undone.possessionTeam).toBe(before);
      expect(undone.pointTurnovers).toBe(0);
      expect(lastLog(undone)).toMatchObject({ type: 'callResolved' });
    },
  );

  it.each(['stallOut', 'discDown'] as const)(
    'does not mark a turnover on an accepted %s when stats are off',
    (kind) => {
      let s = gameReducer(live(), { type: 'CALL_MADE', kind, team: 'B' });
      const before = s.possessionTeam;
      s = gameReducer(s, { type: 'CALL_RESOLVED', resolution: 'accepted' });

      expect(s.possessionTeam).toBe(before);
      expect(s.pointTurnovers).toBe(0);
      expect(lastLog(s)).toMatchObject({ type: 'callResolved' });
    },
  );

  it('does not mark a turnover for an accepted call of any other kind, or a contested/retracted stall-out/disc-down', () => {
    const base = live(cfg({ statsMode: 'teams', trackTurnovers: true }));

    const foul = gameReducer(gameReducer(base, { type: 'CALL_MADE', kind: 'foul', team: 'B' }), {
      type: 'CALL_RESOLVED',
      resolution: 'accepted',
    });
    expect(foul.possessionTeam).toBe(base.possessionTeam);
    expect(foul.pointTurnovers).toBe(0);

    for (const kind of ['stallOut', 'discDown'] as const) {
      for (const resolution of ['contested', 'retracted'] as const) {
        const s = gameReducer(gameReducer(base, { type: 'CALL_MADE', kind, team: 'B' }), {
          type: 'CALL_RESOLVED',
          resolution,
        });
        expect(s.possessionTeam).toBe(base.possessionTeam);
        expect(s.pointTurnovers).toBe(0);
      }
    }
  });

  it('refuses a second call until the open one is resolved', () => {
    const first = gameReducer(live(), { type: 'CALL_MADE', kind: 'foul', team: 'A' });
    const second = gameReducer(first, { type: 'CALL_MADE', kind: 'travel' as never, team: 'B' });
    expect(second).toBe(first);

    const resolved = gameReducer(first, { type: 'CALL_RESOLVED', resolution: 'accepted' });
    const next = gameReducer(resolved, { type: 'CALL_MADE', kind: 'stallOut', team: 'B' });
    expect(next.pendingCall).toMatchObject({ kind: 'stallOut', team: 'B' });
  });

  it('ignores a resolution when no call is open', () => {
    const s = live();
    expect(gameReducer(s, { type: 'CALL_RESOLVED', resolution: 'accepted' })).toBe(s);
  });

  it('opens an injury without touching the clock, and logs how long the check took', () => {
    let s = gameReducer(live(), {
      type: 'STOPPAGE',
      kind: 'injury',
      players: [{ team: 'B', playerId: 'p1' }],
    });
    expect(s.pendingStoppage).toEqual({
      kind: 'injury',
      team: 'B',
      players: [{ team: 'B', playerId: 'p1' }],
      elapsedSeconds: 0,
      clockStopped: false,
    });
    expect(lastLog(s)).toMatchObject({ type: 'stoppage', team: 'B', stoppageKind: 'injury' });
    expect(s.assist).toBe('stoppageInjury');

    s = ticks(s, 30);
    const before = s.gameSeconds;
    s = gameReducer(s, { type: 'STOPPAGE_RESOLVED' });

    expect(s.pendingStoppage).toBeNull();
    expect(lastLog(s)).toMatchObject({
      type: 'stoppageResolved',
      team: 'B',
      stoppageKind: 'injury',
      resolutionSeconds: 30,
    });
    expect(s.assist).toBe('resumed');
    // Stoppages never touch the clock, resolving them included — this one settled
    // well within the two-minute grace period.
    expect(s.gameSeconds).toBe(before);
    expect(s.status).toBe('live');
  });

  it('opens a technical stoppage attributed to a team, never a player', () => {
    const s = gameReducer(live(), {
      type: 'STOPPAGE',
      kind: 'technical',
      team: 'A',
      players: [{ team: 'A', playerId: 'p1' }],
    });
    expect(s.pendingStoppage).toEqual({
      kind: 'technical',
      team: 'A',
      players: undefined,
      elapsedSeconds: 0,
      clockStopped: false,
    });
    expect(lastLog(s)).toMatchObject({ type: 'stoppage', team: 'A', stoppageKind: 'technical' });
    expect(s.assist).toBe('stoppageTechnical');
  });

  it('refuses a second stoppage until the open one is resolved', () => {
    const first = gameReducer(live(), { type: 'STOPPAGE', kind: 'injury', team: 'A' });
    const second = gameReducer(first, { type: 'STOPPAGE', kind: 'technical', team: 'B' });
    expect(second).toBe(first);

    const resolved = gameReducer(first, { type: 'STOPPAGE_RESOLVED' });
    const next = gameReducer(resolved, { type: 'STOPPAGE', kind: 'technical', team: 'B' });
    expect(next.pendingStoppage).toMatchObject({ kind: 'technical', team: 'B' });
  });

  it('ignores a resolution when no stoppage is open', () => {
    const s = live();
    expect(gameReducer(s, { type: 'STOPPAGE_RESOLVED' })).toBe(s);
  });

  it('auto-stops the game clock once a stoppage runs unresolved for two minutes', () => {
    let s = gameReducer(live(), {
      type: 'STOPPAGE',
      kind: 'injury',
      players: [{ team: 'A', playerId: 'p1' }],
    });
    s = ticks(s, 119);
    expect(s.status).toBe('live');
    expect(s.gameSeconds).toBe(119);
    expect(s.pendingStoppage).toMatchObject({ elapsedSeconds: 119, clockStopped: false });

    s = ticks(s, 1);
    expect(s.status).toBe('paused');
    expect(s.statusBeforePause).toBe('live');
    expect(s.gameSeconds).toBe(120); // this tick's game-clock second still lands before the freeze
    expect(s.pendingStoppage).toMatchObject({ elapsedSeconds: 120, clockStopped: true });
    expect(lastLog(s)).toMatchObject({
      type: 'stoppageClockStopped',
      team: 'A',
      stoppageKind: 'injury',
    });
    expect(s.assist).toBe('stoppageClockStopped');

    // The game clock is frozen from here, but the stoppage keeps counting for
    // the eventual resolutionSeconds.
    s = ticks(s, 10);
    expect(s.gameSeconds).toBe(120);
    expect(s.pendingStoppage).toMatchObject({ elapsedSeconds: 130 });

    // "Resume game" (STOPPAGE_RESOLVED once clockStopped) un-pauses AND resolves.
    s = gameReducer(s, { type: 'STOPPAGE_RESOLVED' });
    expect(s.status).toBe('live');
    expect(s.statusBeforePause).toBeNull();
    expect(s.pendingStoppage).toBeNull();
    expect(lastLog(s)).toMatchObject({
      type: 'stoppageResolved',
      team: 'A',
      stoppageKind: 'injury',
      resolutionSeconds: 130,
    });
    expect(s.assist).toBe('resumed');

    // The clock resumes ticking normally afterward.
    s = ticks(s, 1);
    expect(s.gameSeconds).toBe(121);
  });

  it('logs a note as free text and stays silent about it', () => {
    const s = gameReducer(live(), { type: 'NOTE', text: '  huge layout by #7  ' });
    expect(lastLog(s)).toMatchObject({ type: 'note', detail: 'huge layout by #7' });
    // `note` maps to neither a call-out nor a signal, so nothing is shown — but the
    // assist key must still change, or the previous announcement would replay.
    expect(s.assist).toBe('note');
  });

  it('drops an empty note instead of logging a blank row', () => {
    const s = live();
    expect(gameReducer(s, { type: 'NOTE', text: '   ' })).toBe(s);
  });

  it('records a note during a timeout and half-time, unlike every other event', () => {
    // A break in play is exactly when a volunteer has a free hand to write
    // something down, and a note is not about the play, so nothing about the
    // break makes it premature. Everything else still waits for play to resume.
    const timeout = gameReducer(live(), { type: 'TIMEOUT_START', team: 'A' });
    expect(timeout.status).toBe('timeout');

    const noted = gameReducer(timeout, { type: 'NOTE', text: 'sub for #4' });
    expect(lastLog(noted)).toMatchObject({ type: 'note', detail: 'sub for #4' });

    const halftime = gameReducer(live(cfg({ halfScore: 1 })), { type: 'GOAL', team: 'A' });
    expect(halftime.status).toBe('halftime');
    expect(
      gameReducer(halftime, { type: 'NOTE', text: 'captains talked' }).log.some(
        (e) => e.type === 'note',
      ),
    ).toBe(true);

    // Travel and calls are unchanged: a break is still a break for anything that
    // describes the play. A stoppage is the exception — see canStoppage.
    for (const action of [
      { type: 'TRAVEL', team: 'A' },
      { type: 'CALL_MADE', kind: 'foul', team: 'A' },
    ] as const) {
      expect(gameReducer(timeout, action).log).toBe(timeout.log);
    }
  });
});

/**
 * A stoppage (injury/technical) and a clock stop (SOTG, manual pause) can be raised
 * at any moment of a game in progress. Whatever was counting at the time freezes and
 * picks up from exactly where it was — the pull clock, a running timeout, the
 * half-time break, and an open call's discussion timer.
 */
describe('a stoppage raised over whatever else was running', () => {
  const pullSeconds = (s: GameState) => (s.secondary?.kind === 'pull' ? s.secondary.seconds : null);
  const breakSeconds = (s: GameState) => s.secondary?.seconds ?? null;
  const lastLog = (s: GameState) => s.log[s.log.length - 1];

  it('is available between points, during a timeout and during half-time', () => {
    const timeout = gameReducer(live(), { type: 'TIMEOUT_START', team: 'A' });
    const halftime = gameReducer(live(cfg({ halfScore: 1 })), { type: 'GOAL', team: 'A' });
    expect(halftime.status).toBe('halftime');

    for (const s of [started(), live(), timeout, halftime]) {
      expect(canStoppage(s).ok).toBe(true);
      expect(gameReducer(s, { type: 'STOPPAGE', kind: 'injury' }).pendingStoppage).not.toBeNull();
      expect(gameReducer(s, { type: 'SOTG_TOGGLE' }).status).toBe('paused');
    }
  });

  it('is refused before the game starts and once it has finished', () => {
    expect(canStoppage(createInitialState(cfg())).reason).toBe('gameNotStarted');
    // The game reached its target: still on the game screen (so the finishing goal can
    // be undone), but nothing is left to stop.
    const finished = gameReducer(live(cfg({ targetScore: 1 })), { type: 'GOAL', team: 'A' });
    expect(finished.status).toBe('finished');
    expect(canStoppage(finished).reason).toBe('gameFinished');
  });

  it('refuses a second stoppage — including an SOTG one — until the open one is resolved', () => {
    const injury = gameReducer(live(), { type: 'STOPPAGE', kind: 'injury' });
    expect(canStoppage(injury).reason).toBe('stoppageInProgress');
    expect(gameReducer(injury, { type: 'SOTG_TOGGLE' })).toBe(injury);

    const sotg = gameReducer(live(), { type: 'SOTG_TOGGLE' });
    expect(canStoppage(sotg).reason).toBe('stoppageInProgress');
    expect(gameReducer(sotg, { type: 'STOPPAGE', kind: 'technical' })).toBe(sotg);
  });

  it('freezes the pull clock between points and resumes it where it was', () => {
    let s = ticks(started(), 20);
    expect(pullSeconds(s)).toBe(20);

    s = gameReducer(s, { type: 'STOPPAGE', kind: 'injury' });
    s = ticks(s, 30);
    expect(pullSeconds(s)).toBe(20); // the teams are not lining up during an injury
    expect(s.gameSeconds).toBe(50); // ...but the game clock is untouched by a stoppage
    // Nor can the pull be thrown into it.
    expect(gameReducer(s, { type: 'PULL_THROWN' })).toBe(s);

    s = ticks(gameReducer(s, { type: 'STOPPAGE_RESOLVED' }), 5);
    expect(pullSeconds(s)).toBe(25);
  });

  it('freezes the pull clock AND the game clock for an SOTG stoppage', () => {
    let s = ticks(started(), 20);
    s = gameReducer(s, { type: 'SOTG_TOGGLE' });
    const gameSeconds = s.gameSeconds;

    s = ticks(s, 30);
    expect(pullSeconds(s)).toBe(20);
    expect(s.gameSeconds).toBe(gameSeconds);

    s = ticks(gameReducer(s, { type: 'SOTG_TOGGLE' }), 5);
    expect(s.status).toBe('awaitingPull');
    expect(pullSeconds(s)).toBe(25);
    expect(s.gameSeconds).toBe(gameSeconds + 5);
  });

  it('attributes an SOTG stoppage to a team, and carries it through to the resume log', () => {
    let s = gameReducer(live(), { type: 'SOTG_TOGGLE', team: 'B' });
    expect(s.pauseTeam).toBe('B');
    expect(lastLog(s)).toMatchObject({ type: 'sotgStart', team: 'B' });

    s = gameReducer(s, { type: 'SOTG_TOGGLE' });
    expect(s.pauseTeam).toBeNull();
    expect(lastLog(s)).toMatchObject({ type: 'sotgEnd', team: 'B' });
  });

  it('leaves no team on an SOTG stoppage when the game is not tracking activity', () => {
    const s = gameReducer(live(), { type: 'SOTG_TOGGLE' });
    expect(s.pauseTeam).toBeNull();
    expect(lastLog(s)).toMatchObject({ type: 'sotgStart', team: undefined });
  });

  it('freezes a running timeout and resumes it where it was', () => {
    let s = ticks(gameReducer(live(), { type: 'TIMEOUT_START', team: 'A' }), 10);
    const left = breakSeconds(s);

    s = ticks(gameReducer(s, { type: 'STOPPAGE', kind: 'technical' }), 30);
    expect(breakSeconds(s)).toBe(left);
    expect(gameReducer(s, { type: 'TIMEOUT_END' })).toBe(s); // the stoppage answers first

    s = ticks(gameReducer(s, { type: 'STOPPAGE_RESOLVED' }), 5);
    expect(s.status).toBe('timeout');
    expect(breakSeconds(s)).toBe((left ?? 0) - 5);
  });

  it('keeps the timeout its own way back when an SOTG stoppage interrupts it', () => {
    // statusBeforeTimeout and statusBeforePause are separate fields for exactly this:
    // the pause remembers 'timeout', the timeout still remembers 'awaitingPull'.
    let s = gameReducer(started(), { type: 'TIMEOUT_START', team: 'A' });
    expect(s.statusBeforeTimeout).toBe('awaitingPull');

    s = ticks(gameReducer(ticks(s, 10), { type: 'SOTG_TOGGLE' }), 30);
    expect(s.status).toBe('paused');
    expect(s.statusBeforePause).toBe('timeout');
    expect(s.statusBeforeTimeout).toBe('awaitingPull');
    expect(s.gameSeconds).toBe(10);

    s = gameReducer(s, { type: 'SOTG_TOGGLE' });
    expect(s.status).toBe('timeout');

    // And the before-pull timeout still ends back on a fresh pull clock, not 'live'.
    s = gameReducer(s, { type: 'TIMEOUT_END' });
    expect(s.status).toBe('awaitingPull');
    expect(s.secondary).toMatchObject({ kind: 'pull', seconds: 0 });
  });

  it('freezes the half-time break and holds the second half until it is resolved', () => {
    let s = ticks(gameReducer(live(cfg({ halfScore: 1 })), { type: 'GOAL', team: 'A' }), 10);
    const left = breakSeconds(s);

    s = ticks(gameReducer(s, { type: 'STOPPAGE', kind: 'injury' }), 30);
    expect(breakSeconds(s)).toBe(left);
    expect(gameReducer(s, { type: 'HALFTIME_END' })).toBe(s);

    s = gameReducer(gameReducer(s, { type: 'STOPPAGE_RESOLVED' }), { type: 'HALFTIME_END' });
    expect(s.half).toBe(2);
  });

  it("freezes an open call's discussion timer, and logs only the time it really had", () => {
    let s = ticks(gameReducer(live(), { type: 'CALL_MADE', kind: 'foul', team: 'A' }), 12);
    expect(s.pendingCall).toMatchObject({ elapsedSeconds: 12 });

    // The injury interrupts the discussion, so its 30 s are not the players' to answer for.
    s = ticks(gameReducer(s, { type: 'STOPPAGE', kind: 'injury' }), 30);
    expect(s.pendingCall).toMatchObject({ elapsedSeconds: 12 });
    expect(s.pendingStoppage).toMatchObject({ elapsedSeconds: 30 });

    s = ticks(gameReducer(s, { type: 'STOPPAGE_RESOLVED' }), 3);
    expect(s.pendingCall).toMatchObject({ elapsedSeconds: 15 });

    s = gameReducer(s, { type: 'CALL_RESOLVED', resolution: 'accepted' });
    expect(lastLog(s)).toMatchObject({ type: 'callResolved', resolutionSeconds: 15 });
  });

  it("freezes an open call's discussion timer for an SOTG stoppage too", () => {
    let s = ticks(gameReducer(live(), { type: 'CALL_MADE', kind: 'pick', team: 'B' }), 12);
    s = ticks(gameReducer(s, { type: 'SOTG_TOGGLE' }), 30);
    expect(s.pendingCall).toMatchObject({ elapsedSeconds: 12 });

    s = ticks(gameReducer(s, { type: 'SOTG_TOGGLE' }), 3);
    expect(s.pendingCall).toMatchObject({ elapsedSeconds: 15 });
  });

  it('holds the call resolution until the stoppage that froze it is cleared', () => {
    let s = ticks(gameReducer(live(), { type: 'CALL_MADE', kind: 'foul', team: 'A' }), 12);
    s = gameReducer(s, { type: 'STOPPAGE', kind: 'injury' });

    // The three answers are off the screen (see CallResolutionRow), so the reducer
    // refuses them too rather than leaving a path the UI no longer offers.
    const attempted = gameReducer(s, { type: 'CALL_RESOLVED', resolution: 'accepted' });
    expect(attempted).toBe(s);
    expect(s.pendingCall).toMatchObject({ kind: 'foul', elapsedSeconds: 12 });

    s = gameReducer(gameReducer(s, { type: 'STOPPAGE_RESOLVED' }), {
      type: 'CALL_RESOLVED',
      resolution: 'accepted',
    });
    expect(s.pendingCall).toBeNull();
    expect(lastLog(s)).toMatchObject({ type: 'callResolved', resolutionSeconds: 12 });
  });

  it('holds the call resolution through an SOTG pause as well', () => {
    let s = gameReducer(live(), { type: 'CALL_MADE', kind: 'pick', team: 'B' });
    s = gameReducer(s, { type: 'SOTG_TOGGLE' });
    expect(gameReducer(s, { type: 'CALL_RESOLVED', resolution: 'contested' })).toBe(s);

    s = gameReducer(gameReducer(s, { type: 'SOTG_TOGGLE' }), {
      type: 'CALL_RESOLVED',
      resolution: 'contested',
    });
    expect(s.pendingCall).toBeNull();
  });

  it('refuses a timeout while a stoppage is open', () => {
    const s = gameReducer(live(), { type: 'STOPPAGE', kind: 'injury' });
    expect(timeoutAvailability(s, 'A').reason).toBe('stoppageInProgress');
    expect(gameReducer(s, { type: 'TIMEOUT_START', team: 'A' })).toBe(s);
  });

  it('refuses scoring and turnovers while a stoppage is open', () => {
    const s = gameReducer(live(), { type: 'STOPPAGE', kind: 'injury' });
    expect(canScore(s).reason).toBe('stoppageInProgress');
    expect(canTurnover(s).reason).toBe('stoppageInProgress');
    expect(gameReducer(s, { type: 'GOAL', team: 'A' })).toBe(s);
    expect(gameReducer(s, { type: 'TURNOVER' })).toBe(s);
  });
});

describe('scheduled kickoff', () => {
  afterEach(() => vi.useRealTimers());
  /** 10:05, the kickoff every test here schedules. */
  const startingAtMs = new Date('2024-06-01T10:05:00').getTime();

  it('holds the game at awaitingStart until the scheduled time, then opens the pull on its own', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-06-01T10:00:00'));
    const config = cfg({ startingTime: { enabled: true, time: '10:05' } });

    let s = gameReducer(createInitialState(config), { type: 'START_GAME', config, startingAtMs });
    expect(s.phase).toBe('game');
    expect(s.status).toBe('awaitingStart');
    expect(s.startingAtMs).toBe(startingAtMs);
    expect(canScore(s).reason).toBe('gameNotStarted');
    expect(canRecordEvent(s).reason).toBe('gameNotStarted');
    expect(canUndo(s, 'A').reason).toBe('gameNotStarted');
    // A goal attempt (or any TICK before the scheduled time) changes nothing.
    expect(gameReducer(s, { type: 'GOAL', team: 'A' }).scores.A).toBe(0);

    vi.setSystemTime(new Date('2024-06-01T10:04:59'));
    s = gameReducer(s, { type: 'TICK' });
    expect(s.status).toBe('awaitingStart');
    expect(s.gameSeconds).toBe(0); // the game clock doesn't run before kickoff

    vi.setSystemTime(new Date('2024-06-01T10:05:00'));
    s = gameReducer(s, { type: 'TICK' });
    expect(s.status).toBe('awaitingPull');
    expect(s.startingAtMs).toBeNull();
    expect(s.assist).toBe('firstPull');
    expect(s.log[s.log.length - 1]).toMatchObject({ type: 'gameStart' });
    expect(canScore({ ...s, status: 'live' }).ok).toBe(true);
  });

  it('waits for a manual "Start game" tap if the configured time has already passed', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-06-01T10:10:00'));
    const config = cfg({ startingTime: { enabled: true, time: '10:05' } });

    const s = gameReducer(createInitialState(config), { type: 'START_GAME', config, startingAtMs });
    expect(s.status).toBe('notStarted');
    expect(s.startingAtMs).toBeNull();

    const opened = gameReducer(s, { type: 'BEGIN_PLAY' });
    expect(opened.status).toBe('awaitingPull');
  });

  it('waits for a manual "Start game" tap when no kickoff is scheduled', () => {
    const config = cfg();
    const s = gameReducer(createInitialState(config), { type: 'START_GAME', config });
    expect(s.phase).toBe('game');
    expect(s.status).toBe('notStarted');
    expect(s.startingAtMs).toBeNull();
    expect(canScore(s).reason).toBe('gameNotStarted');
    expect(canRecordEvent(s).reason).toBe('gameNotStarted');
    expect(canUndo(s, 'A').reason).toBe('gameNotStarted');
    // A goal attempt, or any TICK, changes nothing before "Start game" is tapped.
    expect(gameReducer(s, { type: 'GOAL', team: 'A' }).scores.A).toBe(0);
    expect(gameReducer(s, { type: 'TICK' }).status).toBe('notStarted');

    const opened = gameReducer(s, { type: 'BEGIN_PLAY' });
    expect(opened.status).toBe('awaitingPull');
    expect(opened.assist).toBe('firstPull');
  });

  it('lets the volunteer tap "Start game" early to override a scheduled kickoff', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-06-01T10:00:00'));
    const config = cfg({ startingTime: { enabled: true, time: '10:05' } });
    const s = gameReducer(createInitialState(config), { type: 'START_GAME', config, startingAtMs });
    expect(s.status).toBe('awaitingStart');

    // Tapped well before the scheduled time — opens the pull right away instead of
    // waiting for TICK to reach startingAtMs.
    const opened = gameReducer(s, { type: 'BEGIN_PLAY' });
    expect(opened.status).toBe('awaitingPull');
    expect(opened.startingAtMs).toBeNull();
  });

  it('starts immediately when no starting time is configured, as before', () => {
    const s = started();
    expect(s.status).toBe('awaitingPull');
    expect(s.startingAtMs).toBeNull();
  });

  it('blows the one-minute warning once, exactly a minute before a scheduled start', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-06-01T10:00:00'));
    const config = cfg({ startingTime: { enabled: true, time: '10:05' } });
    let s = gameReducer(createInitialState(config), { type: 'START_GAME', config, startingAtMs });
    expect(s.startWarned).toBe(false);

    // More than a minute out: no warning yet.
    vi.setSystemTime(new Date('2024-06-01T10:03:59'));
    s = gameReducer(s, { type: 'TICK' });
    expect(s.startWarned).toBe(false);
    expect(s.assist).not.toBe('startWarning');

    // Exactly a minute out: the warning fires and latches.
    vi.setSystemTime(new Date('2024-06-01T10:04:00'));
    s = gameReducer(s, { type: 'TICK' });
    expect(s.startWarned).toBe(true);
    expect(s.assist).toBe('startWarning');

    // It never fires twice — a later tick leaves an unrelated assist alone.
    s = { ...s, assist: 'goalScored' };
    vi.setSystemTime(new Date('2024-06-01T10:04:30'));
    s = gameReducer(s, { type: 'TICK' });
    expect(s.assist).toBe('goalScored');
  });

  it('skips the one-minute warning when the scheduled start is already under a minute away', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-06-01T10:04:30')); // 30 s before 10:05
    const config = cfg({ startingTime: { enabled: true, time: '10:05' } });
    let s = gameReducer(createInitialState(config), { type: 'START_GAME', config, startingAtMs });
    expect(s.status).toBe('awaitingStart');
    expect(s.startWarned).toBe(true); // seeded — too close for a one-minute warning

    vi.setSystemTime(new Date('2024-06-01T10:04:45'));
    s = gameReducer(s, { type: 'TICK' });
    expect(s.assist).not.toBe('startWarning');
  });

  it('ignores a "Start game" tap once the game is already under way', () => {
    const s = live();
    expect(gameReducer(s, { type: 'BEGIN_PLAY' })).toBe(s);
  });
});

describe('water breaks', () => {
  const hot = (patch: Partial<GameConfig['waterBreaks']> = {}) =>
    cfg({ waterBreaks: { enabled: true, atScores: [4, 12], durationSeconds: 180, ...patch } });

  /** Plays `n` goals for A, each one point long (pull, goal, next pull, ...). */
  function goalsForA(state: GameState, n: number): GameState {
    let s = state;
    for (let i = 0; i < n; i++) {
      if (s.status === 'awaitingPull') s = gameReducer(s, { type: 'PULL_THROWN' });
      s = gameReducer(s, { type: 'GOAL', team: 'A' });
    }
    return s;
  }

  it('calls one automatically when the first team reaches a configured score', () => {
    const s = goalsForA(started(hot()), 4);

    expect(s.scores.A).toBe(4);
    expect(s.status).toBe('waterBreak');
    expect(s.secondary).toEqual({ kind: 'waterBreak', seconds: 0, total: 180 });
    expect(s.waterBreaksTaken).toEqual([4]);
    expect(s.assist).toBe('goWaterBreak');
    expect(s.log[s.log.length - 1].type).toBe('waterBreakStart');
  });

  it('never calls the same one twice, whichever team gets there first', () => {
    let s = goalsForA(started(hot()), 4);
    s = gameReducer(s, { type: 'WATER_BREAK_END' });

    // B catches up to 4 — the score is reached again, the break is not.
    s = gameReducer(s, { type: 'PULL_THROWN' });
    s = gameReducer(s, { type: 'GOAL', team: 'B' });
    expect(s.status).toBe('awaitingPull');
    expect(s.waterBreaksTaken).toEqual([4]);
  });

  it('leaves the game alone when automatic breaks are switched off', () => {
    const s = goalsForA(started(cfg()), 4);
    expect(s.status).toBe('awaitingPull');
    expect(s.waterBreaksTaken).toEqual([]);
  });

  it('gives way to half-time, and spends the score doing it', () => {
    // Half at 4 and a break at 4: the longer break wins and the water break is
    // marked used, so it can never fire on the way back from half-time.
    const s = goalsForA(started(cfg({ ...hot(), halfScore: 4 })), 4);

    expect(s.status).toBe('halftime');
    expect(s.waterBreaksTaken).toEqual([4]);
    expect(s.assist).toBe('goHalftime');
  });

  it('never interrupts the game that goal just finished', () => {
    // Game to 4 and a break at 4: the goal that reaches the target ends the game,
    // and the break never gets a look in.
    const s = goalsForA(started(cfg({ ...hot(), targetScore: 4, halfScore: 4 })), 4);
    expect(s.status).toBe('finished');
    expect(s.log.some((e) => e.type === 'waterBreakStart')).toBe(false);
  });

  it('counts up, keeps going past the duration, and announces the crossing once', () => {
    let s = goalsForA(started(hot({ durationSeconds: 20 })), 4);

    s = ticks(s, 19);
    expect(s.secondary?.seconds).toBe(19);
    expect(s.assist).toBe('goWaterBreak');

    s = ticks(s, 1);
    expect(s.secondary?.seconds).toBe(20);
    expect(s.assist).toBe('waterBreakDue');

    // Still running afterwards — nothing ends it but the volunteer — and the
    // crossing is not re-announced.
    s = { ...s, assist: 'goalScored' };
    s = ticks(s, 5);
    expect(s.status).toBe('waterBreak');
    expect(s.secondary?.seconds).toBe(25);
    expect(s.assist).toBe('goalScored');
  });

  it('keeps the game clock running, and freezes the break clock under a stoppage', () => {
    let s = goalsForA(started(hot()), 4);
    const clockAtBreak = s.gameSeconds;

    s = ticks(s, 5);
    expect(s.gameSeconds).toBe(clockAtBreak + 5);
    expect(s.secondary?.seconds).toBe(5);

    s = gameReducer(s, { type: 'STOPPAGE', kind: 'injury' });
    s = ticks(s, 10);
    expect(s.secondary?.seconds).toBe(5); // frozen where it was
    expect(s.gameSeconds).toBe(clockAtBreak + 15); // the game clock is not

    // And the break can't be ended out from under the open stoppage.
    expect(gameReducer(s, { type: 'WATER_BREAK_END' }).status).toBe('waterBreak');

    s = gameReducer(s, { type: 'STOPPAGE_RESOLVED' });
    s = ticks(s, 2);
    expect(s.secondary?.seconds).toBe(7); // picks up from exactly where it stopped
  });

  it('hands back to the pull with the pull clock restarted', () => {
    let s = goalsForA(started(hot()), 4);
    const puller = s.pullingTeam;
    s = ticks(s, 200);
    s = gameReducer(s, { type: 'WATER_BREAK_END' });

    expect(s.status).toBe('awaitingPull');
    expect(s.secondary).toEqual({ kind: 'pull', seconds: 0, total: 75 });
    expect(s.pullingTeam).toBe(puller); // a break is not a point: nothing about it moves on
    expect(s.assist).toBe('waterBreakOver');
    expect(s.log[s.log.length - 1].type).toBe('waterBreakEnd');
  });

  it('locks the score and blocks recorded events while it runs, but not a stoppage', () => {
    const s = goalsForA(started(hot()), 4);

    expect(canScore(s)).toEqual({ ok: false, reason: 'waterBreakActive' });
    expect(gameReducer(s, { type: 'GOAL', team: 'A' }).scores.A).toBe(4);
    expect(canRecordEvent(s)).toEqual({ ok: false, reason: 'waterBreakActive' });
    // A note is written from the log dialog, which stays open through any break.
    expect(canRecordEvent(s, { allowDuringBreaks: true }).ok).toBe(true);
    expect(canStoppage(s).ok).toBe(true);
    expect(timeoutAvailability(s, 'A')).toEqual({ ok: false, reason: 'timeoutNotNow' });
  });

  it('undoes the goal that triggered it, break and log entry included', () => {
    let s = goalsForA(started(hot()), 4);
    expect(s.status).toBe('waterBreak');

    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });

    expect(s.scores.A).toBe(3);
    expect(s.status).toBe('live'); // back into the point that goal ended
    expect(s.waterBreaksTaken).toEqual([]); // and the break is due again
    expect(s.log.some((e) => e.type === 'waterBreakStart')).toBe(false);
    expect(s.log.some((e) => e.type === 'goal' && e.detail?.startsWith('4-'))).toBe(false);
  });

  it('can be called by hand between points, and only there', () => {
    const s = live(cfg());

    expect(canWaterBreak(s)).toEqual({ ok: false, reason: 'waterBreakNotNow' });
    expect(gameReducer(s, { type: 'WATER_BREAK_START' })).toBe(s);

    const between = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(canWaterBreak(between).ok).toBe(true);
    const onBreak = gameReducer(between, { type: 'WATER_BREAK_START' });
    expect(onBreak.status).toBe('waterBreak');
    expect(onBreak.secondary).toEqual({ kind: 'waterBreak', seconds: 0, total: 180 });
  });

  it('is refused by hand before the game starts, once it is over, and under a stoppage', () => {
    expect(canWaterBreak(createInitialState(cfg()))).toEqual({
      ok: false,
      reason: 'gameNotStarted',
    });

    const halted = gameReducer(gameReducer(live(), { type: 'GOAL', team: 'A' }), {
      type: 'STOPPAGE',
      kind: 'injury',
    });
    expect(canWaterBreak(halted)).toEqual({ ok: false, reason: 'stoppageInProgress' });

    const finished = gameReducer(live(cfg({ targetScore: 1, halfScore: 1 })), {
      type: 'GOAL',
      team: 'A',
    });
    expect(finished.status).toBe('finished');
    expect(canWaterBreak(finished)).toEqual({ ok: false, reason: 'gameFinished' });
  });

  it('spends the scores already due when one is called by hand', () => {
    // 4 is due but the volunteer calls the break themselves first: the automatic
    // one must not fire again on the very next goal.
    let s = goalsForA(started(hot({ atScores: [4] })), 3);
    s = gameReducer(s, { type: 'WATER_BREAK_START' });
    expect(s.waterBreaksTaken).toEqual([]); // 4 not reached yet, nothing spent

    s = gameReducer(s, { type: 'WATER_BREAK_END' });
    s = goalsForA(s, 1);
    expect(s.scores.A).toBe(4);
    expect(s.status).toBe('waterBreak'); // the automatic one, as configured

    s = gameReducer(s, { type: 'WATER_BREAK_END' });
    s = gameReducer(s, { type: 'WATER_BREAK_START' });
    expect(s.waterBreaksTaken).toEqual([4]); // already spent, not spent twice
  });
});

describe('stats modes', () => {
  it('statsTrackingEnabled is only false for none', () => {
    expect(statsTrackingEnabled(cfg({ statsMode: 'none' }))).toBe(false);
    expect(statsTrackingEnabled(cfg({ statsMode: 'teams', trackTurnovers: true }))).toBe(true);
    expect(
      statsTrackingEnabled(cfg({ statsMode: 'players', trackTurnovers: true, trackedTeam: 'A' })),
    ).toBe(true);
    expect(statsTrackingEnabled(cfg({ statsMode: 'players', trackTurnovers: true }))).toBe(true);
  });

  it('playerTrackingFor is per-team only in team mode, both teams in player mode, neither otherwise', () => {
    expect(playerTrackingFor(cfg({ statsMode: 'none' }), 'A')).toBe(false);
    expect(playerTrackingFor(cfg({ statsMode: 'teams', trackTurnovers: true }), 'A')).toBe(false);
    expect(playerTrackingFor(cfg({ statsMode: 'teams', trackTurnovers: true }), 'B')).toBe(false);

    const teamA = cfg({ statsMode: 'players', trackTurnovers: true, trackedTeam: 'A' });
    expect(playerTrackingFor(teamA, 'A')).toBe(true);
    expect(playerTrackingFor(teamA, 'B')).toBe(false);

    const teamB = cfg({ statsMode: 'players', trackTurnovers: true, trackedTeam: 'B' });
    expect(playerTrackingFor(teamB, 'A')).toBe(false);
    expect(playerTrackingFor(teamB, 'B')).toBe(true);

    const player = cfg({ statsMode: 'players', trackTurnovers: true });
    expect(playerTrackingFor(player, 'A')).toBe(true);
    expect(playerTrackingFor(player, 'B')).toBe(true);
  });

  // The scorer question is a prompt on the dashboard now, not a dialog over it, so
  // nothing about the goal waits for it: the call-out goes out at once either way.
  it('announces a goal at once, whether or not the scoring team is asked who scored', () => {
    const base = live(cfg({ statsMode: 'players', trackTurnovers: true, trackedTeam: 'A' }));

    expect(gameReducer(base, { type: 'GOAL', team: 'A' }).assist).toBe('goalScored');
    expect(gameReducer(base, { type: 'GOAL', team: 'B' }).assist).toBe('goalScored');
  });

  it('an injury can name a specific player and, independently, a whole other team with no player', () => {
    // The single-roster hybrid step: a named player from the tracked team, plus
    // the other team marked with no one named — same shape team-level detail's
    // team-only step dispatches on its own.
    const s = gameReducer(live(), {
      type: 'STOPPAGE',
      kind: 'injury',
      team: 'B',
      players: [{ team: 'A', playerId: 'p1' }],
    });
    expect(s.pendingStoppage?.players).toEqual([{ team: 'A', playerId: 'p1' }]);
    // Both teams involved at once (one named, one generic) — no single-team badge.
    expect(s.pendingStoppage?.team).toBeUndefined();
    expect(s.log[s.log.length - 1].detail).toContain(s.config.teams.B.name);
  });

  it("an injury naming only the untracked team's generic entry gets a plain team badge, same as a named single-team injury", () => {
    const generic = gameReducer(live(), { type: 'STOPPAGE', kind: 'injury', team: 'B' });
    expect(generic.pendingStoppage?.team).toBe('B');

    const named = gameReducer(live(), {
      type: 'STOPPAGE',
      kind: 'injury',
      players: [{ team: 'B', playerId: 'p1' }],
    });
    expect(named.pendingStoppage?.team).toBe('B');
  });
});

describe('turnover stats', () => {
  it('TURNOVER credits the team that lost the disc, and UNDO_TURNOVER nets it back out', () => {
    // A receives the pull, so A is attacking first.
    const s1 = gameReducer(live(), { type: 'TURNOVER' });
    expect(s1.turnoversCommitted).toEqual({ A: 1, B: 0 });

    const s2 = gameReducer(s1, { type: 'TURNOVER' }); // now B is attacking
    expect(s2.turnoversCommitted).toEqual({ A: 1, B: 1 });

    const s3 = gameReducer(s2, { type: 'UNDO_TURNOVER' });
    expect(s3.turnoversCommitted).toEqual({ A: 1, B: 0 });
  });

  it('stays correct even when the log keeps the turnover as a visible correction instead of dropping it', () => {
    // Something else recorded after the turnover (a note) forces UNDO_TURNOVER onto
    // the visible-correction log path rather than a clean removal — the lifetime
    // counter must still net out, unlike a naive count of 'turnover' log entries.
    let s = gameReducer(live(), { type: 'TURNOVER' });
    s = gameReducer(s, { type: 'NOTE', text: 'checking' });
    expect(s.log.filter((e) => e.type === 'turnover')).toHaveLength(1);
    s = gameReducer(s, { type: 'UNDO_TURNOVER' });
    // The log keeps the original 'turnover' entry as history (not scraped for stats).
    expect(s.log.filter((e) => e.type === 'turnover')).toHaveLength(1);
    expect(s.turnoversCommitted).toEqual({ A: 0, B: 0 });
  });

  it('bakes the total turnovers of the point into the PointRecord for clean hold/break', () => {
    // A holds clean: no turnovers before the goal.
    const cleanHold = gameReducer(live(), { type: 'GOAL', team: 'A' });
    expect(cleanHold.points[0]).toMatchObject({ isBreak: false, turnovers: 0 });

    // One turnover, then B (now attacking) scores immediately — a clean break.
    const oneTurn = run(live(), { type: 'TURNOVER' }, { type: 'GOAL', team: 'B' });
    expect(oneTurn.points[0]).toMatchObject({ isBreak: true, turnovers: 1 });

    // Disc changes hands twice more before A closes it out on a hold that isn't clean.
    const messyHold = run(
      live(),
      { type: 'TURNOVER' },
      { type: 'TURNOVER' },
      { type: 'GOAL', team: 'A' },
    );
    expect(messyHold.points[0]).toMatchObject({ isBreak: false, turnovers: 2 });
  });
});

describe('possession seconds per point', () => {
  const tracked = () => live(cfg({ statsMode: 'teams', trackTurnovers: true }));

  it('accrues to whoever holds the disc, and to the other team after a turnover', () => {
    let s = ticks(tracked(), 5); // A received the pull (default startingOffense)
    expect(s.possessionSeconds).toEqual({ A: 5, B: 0 });

    s = ticks(gameReducer(s, { type: 'TURNOVER' }), 3);
    expect(s.possessionSeconds).toEqual({ A: 5, B: 3 });
  });

  it('accrues nothing while play is halted — an open call, a stoppage or a pause', () => {
    const call = ticks(
      gameReducer(ticks(tracked(), 2), { type: 'CALL_MADE', kind: 'foul', team: 'B' }),
      10,
    );
    expect(call.possessionSeconds).toEqual({ A: 2, B: 0 });

    const stopped = ticks(
      gameReducer(ticks(tracked(), 2), { type: 'STOPPAGE', kind: 'injury' }),
      10,
    );
    expect(stopped.possessionSeconds).toEqual({ A: 2, B: 0 });

    const paused = ticks(gameReducer(ticks(tracked(), 2), { type: 'SOTG_TOGGLE' }), 10);
    expect(paused.possessionSeconds).toEqual({ A: 2, B: 0 });
  });

  it('writes the pair onto the PointRecord at the goal, and the next pull starts from zero', () => {
    let s = ticks(tracked(), 4);
    s = ticks(gameReducer(s, { type: 'TURNOVER' }), 2);
    s = gameReducer(s, { type: 'GOAL', team: 'B' });

    expect(s.points[0].possessionSeconds).toEqual({ A: 4, B: 2 });
    expect(s.possessionSeconds).toEqual({ A: 0, B: 0 });

    // B scored, so A receives the next pull and the fresh counter accrues to A.
    s = ticks(gameReducer(s, { type: 'PULL_THROWN' }), 3);
    expect(s.possessionSeconds).toEqual({ A: 3, B: 0 });
  });

  it('restores the live counter with the goal it was snapshotted before', () => {
    let s = ticks(tracked(), 7);
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.possessionSeconds).toEqual({ A: 0, B: 0 });

    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    expect(s.possessionSeconds).toEqual({ A: 7, B: 0 });
    expect(s.points).toHaveLength(0);
  });

  it('accrues nothing in statsMode none, and the PointRecord field stays absent', () => {
    let s = ticks(live(), 6); // default config is statsMode 'none'
    expect(s.possessionSeconds).toEqual({ A: 0, B: 0 });

    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.points[0].possessionSeconds).toBeUndefined();
  });
});

describe('line tracking', () => {
  /** Seven plus two spares, so a substitution has somebody to bring on. */
  const roster = [
    { id: 'p1', number: '1', name: 'One', gender: 'female' as const },
    { id: 'p2', number: '2', name: 'Two', gender: 'female' as const },
    { id: 'p3', number: '3', name: 'Three', gender: 'female' as const },
    { id: 'p4', number: '4', name: 'Four', gender: 'male' as const },
    { id: 'p5', number: '5', name: 'Five', gender: 'male' as const },
    { id: 'p6', number: '6', name: 'Six', gender: 'male' as const },
    { id: 'p7', number: '7', name: 'Seven', gender: 'male' as const },
    { id: 'p8', number: '8', name: 'Eight', gender: 'male' as const },
    { id: 'p9', number: '9', name: 'Nine', gender: 'female' as const },
  ];
  const SEVEN = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];

  const lineCfg = (patch: Partial<GameConfig> = {}): GameConfig =>
    cfg({
      statsMode: 'players',
      trackTurnovers: true,
      trackedTeam: 'A',
      lines: { ...defaultConfig.lines, enabled: true },
      players: { A: roster, B: [] },
      ...patch,
    });

  it('is off unless the stats mode is team with a tracked team', () => {
    // The flag alone is not the gate: line tracking follows the one roster `team`
    // mode watches, so every other mode retires it without the flag being cleared.
    expect(canSetLine(started(lineCfg())).ok).toBe(true);
    expect(
      canSetLine(
        started(lineCfg({ statsMode: 'players', trackTurnovers: true, trackedTeam: null })),
      ).reason,
    ).toBe('lineNotTracked');
    expect(canSetLine(started(lineCfg({ statsMode: 'none', trackedTeam: null }))).reason).toBe(
      'lineNotTracked',
    );
    expect(canSetLine(started(lineCfg({ trackedTeam: null }))).reason).toBe('lineNotTracked');
    expect(
      canSetLine(started(lineCfg({ lines: { ...defaultConfig.lines, enabled: false } }))).reason,
    ).toBe('lineNotTracked');
  });

  it('records the line registered between points onto the point', () => {
    let s = started(lineCfg());
    s = gameReducer(s, { type: 'SET_LINE', playerIds: SEVEN });
    expect(s.line).toEqual(SEVEN);
    expect(s.pointLine.map((p) => p.playerId)).toEqual(SEVEN);
    // Registered before the pull, so nobody is a substitution.
    expect(s.pointLine.every((p) => p.sub === undefined)).toBe(true);
    s = run(s, { type: 'PULL_THROWN' }, { type: 'GOAL', team: 'A' });
    expect(s.points[0].line?.map((p) => p.playerId)).toEqual(SEVEN);
  });

  /**
   * The other half of a substitution. `off` is about *when*, never *whether*: the
   * player still played part of the point and still counts in every stat — the flag is
   * what stops the player pickers offering somebody who is no longer out there.
   */
  it('flags whoever came off, and clears it if they come back on', () => {
    let s = run(
      started(lineCfg()),
      { type: 'SET_LINE', playerIds: SEVEN },
      { type: 'PULL_THROWN' },
    );
    s = gameReducer(s, { type: 'SET_LINE', playerIds: [...SEVEN.slice(0, 6), 'p8'] });
    expect(s.pointLine.find((p) => p.playerId === 'p7')?.off).toBe(true);
    expect(s.pointLine.find((p) => p.playerId === 'p8')).toEqual({ playerId: 'p8', sub: true });

    // p7 is patched up and comes back on for p8.
    s = gameReducer(s, { type: 'SET_LINE', playerIds: SEVEN });
    expect(s.pointLine.find((p) => p.playerId === 'p7')?.off).toBeUndefined();
    expect(s.pointLine.find((p) => p.playerId === 'p8')?.off).toBe(true);
    // Still flagged as having come on mid-point, which is also still true.
    expect(s.pointLine.find((p) => p.playerId === 'p8')?.sub).toBe(true);
  });

  /**
   * Between points nobody has taken the field yet, so a registration replaces rather
   * than merges — a player pencilled in and then taken out never played, and recording
   * them as having done so would credit a point to somebody who sat it out.
   */
  it('replaces rather than merges while the disc is dead', () => {
    let s = run(started(lineCfg()), { type: 'SET_LINE', playerIds: SEVEN });
    s = gameReducer(s, { type: 'SET_LINE', playerIds: [...SEVEN.slice(0, 6), 'p8'] });
    expect(s.pointLine.map((p) => p.playerId)).toEqual([...SEVEN.slice(0, 6), 'p8']);
    expect(s.pointLine.every((p) => p.sub === undefined && p.off === undefined)).toBe(true);
  });

  it('flags a mid-point change as a substitution and keeps whoever came off', () => {
    let s = run(
      started(lineCfg()),
      { type: 'SET_LINE', playerIds: SEVEN },
      { type: 'PULL_THROWN' },
    );
    // p7 rolls an ankle and p8 comes on.
    s = gameReducer(s, { type: 'SET_LINE', playerIds: [...SEVEN.slice(0, 6), 'p8'] });
    expect(s.line).toEqual([...SEVEN.slice(0, 6), 'p8']);
    // p7 was on the field for this point, so the record keeps them.
    expect(s.pointLine.map((p) => p.playerId)).toEqual([...SEVEN, 'p8']);
    expect(s.pointLine.find((p) => p.playerId === 'p8')?.sub).toBe(true);
    expect(s.pointLine.find((p) => p.playerId === 'p7')?.sub).toBeUndefined();
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.points[0].line).toHaveLength(8);
    expect(s.points[0].line?.filter((p) => p.sub)).toHaveLength(1);
  });

  // The volunteer catching up mid-point is registering the line, not seven subs.
  it('does not flag a first registration made mid-point as substitutions', () => {
    let s = run(started(lineCfg()), { type: 'PULL_THROWN' });
    s = gameReducer(s, { type: 'SET_LINE', playerIds: SEVEN });
    expect(s.pointLine.every((p) => p.sub === undefined)).toBe(true);
  });

  it('carries nothing over to the next point', () => {
    const s = run(
      started(lineCfg()),
      { type: 'SET_LINE', playerIds: SEVEN },
      { type: 'PULL_THROWN' },
      { type: 'GOAL', team: 'A' },
    );
    // In Ultimate the line changes nearly every point: leaving the last one in
    // force would silently credit the wrong seven.
    expect(s.line).toEqual([]);
    expect(s.pointLine).toEqual([]);
    expect(s.lineName).toBeNull();
  });

  it('consumes a pre-registered next line at the goal', () => {
    let s = run(
      started(lineCfg()),
      { type: 'SET_LINE', playerIds: SEVEN },
      { type: 'PULL_THROWN' },
    );
    s = gameReducer(s, {
      type: 'SET_NEXT_LINE',
      playerIds: ['p1', 'p2', 'p8', 'p9'],
      lineName: 'D1',
    });
    // Pre-registering must not disturb the point being played.
    expect(s.line).toEqual(SEVEN);
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.line).toEqual(['p1', 'p2', 'p8', 'p9']);
    expect(s.pointLine.map((p) => p.playerId)).toEqual(['p1', 'p2', 'p8', 'p9']);
    expect(s.lineName).toBe('D1');
    expect(s.nextLine).toBeNull();
    expect(s.points[0].line).toHaveLength(7);
  });

  it('only pre-registers a next line while the disc is live', () => {
    // Between points, the gap the volunteer is standing in IS the next point.
    const s = started(lineCfg());
    expect(canSetLine(s, { next: true }).reason).toBe('lineNextNotNow');
    expect(gameReducer(s, { type: 'SET_NEXT_LINE', playerIds: SEVEN }).nextLine).toBeNull();
  });

  // A substitution after an injury is the case the sub flag exists for, so the
  // stoppage that brought the sub on must not be what closes the door.
  it('stays open during a stoppage, a timeout and half-time', () => {
    let s = run(
      started(lineCfg()),
      { type: 'SET_LINE', playerIds: SEVEN },
      { type: 'PULL_THROWN' },
    );
    s = gameReducer(s, { type: 'STOPPAGE', kind: 'injury', team: 'A' });
    expect(canSetLine(s).ok).toBe(true);
    s = gameReducer(s, { type: 'SET_LINE', playerIds: [...SEVEN.slice(0, 6), 'p8'] });
    expect(s.line).toContain('p8');
    s = gameReducer(s, { type: 'STOPPAGE_RESOLVED' });
    s = gameReducer(s, { type: 'TIMEOUT_START', team: 'A' });
    expect(canSetLine(s).ok).toBe(true);
  });

  it('is closed on the setup screen and once the game has finished', () => {
    const config = lineCfg();
    // Still on the config screen: there is no game to register a line for.
    expect(canSetLine(createInitialState(config)).reason).toBe('gameNotStarted');
    let s = live(lineCfg({ targetScore: 1 }));
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('finished');
    expect(canSetLine(s).reason).toBe('gameFinished');
  });

  /**
   * The first point's line is decided in the same gap as every other one — while the
   * teams line up — so the dashboard has to take it before the pull is even possible.
   * Without this, point one was the one point nobody could register.
   */
  it('is open before the game starts, and the line survives to the first pull', () => {
    const config = lineCfg();
    let s = gameReducer(createInitialState(config), { type: 'START_GAME', config });
    expect(s.status).toBe('notStarted');
    expect(canSetLine(s).ok).toBe(true);

    s = gameReducer(s, { type: 'SET_LINE', playerIds: SEVEN });
    expect(s.line).toEqual(SEVEN);
    // Nothing between here and the goal disturbs it.
    s = run(s, { type: 'BEGIN_PLAY' }, { type: 'PULL_THROWN' });
    expect(s.line).toEqual(SEVEN);
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.points[0].line?.map((p) => p.playerId)).toEqual(SEVEN);
    // Registered before the pull, so nobody is a substitution.
    expect(s.points[0].line?.every((p) => p.sub === undefined)).toBe(true);
  });

  it('is open while a scheduled kickoff is still ahead', () => {
    // Built directly rather than through a scheduled starting time: "HH:MM today" has
    // no value that is reliably in the future, so a literal would fail near midnight.
    const config = lineCfg();
    const base = gameReducer(createInitialState(config), { type: 'START_GAME', config });
    const s: GameState = { ...base, status: 'awaitingStart' };
    expect(canSetLine(s).ok).toBe(true);
    expect(gameReducer(s, { type: 'SET_LINE', playerIds: SEVEN }).line).toEqual(SEVEN);
  });

  // There is no point after the one about to be played until it is being played.
  it('still refuses a next line before the game starts', () => {
    const config = lineCfg();
    const s = gameReducer(createInitialState(config), { type: 'START_GAME', config });
    expect(canSetLine(s, { next: true }).reason).toBe('lineNextNotNow');
  });

  it('records the line of a game-winning point', () => {
    // The PointRecord is appended before GOAL's finishGame() returns, so the last
    // point of a game must not be the one that loses its line.
    let s = live(lineCfg({ targetScore: 1 }));
    s = run(s, { type: 'SET_LINE', playerIds: SEVEN }, { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('finished');
    expect(s.points[0].line).toHaveLength(7);
  });

  it('leaves the point without a line when none was registered', () => {
    // Absent rather than empty: the report has to be able to say how many points
    // went unrecorded, which an empty list cannot be told apart from.
    const s = run(live(lineCfg()), { type: 'GOAL', team: 'A' });
    expect(s.points[0].line).toBeUndefined();
    expect(s.points[0].lineName).toBeUndefined();
  });

  it('records no line at all when tracking is off', () => {
    const s = run(
      live(lineCfg({ lines: { ...defaultConfig.lines, enabled: false } })),
      { type: 'SET_LINE', playerIds: SEVEN },
      { type: 'GOAL', team: 'A' },
    );
    expect(s.points[0].line).toBeUndefined();
  });

  it('restores every line field when the goal is undone', () => {
    let s = run(
      started(lineCfg()),
      { type: 'SET_LINE', playerIds: SEVEN },
      { type: 'PULL_THROWN' },
    );
    s = gameReducer(s, { type: 'SET_NEXT_LINE', playerIds: ['p8', 'p9'], lineName: 'D1' });
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    expect(s.line).toEqual(SEVEN);
    expect(s.pointLine.map((p) => p.playerId)).toEqual(SEVEN);
    expect(s.nextLine).toEqual({ playerIds: ['p8', 'p9'], name: 'D1' });
    // The sliced PointRecord took its own copy away with it.
    expect(s.points).toHaveLength(0);
  });

  it('takes a removed player off the field as well as off the roster', () => {
    let s = run(
      started(lineCfg()),
      { type: 'SET_LINE', playerIds: SEVEN },
      { type: 'PULL_THROWN' },
    );
    s = gameReducer(s, { type: 'SET_NEXT_LINE', playerIds: ['p7', 'p8'] });
    s = gameReducer(s, { type: 'REMOVE_PLAYER', team: 'A', id: 'p7' });
    expect(s.line).not.toContain('p7');
    expect(s.pointLine.map((p) => p.playerId)).not.toContain('p7');
    expect(s.nextLine?.playerIds).toEqual(['p8']);
  });

  it('never counts the same player twice in one line', () => {
    const s = gameReducer(started(lineCfg()), {
      type: 'SET_LINE',
      playerIds: ['p1', 'p1', 'p2'],
    });
    expect(s.line).toEqual(['p1', 'p2']);
  });

  it('marks a roster player MMP or FMP, and unmarks them again', () => {
    let s = gameReducer(started(lineCfg()), {
      type: 'SET_PLAYER_GENDER',
      team: 'A',
      id: 'p1',
      gender: 'male',
    });
    expect(s.config.players.A[0].gender).toBe('male');
    s = gameReducer(s, { type: 'SET_PLAYER_GENDER', team: 'A', id: 'p1', gender: null });
    expect(s.config.players.A[0].gender).toBeUndefined();
  });
});

describe('PointRecord.aliveSeconds', () => {
  // The stat this feeds (avg hold/break time) is shown in every game, so unlike
  // possessionSeconds this is counted whatever the config tracks — a game with
  // no stats at all still records it.
  it('counts only the seconds the disc was live, where durationSeconds counts the clock', () => {
    let s = live();
    s = ticks(s, 10);
    s = run(s, { type: 'TIMEOUT_START', team: 'A' });
    s = ticks(s, 30);
    s = run(s, { type: 'TIMEOUT_END' });
    s = ticks(s, 5);
    s = run(s, { type: 'GOAL', team: 'A' });

    const p = s.points[0];
    expect(p.durationSeconds).toBe(45);
    expect(p.aliveSeconds).toBe(15);
    // Nothing to attribute the seconds to in a game that records no turnovers.
    expect(p.possessionSeconds).toBeUndefined();
  });

  it('stops while a call is being discussed', () => {
    let s = live();
    s = ticks(s, 10);
    s = run(s, { type: 'CALL_MADE', kind: 'foul' });
    s = ticks(s, 20);
    s = run(s, { type: 'CALL_RESOLVED', resolution: 'accepted' });
    s = ticks(s, 4);
    s = run(s, { type: 'GOAL', team: 'A' });

    expect(s.points[0].durationSeconds).toBe(34);
    expect(s.points[0].aliveSeconds).toBe(14);
  });

  it('stops for a stoppage and for a pause', () => {
    let s = live();
    s = ticks(s, 10);
    s = run(s, { type: 'STOPPAGE', kind: 'technical' });
    s = ticks(s, 20);
    s = run(s, { type: 'STOPPAGE_RESOLVED' });
    s = run(s, { type: 'SOTG_TOGGLE' });
    s = ticks(s, 15);
    s = run(s, { type: 'SOTG_TOGGLE' });
    s = ticks(s, 6);
    s = run(s, { type: 'GOAL', team: 'A' });

    // The game clock runs through the stoppage but not the pause, so the point's
    // elapsed duration is 10 + 20 + 6.
    expect(s.points[0].durationSeconds).toBe(36);
    expect(s.points[0].aliveSeconds).toBe(16);
  });

  // possessionTeam is never null while the status is 'live', so every live tick
  // is credited to exactly one team and to this counter alike.
  it('equals the two teams’ possession seconds added, where those are recorded', () => {
    let s = live(cfg({ statsMode: 'teams', trackTurnovers: true }));
    s = ticks(s, 12);
    s = run(s, { type: 'TURNOVER' });
    s = ticks(s, 8);
    s = run(s, { type: 'TIMEOUT_START', team: 'B' });
    s = ticks(s, 30);
    s = run(s, { type: 'TIMEOUT_END' });
    s = ticks(s, 5);
    s = run(s, { type: 'GOAL', team: 'B' });

    const p = s.points[0];
    const possession = p.possessionSeconds!;
    expect(possession.A + possession.B).toBe(p.aliveSeconds);
    expect(p.aliveSeconds).toBe(25);
    expect(p.durationSeconds).toBe(55);
  });

  it('restarts each point and comes back with an undone goal', () => {
    let s = live();
    s = ticks(s, 20);
    s = run(s, { type: 'GOAL', team: 'A' }, { type: 'PULL_THROWN' });
    s = ticks(s, 7);
    expect(s.aliveSeconds).toBe(7);

    s = run(s, { type: 'GOAL', team: 'B' });
    expect(s.points[1].aliveSeconds).toBe(7);

    // Undo puts you back inside the second point, at the seconds it had run.
    s = run(s, { type: 'UNDO_GOAL', team: 'B' });
    expect(s.aliveSeconds).toBe(7);
    expect(s.points).toHaveLength(1);
  });
});

describe('the heartbeat follows the wall clock', () => {
  const T = new Date('2024-06-01T10:00:00').getTime();
  /** A TICK as GameContext sends it. */
  const at = (ms: number): Action => ({ type: 'TICK', now: ms });
  /** Anchored at T, the way the first heartbeat of a game leaves it. */
  const anchored = (s: GameState) => gameReducer(s, at(T));
  const withoutAnchor = (s: GameState) => ({ ...s, clockAnchorMs: null });

  it('only anchors on the first tick of a game', () => {
    const s = anchored(live());
    expect(s.clockAnchorMs).toBe(T);
    expect(s.gameSeconds).toBe(0);
  });

  it('replays one second per whole second elapsed, however rarely it is asked', () => {
    const start = live(cfg({ trackTurnovers: true, statsMode: 'teams' }));
    const oneBigTick = gameReducer(anchored(start), at(T + 10_000));
    expect(oneBigTick.gameSeconds).toBe(10);
    expect(oneBigTick.clockAnchorMs).toBe(T + 10_000);
    // Identical to ten one-second ticks: every counter keeps its own rules.
    expect(withoutAnchor(oneBigTick)).toEqual(withoutAnchor(ticks(start, 10)));
  });

  it('carries the fraction of a second over instead of dropping it', () => {
    let s = anchored(live());
    s = gameReducer(s, at(T + 1_500));
    s = gameReducer(s, at(T + 2_600));
    s = gameReducer(s, at(T + 3_000));
    expect(s.gameSeconds).toBe(3);
    expect(s.clockAnchorMs).toBe(T + 3_000);
  });

  it('changes nothing when less than a second has passed', () => {
    const s = anchored(live());
    expect(gameReducer(s, at(T + 999))).toBe(s);
  });

  it('fires a time cap crossed during the gap once, logged when it actually happened', () => {
    const config = cfg({ timeLimitMinutes: 1, halfScore: 99 });
    const s = gameReducer(anchored(live(config)), at(T + 90_000));
    expect(s.gameSeconds).toBe(90);
    expect(s.timeCapReached).toBe(true);
    const caps = s.log.filter((e) => e.type === 'timeCap');
    expect(caps).toHaveLength(1);
    expect(caps[0]).toMatchObject({ gameSeconds: 60, atMs: T + 60_000 });
  });

  it('stops the clock at two minutes of a stoppage left open across the gap', () => {
    let s = gameReducer(anchored(live()), { type: 'STOPPAGE', kind: 'technical' });
    s = gameReducer(s, at(T + 300_000));
    expect(s.status).toBe('paused');
    expect(s.gameSeconds).toBe(120);
    expect(s.pendingStoppage).toMatchObject({ elapsedSeconds: 300, clockStopped: true });
    expect(s.pauseElapsedSeconds).toBe(180);
  });

  it('ends a timeout that ran out during the gap, and the pull clock counts the rest', () => {
    let s = gameReducer(live(), { type: 'GOAL', team: 'A' }); // awaitingPull
    s = gameReducer(anchored(s), { type: 'TIMEOUT_START', team: 'B' }); // 75 s, before the pull
    s = gameReducer(s, at(T + 100_000));
    expect(s.status).toBe('awaitingPull');
    expect(s.secondary).toMatchObject({ kind: 'pull', seconds: 25 });
    expect(s.gameSeconds).toBe(100);
  });

  it('ends half-time that ran out during the gap', () => {
    const config = cfg({ halfScore: 1, halfTimeBreakSeconds: 60 });
    let s = gameReducer(live(config), { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('halftime');
    s = gameReducer(anchored(s), at(T + 80_000));
    expect(s.half).toBe(2);
    expect(s.status).toBe('awaitingPull');
    expect(s.secondary).toMatchObject({ kind: 'pull', seconds: 20 });
  });

  it('keeps a run-out timeout waiting while a stoppage is open, and ends it once answered', () => {
    let s = gameReducer(live(), { type: 'TIMEOUT_START', team: 'A' });
    s = gameReducer(s, { type: 'STOPPAGE', kind: 'technical' });
    // A countdown already at 0 under an open stoppage (as a game saved by the build
    // that ended breaks from an effect could be left).
    s = { ...s, secondary: s.secondary && { ...s.secondary, seconds: 0 } };
    s = ticks(s, 5);
    expect(s.status).toBe('timeout');
    s = ticks(gameReducer(s, { type: 'STOPPAGE_RESOLVED' }), 1);
    expect(s.status).toBe('live');
  });

  it('re-anchors without replaying anything when the device clock goes backwards', () => {
    const s = gameReducer(anchored(live()), at(T - 5_000));
    expect(s.clockAnchorMs).toBe(T - 5_000);
    expect(s.gameSeconds).toBe(0);
  });

  it('counts a long gap in full, up to a six-hour limit', () => {
    const noCaps = cfg({ timeLimitMinutes: 10_000, halfTimeLimitMinutes: 10_000 });
    const now = T + 7 * 60 * 60 * 1000;
    const s = gameReducer(anchored(live(noCaps)), at(now));
    expect(s.gameSeconds).toBe(6 * 60 * 60);
    expect(s.clockAnchorMs).toBe(now);
  });

  it('does nothing outside a game', () => {
    const s = createInitialState(cfg());
    expect(gameReducer(s, at(T))).toBe(s);
  });
});

describe('editing the field and the teams mid-game', () => {
  const teams = (a: string, b: string) => ({
    A: { name: a, color: '#ff0000' },
    B: { name: b, color: '#0000ff' },
  });
  const edit = (
    a: string,
    b: string,
    extra: Partial<Extract<Action, { type: 'EDIT_GAME_INFO' }>> = {},
  ): Action => ({
    type: 'EDIT_GAME_INFO',
    fieldNumber: '4',
    teams: teams(a, b),
    ...extra,
  });

  it('renames, recolours and moves the field without touching the game', () => {
    const before = run(live(), { type: 'GOAL', team: 'A' });
    const s = gameReducer(before, edit('  RAVENS ', 'FOXES'));

    expect(s.config.fieldNumber).toBe('4');
    expect(s.config.teams).toEqual({
      A: { name: 'RAVENS', color: '#ff0000' },
      B: { name: 'FOXES', color: '#0000ff' },
    });
    // A correction, not an event: nothing logged, score and clock untouched.
    expect(s.log).toBe(before.log);
    expect(s.scores).toEqual(before.scores);
    expect(s.gameSeconds).toBe(before.gameSeconds);
  });

  it('is open after the final whistle, so names can be fixed before sharing the report', () => {
    let s = live(cfg({ targetScore: 1 }));
    s = gameReducer(s, { type: 'GOAL', team: 'A' });
    expect(s.status).toBe('finished');
    expect(gameReducer(s, edit('RAVENS', 'FOXES')).config.teams.A.name).toBe('RAVENS');
  });

  it('refuses an empty name or the same name twice, as the setup screen does', () => {
    const before = live();
    expect(canEditGameInfo(teams(' ', 'FOXES')).reason).toBe('teamNameRequired');
    expect(canEditGameInfo(teams('RAVENS', ' ravens ')).reason).toBe('duplicateTeamNames');
    expect(gameReducer(before, edit('', 'FOXES'))).toBe(before);
    expect(gameReducer(before, edit('RAVENS', 'RAVENS'))).toBe(before);
  });

  it('survives undoing a goal — a rename is not part of the snapshot', () => {
    let s = run(live(), { type: 'GOAL', team: 'A' });
    s = gameReducer(s, edit('RAVENS', 'FOXES'));
    s = gameReducer(s, { type: 'UNDO_GOAL', team: 'A' });
    expect(s.config.teams.A.name).toBe('RAVENS');
  });

  it('loads a picked roster, keeping the outgoing players named on what they did', () => {
    let s = gameReducer(live(), {
      type: 'ADD_PLAYER',
      team: 'A',
      id: 'a7',
      number: '7',
      name: 'Alex',
    });
    const scorerId = s.config.players.A[0].id;
    s = run(
      s,
      { type: 'GOAL', team: 'A' },
      { type: 'SET_GOAL_PLAYERS', team: 'A', scorerId, assistId: null },
    );

    s = gameReducer(
      s,
      edit('RAVENS', 'Team 2', {
        load: { A: { players: [{ id: 'kim', number: '12', name: 'Kim' }], lines: [] } },
      }),
    );

    expect(s.config.players.A).toHaveLength(1);
    expect(s.config.players.A[0]).toMatchObject({ number: '12', name: 'Kim' });
    expect(s.removedPlayers.A).toEqual([{ id: scorerId, number: '7', name: 'Alex' }]);
    expect(s.points[0].scorerId).toBe(scorerId);
  });

  it("clears the followed team's line and swaps in the picked team's predefined lines", () => {
    const config = cfg({
      statsMode: 'players',
      trackedTeam: 'A',
      lines: {
        ...defaultConfig.lines,
        enabled: true,
        saved: [{ id: 'l1', name: 'O1', playerKeys: [] }],
      },
      players: {
        A: [{ id: 'p1', number: '1', name: 'One' }],
        B: [{ id: 'q1', number: '1', name: 'Uno' }],
      },
    });
    let s = gameReducer(live(config), { type: 'SET_LINE', playerIds: ['p1'] });
    const saved = [{ id: 'l2', name: 'D1', playerKeys: ['2|two'] }];

    s = gameReducer(
      s,
      edit('RAVENS', 'FOXES', {
        load: { A: { players: [{ id: 'x', number: '2', name: 'Two' }], lines: saved } },
      }),
    );

    expect(s.line).toEqual([]);
    expect(s.pointLine).toEqual([]);
    expect(s.config.lines.saved).toEqual(saved);
    expect(s.config.players.B).toEqual(config.players.B);
  });

  it("leaves the followed team's line alone when the other team is swapped", () => {
    const config = cfg({
      statsMode: 'players',
      trackedTeam: 'A',
      lines: { ...defaultConfig.lines, enabled: true },
      players: { A: [{ id: 'p1', number: '1', name: 'One' }], B: [] },
    });
    let s = gameReducer(live(config), { type: 'SET_LINE', playerIds: ['p1'] });
    s = gameReducer(
      s,
      edit('RAVENS', 'FOXES', {
        load: { B: { players: [{ id: 'y', number: '3', name: 'Tres' }], lines: [] } },
      }),
    );
    expect(s.line).toEqual(['p1']);
    expect(s.config.lines).toEqual(config.lines);
  });
});

it('names the loser only once the scoreline finished the game', () => {
  const state = createInitialState({ ...defaultConfig });
  state.phase = 'report';
  state.scores = { A: 15, B: 12 };
  state.status = 'finished';
  expect(gameLoser(state)).toBe('B');
  state.status = 'paused';
  expect(gameLoser(state)).toBeNull();
  // With no win conditions, ending it from the menu is how such a game ends.
  state.config.winConditionsEnabled = false;
  expect(gameLoser(state)).toBe('B');
});
