import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useT } from '../i18n/useT';
import { useGame, useGameDispatch, useTournamentGame } from '../state/gameHooks';
import {
  canPass,
  canRecordEvent,
  canScore,
  canSetLine,
  canStoppage,
  canTurnover,
  canUndo,
  canUndoPass,
  canUndoTurnover,
  capChipVisible,
  capTargetOptions,
  currentPassRun,
  effectiveHalfTarget,
  effectiveTarget,
  goalPlayersTracked,
  isUniversePoint,
  lineTeam,
  passesTracked,
  pendingCapOutcomes,
  playHalted,
  possessionTracked,
  pullFromSide,
  ratioBlockPosition,
  rosterTeams,
  secondHalfPuller,
  secondHalfPullSide,
  statsTrackingEnabled,
  timeoutAvailability,
  timeoutsConfigured,
  turnoverPlayersTracked,
  turnoversTracked,
} from '@scorekeeper/core';
import type { CallKind, CallResolution, GameState, TeamId } from '@scorekeeper/core';
import { formatClock } from '../state/durationFormat';
import { navigate } from '../hooks/useRoute';
import { newGameAsksFirst } from '../state/newGame';
import { loadTournamentGame, unsentLists } from '../state/tournamentGameStorage';
import { useLongPress } from '../hooks/useLongPress';
import { useShortScreen } from '../hooks/useShortScreen';
import { haptic } from '../audio/haptics';
import { AssistanceBar } from './AssistanceBar';
import { AssistGoalDialog } from './AssistGoalDialog';
import { CallDialog, type CallChoice } from './CallDialog';
import { CallTeamDialog } from './CallTeamDialog';
import { CapTargetDialog } from './CapTargetDialog';
import { ConfirmEndGameDialog } from './ConfirmEndGameDialog';
import { ConfirmLeaveGameDialog } from './ConfirmLeaveGameDialog';
import { ConfirmPauseGameDialog } from './ConfirmPauseGameDialog';
import { GameLog } from './GameLog';
import { GameMenuDialog, type LeaveKind } from './GameMenuDialog';
import { SettingsDialog } from './SettingsDialog';
import { ShareGameDialog } from './ShareGameDialog';
import { GameSetupDialog } from './GameSetupDialog';
import {
  CallIcon,
  LogIcon,
  MenuIcon,
  PassIcon,
  PauseIcon,
  PlayIcon,
  StoppageIcon,
  SwapIcon,
  TimeoutIcon,
  TurnIcon,
} from './icons';
import { NoteDialog } from './NoteDialog';
import { LineDialog } from './LineDialog';
import { PlayersDialog } from './PlayersDialog';
import { SignalCard } from './SignalCard';
import { StatsSlot } from './StatsSlot';
import { StoppageDialog } from './StoppageDialog';
import { TournamentBar } from './TournamentBar';
import { TravelTeamDialog } from './TravelTeamDialog';
import { TurnoverDialog } from './TurnoverDialog';
import { UnsentDialog } from './UnsentDialog';
import { contrastText, teamOutline } from './ui';
import { ratioPhrase } from '../state/assistOccurrence';

const END_GAME_CONFIRM_KEY = 'ultimate-scorekeeper:end-game-confirm-open';
const ASSIST_DISMISSED_KEY = 'ultimate-scorekeeper:assist-dismissed-up-to';

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function ScorePanel({ team, side }: { team: TeamId; side: 'left' | 'right' }) {
  const state = useGame();
  const dispatch = useGameDispatch();
  const { t } = useT();
  const [flash, setFlash] = useState<string | null>(null);

  const scoreCheck = canScore(state);
  const tap = () => {
    if (!scoreCheck.ok) {
      setFlash(scoreCheck.reason ?? null);
      setTimeout(() => setFlash(null), 1800);
      return;
    }
    dispatch({ type: 'GOAL', team });
  };
  const hold = () => {
    const check = canUndo(state, team);
    if (!check.ok) {
      setFlash(check.reason ?? null);
      setTimeout(() => setFlash(null), 1800);
      return;
    }
    dispatch({ type: 'UNDO_GOAL', team });
  };
  const press = useLongPress(tap, hold);

  const cfg = state.config.teams[team];
  const ink = contrastText(cfg.color);
  // A small disc beside the name of whoever has it, where the eye already is —
  // the rule under the panels says the same thing by position, but it is a thin
  // line at the far edge of the board. Same gate as that rule, and like it only
  // while the disc is actually live.
  const holding = possessionTracked(state) && state.possessionTeam === team;
  const disc = 'shrink-0 w-2.5 h-2.5 lscape:w-1.5 lscape:h-1.5 rounded-full';
  return (
    <button
      {...press}
      aria-label={`${cfg.name}: ${state.scores[team]}`}
      // The team colour stays at full strength whether or not a goal can be
      // scored right now. The whole panel used to fade to 70% between points —
      // which is half the game — washing red and blue out to pink and lavender;
      // the amber button below already says what has to happen next, so only the
      // number steps back.
      // The top padding is the chip stack's reach (--chip-room, set on the board), so
      // the name and number centre in the room under the chips rather than behind
      // them. Landscape panels are wide with the stack on the seam, clear of both.
      className={`relative flex-1 flex flex-col items-center justify-center overflow-hidden select-none touch-none pt-[var(--chip-room,0px)] lscape:pt-0 ${
        side === 'left' ? 'rounded-r-none' : 'rounded-l-none'
      }`}
      style={{ backgroundColor: cfg.color }}
    >
      <span
        className="flex items-center gap-2 lscape:gap-1 max-w-full px-2 font-board font-semibold uppercase tracking-wider text-base sm:text-xl [@media(min-width:1024px)_and_(min-height:640px)]:text-4xl lscape:text-[9px] leading-tight"
        style={{ color: ink }}
      >
        {/* The invisible twin on the other side keeps the name centred whether or
            not the disc is showing, so a turnover moves nothing but the dot. */}
        <span
          aria-hidden="true"
          data-holding={holding || undefined}
          className={`${disc} ${holding ? '' : 'invisible'}`}
          style={{ backgroundColor: ink }}
        />
        <span className="truncate opacity-90">{cfg.name}</span>
        <span aria-hidden="true" className={`${disc} invisible`} />
      </span>
      <span
        className={`font-clock font-semibold text-[length:var(--score-digit)] lscape:text-[clamp(3rem,27vh,8.25rem)] leading-none transition-opacity ${
          scoreCheck.ok ? '' : 'opacity-75'
        }`}
        style={{ color: ink }}
      >
        {state.scores[team]}
      </span>
      {flash && (
        <span className="absolute bottom-2 inset-x-2 text-center text-xs sm:text-sm lscape:text-[10px] bg-chalk/85 text-panel rounded-sm px-2 py-1">
          {t(`assist_blocked_${flash}` as never)}
        </span>
      )}
    </button>
  );
}

/** Timeouts this team still has, under whichever of the two budgets is configured. */
function timeoutsLeft(state: GameState, team: TeamId): number {
  const { perHalf, perGame } = state.config.timeouts;
  const used = state.timeoutsUsed[team];
  return perHalf !== null
    ? perHalf - (state.half === 1 ? used.half1 : used.half2)
    : (perGame ?? 0) - used.half1 - used.half2;
}

const utility =
  'rounded-lg px-2 py-2 lscape:px-1 lscape:py-1 text-xs sm:text-sm lscape:text-[9px] font-board font-semibold uppercase tracking-wide active:scale-95 disabled:opacity-40';

/**
 * How loud an action button is. The row used to be five identical outlined boxes,
 * so nothing on it said which buttons get pressed every few seconds: the ones that
 * only open something (Log, Stoppage, Call) are now soft unbordered tiles, and the
 * two that record play (Turn, Pass) are filled.
 */
const ACTION_TONE = {
  quiet: 'bg-pitch text-chalk',
  strong: 'bg-accent text-panel',
} as const;

/**
 * The two flavours of the wide action-row button under the score panels: the amber
 * one that moves play on (start, pull, resume, report) and the quieter outline one
 * that ends a break.
 *
 * Both fade and stop glowing while an open stoppage blocks them — a stoppage
 * freezes the pull/timeout/half-time clocks and the reducer refuses all three
 * until it is resolved, so a button still inviting a tap would be lying.
 */
const playAdvanceButton =
  'w-full rounded-lg bg-signal text-panel px-3 py-3 lscape:py-1.5 font-board font-bold uppercase tracking-wide text-base lscape:text-xs motion-safe:animate-glow disabled:opacity-40 disabled:animate-none';
const breakEndButton =
  'w-full rounded-lg bg-panel border border-line px-3 py-3 lscape:py-1.5 font-board font-semibold uppercase tracking-wide text-base lscape:text-xs';

/**
 * One action-row button: a glyph with a micro-label — a 9px uppercase word small
 * enough to read as part of the icon rather than as a caption, the same treatment
 * the clock tile headings already use.
 *
 * The two orientations stack it differently on purpose. Portrait is narrow
 * (~60px a button at 360px wide) and tall, so the label goes underneath.
 * Landscape is the reverse — `lscape:` is capped on *height*, not width, and
 * gives each button ~160px — so there the label sits beside the glyph, spending
 * the axis that is actually free and costing the row no extra height.
 *
 * `label` is optional: the stoppage button leaves it off because no single short
 * word covers injury, technical and SOTG without misleading, so it carries its
 * meaning in `aria-label`/`title` alone.
 *
 * `onHold` is optional too, and only Turn has one: tap records a turnover, hold
 * takes the last one back — the same tap/hold pair the score panels use for
 * goal/undo. A button with one swaps its click handler for the press handlers
 * rather than keeping both, or the tap would fire twice.
 */
function ActionButton({
  icon,
  label,
  name,
  tone = 'quiet',
  badge,
  badgeColor,
  big,
  className,
  onClick,
  onHold,
  disabled,
  dimmed,
  flash,
}: {
  icon: React.ReactNode;
  label?: string;
  /** Accessible name — the full wording, which the micro-label abbreviates. */
  name: string;
  /** Quiet for the buttons that open something, strong for the two that record play. */
  tone?: keyof typeof ACTION_TONE;
  /**
   * A count in the button's top-right corner, hidden below 1 and shown as `99+`
   * past ninety-nine so the disc keeps one size. Two digits rather than one
   * because passes run an order of magnitude ahead of turnovers — a possession of
   * thirty of them is ordinary, and a badge reading `9+` would be telling the
   * volunteer nothing they could act on. Turn shares the cap and never reaches it.
   *
   * It sits *inside* the border rather than straddling it the way a notification
   * badge usually does: these buttons are ~60 px wide with a couple of pixels
   * between them, so anything hanging outside eats that gap and rides the
   * press-scale. Left inside `disabled`'s fade on purpose — a count that is
   * still true but not actionable.
   */
  badge?: number;
  /**
   * Paints the badge in a team's colour instead of the default amber, with
   * `contrastText` picking black or white on top of whatever the team chose.
   *
   * Only Pass uses it, and only because its count belongs to one team: it is the
   * passes of the possession in progress, so the colour is what says whose. Turn's
   * badge stays amber because `pointTurnovers` is both teams' and a colour would
   * be claiming it belongs to one of them.
   */
  badgeColor?: string;
  /**
   * The two-column portrait block (see the action row), where a button is ~170px
   * wide and 48px or 76px tall rather than ~60px square. It only changes what
   * goes *inside*: the glyph moves beside the word instead of above it, and the
   * label grows from a 9px hint to something readable.
   *
   * It says nothing about the button's size, which comes from the grid cell it
   * stretches into — and it deliberately changes nothing under `lscape:`, since
   * in landscape that same markup is still the ordinary five-across row.
   */
  big?: boolean;
  /**
   * Extra classes, appended last. Only for where the button *sits* — the two-column
   * block uses it to reorder one column without touching DOM order, which is what
   * lets landscape keep its own order out of the same markup. Not for restyling
   * the button: everything about how it looks belongs above.
   */
  className?: string;
  onClick: () => void;
  onHold?: () => void;
  disabled?: boolean;
  /**
   * Looks exactly like `disabled` but still takes the tap and the hold, so the
   * handler can answer with the refusal buzz. Turn and Pass use it instead of
   * `disabled`: they are pressed without looking, and a truly disabled button
   * does nothing at all, which feels the same as a tap that missed.
   */
  dimmed?: boolean;
  /**
   * Bumped by the caller every time a tap or hold on this button was recorded,
   * which lights it amber for a moment. A counter rather than a flag, because the
   * overlay is keyed on it: every bump remounts it and restarts the animation, so
   * two passes a second read as two flashes rather than one that never fades.
   */
  flash?: number;
}) {
  const press = useLongPress(onClick, onHold ?? (() => {}));
  // Every `lscape:` value in the three below is today's, in both variants: the
  // wide-and-tall treatment is portrait-only, because landscape is short rather
  // than narrow and its row never changes shape (see the action row).
  const layout = big
    ? 'flex-row justify-start gap-3 px-4 lscape:justify-center lscape:gap-1.5 lscape:px-1'
    : 'flex-col lscape:flex-row justify-center gap-1 lscape:gap-1.5';
  const labelSize = big ? 'text-[12px] lscape:text-[10px]' : 'text-[9px] lscape:text-[10px]';
  const badgeSize = big
    ? 'top-1 right-1 lscape:top-px lscape:right-px min-w-[18px] h-[18px] lscape:min-w-[11px] lscape:h-[11px] text-[11px] lscape:text-[7px]'
    : 'top-0.5 right-0.5 lscape:top-px lscape:right-px min-w-[14px] h-[14px] lscape:min-w-[11px] lscape:h-[11px] text-[9px] lscape:text-[7px]';
  return (
    <button
      {...(onHold ? press : { onClick })}
      className={`${utility} ${ACTION_TONE[tone]} relative isolate flex ${layout} items-center aria-disabled:opacity-40 aria-disabled:active:scale-100 ${
        onHold ? 'select-none touch-none' : ''
      } ${className ?? ''}`}
      disabled={disabled}
      aria-disabled={dimmed || undefined}
      aria-label={name}
      title={name}
    >
      {!!flash && (
        // Behind the glyph and the label (`-z-10` inside the button's `isolate`),
        // so they stay readable while the fill fades out underneath them.
        <span
          key={`flash-${flash}`}
          aria-hidden="true"
          data-flash={flash}
          className="pointer-events-none absolute inset-0 -z-10 rounded-lg bg-signal animate-pressFlash"
        />
      )}
      {icon}
      {label && <span className={`${labelSize} leading-none`}>{label}</span>}
      {badge !== undefined && badge >= 1 && (
        <span
          // Remounted on every change, which replays the pop: the count moving is
          // the part worth catching out of the corner of an eye.
          key={`badge-${badge}`}
          aria-hidden="true"
          // The badge is decoration to a screen reader, so there is no accessible
          // name to assert against — this carries the colour it was painted in, the
          // same way the possession rule exposes `data-possession`.
          data-badge={badgeColor ?? 'signal'}
          // Ringed in the surface colour so a team colour close to the button's own
          // fill (a navy team on the navy Pass button) still reads as a badge.
          className={`absolute ${badgeSize} flex items-center justify-center px-[3px] rounded-md outline outline-2 outline-panel motion-safe:animate-badgePop font-clock font-bold leading-none tabular-nums ${
            badgeColor ? '' : 'bg-panel text-accent'
          }`}
          style={
            badgeColor
              ? {
                  backgroundColor: badgeColor,
                  color: contrastText(badgeColor),
                  ...teamOutline(badgeColor),
                }
              : undefined
          }
        >
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </button>
  );
}

/**
 * Timeout caller, parked in the top outer corner of its own team's score panel:
 * each team's timeout now sits on that team's side of the board, so there is
 * nothing to work out about which button belongs to whom.
 *
 * It is a sibling of the score panels rather than a child, absolutely positioned
 * over them — ScorePanel is itself a `<button>`, and a button inside a button is
 * invalid. That also means it does swallow taps in its corner, unlike SignalCard
 * which is pointer-events-none: intended here, since it *is* a control, which is
 * why it stays small and hugs the outer edge, well away from where a thumb goes
 * for the score.
 *
 * The remaining count is unchanged from when this lived under the clocks, still
 * ordered so the icon sits inboard and the number outboard.
 */
function TimeoutButton({
  team,
  side,
  onCall,
}: {
  team: TeamId;
  side: 'left' | 'right';
  onCall: (team: TeamId) => void;
}) {
  const state = useGame();
  const { t } = useT();
  const cfg = state.config.teams[team];
  const left = timeoutsLeft(state, team);
  const label = `${cfg.name} — ${t('timeoutsLeft', { n: left })}`;

  const ink = contrastText(cfg.color);
  const icon = <TimeoutIcon />;
  const count = (
    <span className="font-clock font-medium text-base lscape:text-xs leading-none">{left}</span>
  );

  return (
    <button
      onClick={() => onCall(team)}
      disabled={state.status === 'finished'}
      aria-label={label}
      title={label}
      className={`absolute top-2 lscape:top-1 ${
        side === 'left' ? 'left-2 lscape:left-1' : 'right-2 lscape:right-1'
      } z-10 flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 lscape:px-1.5 lscape:py-1 active:scale-95 disabled:opacity-40`}
      style={{
        color: ink,
        borderColor: ink === '#ffffff' ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.4)',
      }}
    >
      {/* Invisible, larger-than-visible hit area: the pill itself stays small so it
          doesn't eat into the score panel's thumb zone, but a near-miss tap should
          still hit the timeout button rather than falling through to the goal tap
          underneath. */}
      <span aria-hidden="true" className="absolute -inset-3 lscape:-inset-2" />
      {side === 'left' ? (
        <>
          {count}
          {icon}
        </>
      ) : (
        <>
          {icon}
          {count}
        </>
      )}
    </button>
  );
}

const RESOLUTIONS: CallResolution[] = ['accepted', 'contested', 'retracted'];

/**
 * The three answers to an open call, rendered into the action row's reserved slot —
 * the same place "Pull thrown" and "End timeout" occupy, because answering a call
 * is the one thing that moves play on while one is open. Picking one logs how long
 * it took and clears it.
 *
 * That slot is provably free for exactly this window, which is what makes sharing
 * it safe rather than lucky: `actionRowStatus` is null only for `live`, and a call
 * can only be open then — `CALL_MADE` needs a live disc (`requiresPull`), and while
 * `pendingCall` is set `canScore` and `timeoutAvailability` both refuse, so the
 * status cannot leave `live` underneath it. The one thing that can happen over an
 * open call is a stoppage or an SOTG pause, and that takes this row away entirely
 * (`playHalted`), leaving only the button that clears the stoppage: the discussion
 * is frozen — `pendingCall.elapsedSeconds` stops ticking — so there is nothing for
 * the players to be deciding, and one question at a time is the point of the slot.
 * It comes back untouched, with the call still open, the moment play resumes.
 *
 * No heading naming the call: the amber ambient line is already saying "{kind}
 * called by {team} … tap Accepted, Contested or Retracted", and a label here would
 * push the row past the reserved height and start resizing the score panels above —
 * the one thing that height exists to prevent. These stay outline-amber rather than
 * borrowing `playAdvanceButton`'s solid fill for the same reason the row is a grid
 * of three: it asks a question, it doesn't invite the one obvious tap.
 */
function CallResolutionRow() {
  const state = useGame();
  const dispatch = useGameDispatch();
  const { t } = useT();
  if (!state.pendingCall || playHalted(state)) return null;

  return (
    <div className="w-full grid grid-cols-3 gap-2 lscape:gap-1">
      {RESOLUTIONS.map((resolution) => (
        <button
          key={resolution}
          className="rounded-lg bg-signal/10 border border-signal text-signal px-2 py-3 lscape:px-1 lscape:py-1.5 text-xs sm:text-sm lscape:text-[9px] font-board font-semibold uppercase tracking-wide active:scale-95"
          onClick={() => dispatch({ type: 'CALL_RESOLVED', resolution })}
        >
          {t(`callResolution_${resolution}` as never)}
        </button>
      ))}
    </div>
  );
}

/**
 * The one answer to an open stoppage, parked above the clocks. Rendered only while
 * a stoppage (injury or technical) is awaiting resolution; tapping it logs how long
 * the stoppage took and clears it.
 *
 * It stays here rather than following the call answers into the action row slot,
 * because a stoppage can be raised over anything: between points, during a timeout,
 * half-time or a water break, the slot already holds that break's own (faded)
 * button. Above the clocks is the one place that is free in every status a stoppage
 * can be open in.
 *
 * Hidden once the game clock is stopped over the stoppage, by the two-minute rule or
 * by leaving the game for the report (`clockStopped`) — at that point the game is
 * 'paused' exactly like an SOTG stoppage, so the action row's own "Resume game"
 * button is the one way out instead (see the `actionRowStatus === 'paused'` button
 * below).
 */
function StoppageResolutionRow() {
  const state = useGame();
  const dispatch = useGameDispatch();
  const { t } = useT();
  if (!state.pendingStoppage || state.pendingStoppage.clockStopped) return null;
  const kind = t(`stoppageKind_${state.pendingStoppage.kind}` as never);

  return (
    <div className="space-y-1 lscape:space-y-0.5">
      <p className="text-[10px] lscape:text-[8px] uppercase tracking-widest text-signal">
        {t('stoppagePending' as never, { kind })}
      </p>
      <button
        className="w-full rounded-lg bg-signal/10 border border-signal text-signal px-2 py-2 lscape:px-1 lscape:py-1 text-xs sm:text-sm lscape:text-[9px] font-board font-semibold uppercase tracking-wide active:scale-95"
        onClick={() => dispatch({ type: 'STOPPAGE_RESOLVED' })}
      >
        {t('btnStoppageResolved')}
      </button>
    </div>
  );
}

/**
 * Whether to nudge for who is on for this point.
 *
 * Shown before the first pull as well as between points: the first point's line is
 * decided in the same gap as every other one, while the teams line up, and asking
 * then is what stops point one being the one nobody registered. It stays up after
 * the pull too, for as long as nothing has been registered — a volunteer who missed
 * the gap can still catch up mid-point, and a late first registration is recorded as
 * the point's line rather than as substitutions (see `SET_LINE`). Shown only when
 * nothing has been registered yet: nothing carries over between points, so the
 * empty `pointLine` is precisely the state that needs asking about, and it
 * disappears the moment it has been answered. Gated on `canSetLine`, so it is
 * offered exactly where the line can be set — every status but a finished game.
 */
function linePromptVisible(state: GameState): boolean {
  return canSetLine(state).ok && state.pointLine.length === 0;
}

/** Whether PromptRow has anything to show: `goal` is the team still waiting for its players. */
function promptsDue(state: GameState, goal: TeamId | null): boolean {
  if (state.pendingStoppage && !state.pendingStoppage.clockStopped) return false;
  return linePromptVisible(state) || goal !== null;
}

// Grey, not amber: these can wait for a free moment, and amber means "now" — it is
// what "Pull thrown" right above them is saying. An outline rather than a tile, so
// the row still reads as something left to answer.
const PROMPT_BUTTON =
  'rounded-lg bg-panel border border-chalk/30 text-chalk/80 px-2 py-2 lscape:px-1 lscape:py-1 text-xs sm:text-sm lscape:text-[9px] font-board font-semibold uppercase tracking-wide active:scale-95';

/**
 * The dashboard's to-do row: things the volunteer should answer, but when it suits
 * them rather than when the app decides — who is on for this point, and who scored
 * the last one.
 *
 * It shares `StoppageResolutionRow`'s slot above the clocks rather than the action
 * row's reserved one, because that slot is occupied by "Pull thrown" — and, before
 * the game starts, by "Start game" — in exactly the statuses these prompts are
 * needed in. An open stoppage is more urgent than either, so the row yields to it.
 *
 * Both can be due at once — between points, the goal just scored and the line for
 * the next one — and then they sit side by side as two half-width buttons, so the
 * row costs the score panels the same height whether one is due or two.
 *
 * The goal prompt replaced a dialog that opened by itself the moment a goal was
 * scored, which covered the call-out and the next ratio exactly while they had to
 * be read out. It stays up for the whole of the next point, until answered, because
 * the volunteer finding out who scored is often slower than the pull. There is no
 * way to dismiss it unanswered: "Don't know" on both steps is the deliberate way to
 * leave a goal unattributed, and a dismiss button beside it was mostly a way to lose
 * one by accident.
 */
function PromptRow({
  goal,
  onOpenLine,
  onOpenGoal,
}: {
  /** The team that scored the point still waiting for its players, or null. */
  goal: TeamId | null;
  onOpenLine: () => void;
  onOpenGoal: () => void;
}) {
  const state = useGame();
  const { t } = useT();
  if (!promptsDue(state, goal)) return null;
  const line = linePromptVisible(state);

  return (
    <div className={`grid gap-2 lscape:gap-1 ${line && goal !== null ? 'grid-cols-2' : ''}`}>
      {line && (
        <button className={PROMPT_BUTTON} onClick={onOpenLine} data-prompt="line">
          {t('linePromptBtn')}
        </button>
      )}
      {goal !== null && (
        <button className={PROMPT_BUTTON} onClick={onOpenGoal} data-prompt="goal">
          <span className="flex items-center justify-center gap-1.5">
            <span
              aria-hidden
              className="inline-block w-2 h-2 rounded-full shrink-0"
              style={{
                backgroundColor: state.config.teams[goal].color,
                ...teamOutline(state.config.teams[goal].color),
              }}
            />
            <span className="min-w-0">
              {t('goalPromptBtn', { score: `${state.scores.A}-${state.scores.B}` })}
            </span>
          </span>
        </button>
      )}
    </div>
  );
}

/**
 * What the game — or the half — is being played to, and, while a cap is still in
 * doubt, the control that settles it.
 *
 * The chip goes on screen the moment the target is first announced (one goal short of
 * it, or a cap fixing a new one) and stays as the standing reminder of what was just
 * shouted; a cap adds a second door in, since from the horn onwards there is a number
 * to argue about whether or not it has been announced yet. Highlighted whenever a cap
 * is in force, because that is the number nobody can infer. The half chip retires once
 * the half score stops deciding anything.
 *
 * Tappable only while `capTargetOptions` offers a choice — the horn's timing against a
 * goal is the volunteer's to correct (see the reducer), but where the bounds leave one
 * possible number there is nothing to correct, and it renders as the plain label it has
 * always been. It is the one thing over the score panels that takes a tap, which is why
 * it stays small and on the seam between them, where a scoring tap is ambiguous anyway.
 *
 * Universe point is always a tie one goal below the game target (see `isUniversePoint`),
 * so whenever it is true the game chip is already showing that same target — announced
 * the moment either team first reached it, tie or not. Rather than stacking a second
 * badge that names the identical number a different way, this chip absorbs it: the
 * wording swaps to "Universe point at {n}" and pulses, and no separate badge renders.
 */
function CapChip({ which, onOpen }: { which: 'game' | 'half'; onOpen: () => void }) {
  const state = useGame();
  const { t } = useT();
  const half = which === 'half';
  const capped = half ? state.halfCappedTarget : state.cappedTarget;
  const options = capTargetOptions(state, which);
  // Nothing to show unless the target has been announced or a cap has put it in play —
  // and, for the half, unless the half score still decides something. A number still on
  // offer outranks both: it is the target arriving before its own announcement.
  if (!capChipVisible(state, which)) return null;

  // Universe point never coincides with a range: it requires leader === targetScore - 1
  // (effectiveTarget falls back to config.targetScore whenever capped is null, which a
  // range also requires), and every surviving candidate is then >= targetScore + (plus -
  // 1) — with plus always 1 or 2, at most one candidate clears the targetScore ceiling.
  const universe = !half && isUniversePoint(state);

  // Both numbers while the point in progress still decides between them, one number
  // the rest of the time — including a pending cap from a tie, where whoever scores
  // lands on the same target. The label names what the point can resolve to; the
  // dialog behind it still offers the wider set (see capTargetOptions).
  const outcomes = pendingCapOutcomes(state, which);
  const label =
    outcomes.length > 1
      ? t((half ? 'halfCapChipRange' : 'gameCapChipRange') as never, {
          a: outcomes[0],
          b: outcomes[1],
        })
      : t((universe ? 'universePointChip' : half ? 'halfCapChip' : 'gameCapChip') as never, {
          n:
            capped ??
            outcomes[0] ??
            options[0] ??
            (half ? effectiveHalfTarget(state) : effectiveTarget(state)),
        });
  const className = `rounded-md px-2.5 py-1 text-xs sm:text-sm font-board font-semibold bg-panel border text-chalk ${
    universe
      ? 'border-signal motion-safe:animate-glow'
      : capped !== null || options.length > 0
        ? 'border-signal'
        : 'border-line'
  }`;

  if (options.length < 2) {
    return (
      <div aria-live="polite" className={className}>
        {label}
      </div>
    );
  }
  return (
    <button
      aria-live="polite"
      className={`${className} underline decoration-dotted underline-offset-2 active:scale-95`}
      title={t((half ? 'capTargetTitleHalf' : 'capTargetTitleGame') as never)}
      onClick={onOpen}
    >
      {label}
    </button>
  );
}

function ratioLabel(
  state: GameState,
  t: (k: never, v?: Record<string, string | number>) => string,
) {
  const g = state.nextRatio ?? state.ratio;
  if (!g) return null;
  // Read out the same way the call-out says it; the chip itself keeps the compact
  // "MEN (1)", which has to fit on the seam between the panels.
  return t('currentRatio' as never, {
    gender: ratioPhrase(g, ratioBlockPosition(state.points.length), t),
  });
}

/**
 * The one chip drawn from the real WFDF signal art rather than a label, so it leads
 * the stack ahead of the cap/universe-point chips below it — everything else there
 * is text standing in for a rule, this is the actual picture a volunteer would make
 * with their hands. The 4-3 split is spelled out next to it (majority gender larger,
 * on top) because the picture alone only shows which side is up, not the count that
 * makes it a legal line.
 */
function RatioSignalChip() {
  const state = useGame();
  const dispatch = useGameDispatch();
  const { t } = useT();
  const g = state.nextRatio ?? state.ratio;
  if (!g) return null;
  const genderKey = g === 'male' ? 'ratioMale' : 'ratioFemale';
  const file = g === 'male' ? 'ratio-4men' : 'ratio-4women';
  const position = ratioBlockPosition(state.points.length);
  return (
    <button
      type="button"
      aria-live="polite"
      aria-label={ratioLabel(state, t as never) ?? undefined}
      onClick={() => dispatch({ type: 'SHOW_RATIO_SIGNAL' })}
      className={`flex items-center gap-2 overflow-hidden rounded-md border bg-panel pr-3 active:scale-95 ${
        state.nextRatio ? 'border-signal motion-safe:animate-glow' : 'border-line'
      }`}
    >
      <img
        src={`${import.meta.env.BASE_URL}signals/${file}.png`}
        alt=""
        className="block w-10 h-10 lscape:w-7 lscape:h-7 object-cover"
      />
      <span
        aria-hidden="true"
        className="font-board font-bold uppercase tracking-wide text-sm sm:text-base lscape:text-xs text-chalk"
      >
        {t(genderKey as never)}
        {position ? ` (${position})` : ''}
      </span>
    </button>
  );
}

function pullLabel(state: GameState, t: (k: never, v?: Record<string, string | number>) => string) {
  // During the half-time break itself, state.pullingTeam/pullFromSide still hold
  // whoever scored into it — the second-half puller/side aren't applied until
  // HALFTIME_END fires — so the chip reads the dedicated second-half helpers instead.
  const halftime = state.status === 'halftime';
  const rawSide = halftime ? secondHalfPullSide(state) : pullFromSide(state);
  const side = rawSide === 'left' ? t('sideLeft' as never) : t('sideRight' as never);
  const team = state.config.teams[halftime ? secondHalfPuller(state) : state.pullingTeam].name;
  return t('pullChip' as never, { team, side });
}

/**
 * While a call, a stoppage or an SOTG stoppage is open, the secondary clock box
 * gives up its usual pull/timeout/half-time role and counts up instead — how long
 * the wait has been so far, labelled with what's being waited on. The number
 * shown is exactly the one that gets logged once it resolves.
 *
 * Ordered by priority, not by which started first: a stoppage can be raised over
 * anything and everything else waits on it (see playHalted), then a stopped clock,
 * then an open call — so whichever is showing is the one the volunteer has to
 * clear next.
 *
 * A call and a stoppage each carry their own `elapsedSeconds`, which TICK stops
 * advancing while play is halted; that is what makes the pull/timeout/call clocks
 * resume where they left off rather than jumping. SOTG has no such counter, so it
 * is measured on the wall clock (via the most recent 'sotgStart' log entry's
 * `atMs`) — it's the one status that actually stops gameSeconds, so a game-clock
 * diff would be stuck at 0 for its whole duration.
 */
function secondaryOverride(
  state: GameState,
  now: Date,
  t: (k: never, v?: Record<string, string | number>) => string,
): { label: string; seconds: number } | null {
  if (state.pendingStoppage) {
    return {
      label: t(`stoppageKind_${state.pendingStoppage.kind}` as never),
      seconds: state.pendingStoppage.elapsedSeconds,
    };
  }
  if (state.status === 'paused') {
    const logType = state.pauseSilent ? 'pauseStart' : 'sotgStart';
    const start = [...state.log].reverse().find((e) => e.type === logType);
    return {
      label: t((state.pauseSilent ? 'pauseLabel' : 'signal_sotg') as never),
      seconds: start ? Math.max(0, Math.floor((now.getTime() - start.atMs) / 1000)) : 0,
    };
  }
  if (state.pendingCall) {
    return {
      label: t(`callKind_${state.pendingCall.kind}` as never),
      seconds: state.pendingCall.elapsedSeconds,
    };
  }
  return null;
}

/**
 * Which of the two live readings the secondary clock is showing. Remembered for
 * this game only, in sessionStorage, the same way and for the same reason the
 * stats slot remembers its page (see StatsSlot): a reload mid-game has to come
 * back showing what it was showing, and a new game starts on the default.
 */
type ClockView = 'possession' | 'point';

const CLOCK_VIEW_KEY = 'ultimate-scorekeeper:live-clock-view';

function clockViewGameKey(state: GameState): number {
  return state.log.find((e) => e.type === 'gameStart')?.atMs ?? 0;
}

function loadClockView(key: number): ClockView {
  try {
    const raw = sessionStorage.getItem(CLOCK_VIEW_KEY);
    if (!raw) return 'possession';
    const stored = JSON.parse(raw) as { game: number; view: ClockView };
    return stored.game === key && stored.view === 'point' ? 'point' : 'possession';
  } catch {
    return 'possession';
  }
}

function saveClockView(key: number, view: ClockView): void {
  try {
    sessionStorage.setItem(CLOCK_VIEW_KEY, JSON.stringify({ game: key, view }));
  } catch {
    /* storage unavailable — the choice just won't survive a reload */
  }
}

/**
 * What the secondary clock box shows once nothing else needs it: the disc is live,
 * which is the one stretch of the game the box had nothing to say in and read
 * '--:--' for the whole point. Everything else outranks it and is checked before
 * this is called — the stoppage override, and any `secondary` timer, which covers
 * the pull, a timeout, half-time and a water break.
 *
 * Two readings, and which of them exist is a fact about the game rather than a
 * preference:
 *
 * - The point's own clock is `gameSeconds - pointStartSeconds`, exactly the number
 *   GOAL writes as the point's duration (timeouts and stoppages included), so the
 *   box can never disagree with the log or the pace bar about how long this point
 *   has taken. It is elapsed time — "how long have we been standing here" — not
 *   the live-disc seconds `PointRecord.aliveSeconds` records.
 * - With turnovers recorded there is a second one: the per-team seconds TICK is
 *   already accumulating in `possessionSeconds`. That is what makes a turnover hand
 *   the clock over rather than restart it — the team getting the disc back picks up
 *   from where it left off, and a team that has not held it yet this point starts at
 *   zero. It freezes exactly where those seconds freeze (a call, a stoppage, a
 *   pause), so the two halves still sum to at most the point.
 *
 * Without turnovers the disc never changes hands (see `possessionSeconds`), so the
 * possession reading does not exist and the point clock is the only one offered.
 */
function livePointClock(
  state: GameState,
  view: ClockView,
): { team: TeamId | null; seconds: number } | null {
  if (state.status !== 'live' || state.secondary !== null || state.pointStartSeconds === null) {
    return null;
  }
  const holder = turnoversTracked(state.config) ? state.possessionTeam : null;
  if (view === 'possession' && holder !== null) {
    return { team: holder, seconds: state.possessionSeconds[holder] };
  }
  return { team: null, seconds: Math.max(0, state.gameSeconds - state.pointStartSeconds) };
}

/**
 * The right-hand clock box: one number, one small word above it, and — while both
 * live readings exist (see livePointClock) — a tap that swaps between them.
 *
 * The whole box is the button rather than a round control next to the number the
 * way the game clock's pause is: this one only changes what is displayed, so there
 * is nothing a stray tap can cost, and on a 360 px phone the box is a far better
 * target than anything that would fit beside a 3xl clock. The swap glyph is the
 * affordance; the sr-only line is what a screen reader gets in its place, since an
 * aria-label here would replace the clock the button is wrapped around rather than
 * describe it.
 */
function SecondaryClockBox({
  label,
  dotColor,
  value,
  amber,
  reading,
  onToggle,
  toggleLabel,
}: {
  label: string;
  /** The holder's colour when the box is counting their possession; null otherwise. */
  dotColor: string | null;
  value: string;
  amber: boolean;
  /**
   * Which live reading is up, or null when one of the box's other tenants has it.
   * Exposed as `data-live-clock` because the label is a team name the score panels
   * are already showing in 52 px letters — there is nothing in the box's text that
   * tells the two apart, so that is what the tests read.
   */
  reading: 'possession' | 'point' | null;
  onToggle: (() => void) | null;
  toggleLabel: string;
}) {
  // No box of its own: it is the right half of the clock strip.
  const box = 'rounded-r-lg px-3 py-1.5 lscape:px-1.5 lscape:py-0.5';
  const inner = (
    <>
      <div className="flex items-center gap-1 font-board text-[10px] lscape:text-[8px] uppercase tracking-widest text-chalk/60">
        {dotColor && (
          <span
            aria-hidden="true"
            className="shrink-0 w-2 h-2 lscape:w-1.5 lscape:h-1.5 rounded-full"
            style={{ backgroundColor: dotColor, ...teamOutline(dotColor) }}
          />
        )}
        <span className="min-w-0 truncate">{label}</span>
        {onToggle && <SwapIcon size="shrink-0 ml-auto w-3 h-3 lscape:w-2.5 lscape:h-2.5" />}
      </div>
      <div
        className={`font-clock font-semibold text-4xl leading-none lscape:text-base ${amber ? 'text-signal' : 'text-chalk'}`}
      >
        {value}
      </div>
    </>
  );
  if (!onToggle)
    return (
      <div className={box} data-live-clock={reading ?? undefined}>
        {inner}
      </div>
    );
  return (
    <button
      type="button"
      onClick={onToggle}
      title={toggleLabel}
      data-live-clock={reading ?? undefined}
      className={`${box} text-left`}
    >
      {inner}
      <span className="sr-only">{toggleLabel}</span>
    </button>
  );
}

/**
 * `backRequest` is bumped by App each time the back gesture is pressed on a game in
 * progress — see the effect that answers it.
 */
export default function GameScreen({ backRequest = 0 }: { backRequest?: number } = {}) {
  const state = useGame();
  const dispatch = useGameDispatch();
  const { t } = useT();
  const now = useNow();
  const [showLog, setShowLog] = useState(false);
  const [showPlayers, setShowPlayers] = useState(false);
  const [showLine, setShowLine] = useState(false);
  // The header menu and the dialogs behind it. The guide and the report so far are
  // pages of their own (/guide, /report), opened over this screen, which App keeps
  // mounted underneath — nothing about the game pauses for them.
  const [showMenu, setShowMenu] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showUnsent, setShowUnsent] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showTakenUnsent, setShowTakenUnsent] = useState(false);
  const tournamentGame = useTournamentGame();
  // The latest of what this phone could not send before it took the game back.
  const taken =
    tournamentGame && (showMenu || showTakenUnsent)
      ? unsentLists(loadTournamentGame(state.id))
      : [];
  const takenUnsent = taken[taken.length - 1];
  const stopped = tournamentGame?.sending?.stopped;
  const [showStoppage, setShowStoppage] = useState(false);
  const [showPauseConfirm, setShowPauseConfirm] = useState(false);
  const [showCall, setShowCall] = useState(false);
  const [showNote, setShowNote] = useState(false);
  const [showTravel, setShowTravel] = useState(false);
  /** Which cap chip was tapped, if any — see CapChip. */
  const [capTarget, setCapTarget] = useState<'game' | 'half' | null>(null);
  // How far down the board the chip stack over the seam reaches (ratio, caps, pull),
  // so the panels can centre their name and number in the room under it. Centred
  // in the whole panel, a short board (before kickoff, with the five-button block
  // and a prompt row) put the names behind the chips.
  const chipsRef = useRef<HTMLDivElement | null>(null);
  const [chipRoom, setChipRoom] = useState(0);
  const chipsShown = state.status !== 'finished';
  useLayoutEffect(() => {
    const el = chipsRef.current;
    if (!el) {
      setChipRoom(0);
      return;
    }
    const measure = () => setChipRoom(el.offsetTop + el.offsetHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [chipsShown]);
  /** Which reading the secondary clock is on while the disc is live — see livePointClock. */
  const [clockView, setClockView] = useState<ClockView>(() =>
    loadClockView(clockViewGameKey(state)),
  );
  // The call kind chosen in the Call dialog, waiting on "who called it?".
  const [callKind, setCallKind] = useState<CallKind | null>(null);
  // Attacking team captured when the turnover dialog opens, since recording the
  // turnover is what flips possession.
  const [turnoverTeam, setTurnoverTeam] = useState<TeamId | null>(null);
  const [actionHint, setActionHint] = useState<string | null>(null);
  const [showEndGameConfirm, setShowEndGameConfirm] = useState(
    () => sessionStorage.getItem(END_GAME_CONFIRM_KEY) === '1',
  );

  // Nothing that touches the score, the clock or possession is allowed before the
  // volunteer taps "Start game" — see the action row button and the hidden
  // pause/play toggle below.
  const gameStarted = state.status !== 'notStarted' && state.status !== 'awaitingStart';

  // The back gesture on a game in progress. App puts the game page back and bumps
  // `backRequest` (see App), and this decides what the press meant: an open menu or
  // dialog closes first, innermost first, the way back closes a sheet anywhere else;
  // only then does it ask whether to leave, since leaving discards the game. A game
  // not yet started is left without asking — App handles that one itself.
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const layersRef = useRef<{ open: boolean; close: (v: false) => void }[]>([]);
  layersRef.current = [
    { open: showSetup, close: setShowSetup },
    { open: showSettings, close: setShowSettings },
    { open: showUnsent, close: setShowUnsent },
    { open: showShare, close: setShowShare },
    { open: showTakenUnsent, close: setShowTakenUnsent },
    { open: showMenu, close: setShowMenu },
  ];
  // Only presses made while this game is on screen count: the counter lives in App
  // and outlives a game, so a new game must not take the last one's press as its own.
  const seenBackRequest = useRef(backRequest);
  useEffect(() => {
    if (backRequest === seenBackRequest.current) return;
    seenBackRequest.current = backRequest;
    const layer = layersRef.current.find((l) => l.open);
    if (layer) layer.close(false);
    else setShowLeaveConfirm(true);
  }, [backRequest]);
  // Where each way off this screen goes is App's to decide from the phase it sets.
  const leaveGameTo = (action: Parameters<typeof dispatch>[0]) => dispatch(action);

  // The action row (Start game / Pull thrown / Resume game / End timeout / End
  // halftime) only exists in the DOM while one of these statuses is active, which
  // shrinks the score panels above to make room for it the instant it appears. A
  // goal is the most common way into it, so the button materialises exactly where
  // the volunteer's finger already was tapping to score — see the min-height
  // reserved on its container below, which keeps the score panels a constant size
  // instead.
  const actionRowStatus =
    state.status === 'notStarted' ||
    state.status === 'awaitingStart' ||
    state.status === 'awaitingPull' ||
    state.status === 'paused' ||
    state.status === 'timeout' ||
    state.status === 'halftime' ||
    state.status === 'waterBreak' ||
    state.status === 'finished'
      ? state.status
      : null;

  // The "Scorer" prompt (see PromptRow): due once per new point whose scoring team
  // is asked about (`goalPlayersTracked`), tracked by how many points have already
  // been answered ("Don't know" included). Closing the dialog without an answer
  // resolves nothing, so the prompt stays up.
  //
  // Persisted alongside the game state: that state survives a reload, so a counter
  // that reset to 0 on mount would make an already-answered point look unresolved
  // and bring its prompt back.
  const [dismissedUpTo, setDismissedUpTo] = useState(
    () => Number(sessionStorage.getItem(ASSIST_DISMISSED_KEY)) || 0,
  );
  useEffect(() => {
    // Also self-heals a stale counter: undo and a brand-new game both shrink points.
    setDismissedUpTo((d) => Math.min(d, state.points.length));
  }, [state.points.length]);
  useEffect(() => {
    sessionStorage.setItem(ASSIST_DISMISSED_KEY, String(dismissedUpTo));
  }, [dismissedUpTo]);
  const lastPoint = state.points[state.points.length - 1];
  const pendingAssistPoint =
    state.points.length > dismissedUpTo &&
    lastPoint &&
    goalPlayersTracked(state.config, lastPoint.scoredBy) &&
    // Attributed some other way already — from the log editor, say.
    !lastPoint.scorerId &&
    !lastPoint.assistId &&
    !lastPoint.callahan
      ? lastPoint
      : null;
  const [showGoalDialog, setShowGoalDialog] = useState(false);
  const resolveAssistDialog = () => {
    setDismissedUpTo(state.points.length);
    setShowGoalDialog(false);
  };

  // A short screen has no height for another row, so the prompts go in the action
  // slot: in the live statistics' place while the disc is live, and beside the
  // slot's button the rest of the time.
  const promptGoal = pendingAssistPoint?.scoredBy ?? null;
  const shortScreen = useShortScreen();
  const promptsInSlot = shortScreen && state.pendingCall === null && promptsDue(state, promptGoal);
  const promptsBesideButton = promptsInSlot && actionRowStatus !== null;
  // The slot's button stays the wider one: it is the one tapped in a hurry.
  const besideWidth =
    linePromptVisible(state) && promptGoal !== null
      ? 'w-[54%] shrink-0 [&_button]:px-1'
      : 'w-1/3 shrink-0';
  const prompts = (
    <PromptRow
      goal={promptGoal}
      onOpenLine={() => setShowLine(true)}
      onOpenGoal={() => setShowGoalDialog(true)}
    />
  );

  const openEndGameConfirm = () => {
    setShowEndGameConfirm(true);
    sessionStorage.setItem(END_GAME_CONFIRM_KEY, '1');
  };
  const closeEndGameConfirm = () => {
    setShowEndGameConfirm(false);
    sessionStorage.removeItem(END_GAME_CONFIRM_KEY);
  };

  // The menu's way off the game, per status: a game under way is ended (stopping at
  // ConfirmEndGameDialog), one already over opens its report, and before kickoff there
  // is no row at all — "Start new game" above it already goes back to setup for free.
  const leaveKind: LeaveKind | null =
    state.status === 'finished' ? 'openReport' : gameStarted ? 'endGame' : null;
  const leaveFromMenu = () => {
    setShowMenu(false);
    if (leaveKind === 'openReport') leaveGameTo({ type: 'OPEN_REPORT' });
    else if (leaveKind === 'endGame') openEndGameConfirm();
  };
  // "Start new game": asks first while this game is being played (the same question
  // the back gesture asks), and otherwise goes straight back to setup.
  const startNewGame = () => {
    setShowMenu(false);
    if (newGameAsksFirst(state)) setShowLeaveConfirm(true);
    else leaveGameTo({ type: 'BACK_TO_CONFIG' });
  };

  // The scoreboard layout is fixed for the whole game: whichever team started on the
  // left side of the field stays on the left of the screen from start to finish. The
  // physical ends still swap each point and at half-time, but the board never follows
  // them — that's tracked separately (see pullFromSide / the pull chip).
  const left: TeamId = state.config.startingSide;
  const right: TeamId = left === 'A' ? 'B' : 'A';

  const isMixed = state.config.division === 'mixed';
  const paused = state.status === 'paused';
  // Mirrors the SOTG_TOGGLE guard in the reducer: the clock can be stopped at any
  // point of a game in progress, a timeout or half-time included; resuming is always
  // available while paused.
  const canTogglePause = paused || canStoppage(state).ok;
  // A stoppage left open long enough auto-stops the clock (state.pendingStoppage
  // .clockStopped) exactly like an SOTG pause — resuming from there also has to
  // resolve the stoppage, since its own small "Play can resume" button is hidden
  // in favour of this one (see StoppageResolutionRow).
  const resumeFromPause = () => {
    dispatch(
      state.pendingStoppage?.clockStopped ? { type: 'STOPPAGE_RESOLVED' } : { type: 'SOTG_TOGGLE' },
    );
  };
  const togglePause = () => {
    if (paused) {
      resumeFromPause();
      return;
    }
    setShowPauseConfirm(true);
  };
  const timeoutsOn = timeoutsConfigured(state.config.timeouts);
  // A call, a stoppage or an SOTG stoppage takes over the secondary clock box while
  // it's open — see secondaryOverride for why each is measured differently.
  const stoppage = secondaryOverride(state, now, t as never);
  // ...and once nothing does, the box shows this point instead of '--:--'. Both
  // readings only exist where the disc changes hands, so the toggle is offered only
  // there — without turnovers there is one honest clock and nothing to switch to.
  const liveClock = stoppage ? null : livePointClock(state, clockView);
  const clockToggle =
    liveClock !== null && turnoversTracked(state.config) && state.possessionTeam !== null;
  const toggleClockView = () => {
    const next: ClockView = clockView === 'possession' ? 'point' : 'possession';
    setClockView(next);
    saveClockView(clockViewGameKey(state), next);
  };

  // Scheduled kickoff not yet reached: the game clock counts down to it instead of
  // up from it (see the header dot and the clock label below), and TICK in the
  // reducer promotes the game to 'awaitingPull' on its own once it arrives.
  const countdownSeconds =
    state.status === 'awaitingStart' && state.startingAtMs !== null
      ? Math.max(0, Math.round((state.startingAtMs - now.getTime()) / 1000))
      : null;

  // Once finished, gameSeconds keeps advancing underneath (see TICK) so an undo of
  // the finishing goal resumes from the right elapsed time — but the clock reads as
  // stopped, so the displayed number is frozen at whatever it showed the moment the
  // game finished, not the live value ticking on behind it. State rather than a
  // ref so that undoing the goal (status leaving 'finished') repaints the correct,
  // caught-up number right away instead of waiting on the next TICK to re-render.
  const [frozenGameSeconds, setFrozenGameSeconds] = useState<number | null>(null);
  useEffect(() => {
    if (state.status === 'finished') {
      setFrozenGameSeconds((prev) => prev ?? state.gameSeconds);
    } else {
      setFrozenGameSeconds(null);
    }
  }, [state.status, state.gameSeconds]);
  const displayGameSeconds = frozenGameSeconds ?? state.gameSeconds;

  const flashHint = (message: string) => {
    setActionHint(message);
    setTimeout(() => setActionHint(null), 2500);
  };

  const tryTimeout = (team: TeamId) => {
    const check = timeoutAvailability(state, team);
    if (!check.ok) {
      flashHint(t(`assist_blocked_${check.reason}` as never));
      return;
    }
    dispatch({ type: 'TIMEOUT_START', team });
  };

  // A stoppage always opens its dialog — it needs to ask injury vs. technical vs.
  // SOTG either way, and StoppageDialog itself skips the team/player attribution
  // steps when the game isn't tracking activity. Turn only exists as a button
  // once tracking is on, so tryTurnover never needs the untracked branch.
  //
  // canStoppage, not canRecordEvent: this is the one thing that can interrupt
  // whatever else is running. The only refusal that reaches a game in progress is
  // "there is already one open", which the hint says rather than the button going
  // dead — the volunteer pressing it is trying to stop play, and needs telling why
  // that isn't the button for it.
  const tryStoppage = () => {
    const check = canStoppage(state);
    if (!check.ok) {
      flashHint(t(`assist_blocked_${check.reason}` as never));
      return;
    }
    setShowStoppage(true);
  };

  // Turn and Pass are pressed with the eyes on the disc, so every press answers in
  // the hand as well as on screen: one pulse and an amber flash when it was
  // recorded, two when a hold took one back, three when nothing happened (see
  // haptics.ts). A dimmed button still takes the press for exactly that reason —
  // it buzzes the refusal and says nothing more, since the fade is the explanation
  // and the hint would fire dozens of times a point while the other team passes.
  const [turnFlash, setTurnFlash] = useState(0);
  const [passFlash, setPassFlash] = useState(0);

  const tryTurnover = () => {
    if (recordBusy) return haptic('refused');
    const check = canTurnover(state);
    if (!check.ok) {
      haptic('refused');
      flashHint(t(`assist_blocked_${check.reason}` as never));
      return;
    }
    haptic('tap');
    setTurnFlash((n) => n + 1);
    // Unless this game asks who was involved, the turnover registers on the tap
    // and the row is free again — which is the default, and is also all a game
    // with no roster on either side can do, having nobody to ask about.
    if (!turnoverPlayersTracked(state.config)) {
      dispatch({ type: 'TURNOVER' });
      return;
    }
    setTurnoverTeam(state.possessionTeam);
  };

  // Long-press on the same button: the disc goes back to the team that lost it and
  // the turnover leaves the log (or is corrected in it — see UNDO_TURNOVER). Only
  // reachable within the point the turnover was recorded in, which is what the
  // refusal says when it isn't.
  const tryUndoTurnover = () => {
    if (recordBusy) return haptic('refused');
    const check = canUndoTurnover(state);
    if (!check.ok) {
      haptic('refused');
      flashHint(t(`assist_blocked_${check.reason}` as never));
      return;
    }
    haptic('undo');
    setTurnFlash((n) => n + 1);
    dispatch({ type: 'UNDO_TURNOVER' });
  };

  // Pass never asks anything: one dispatch, and the badge going up (with the pulse
  // and the flash above) is the whole of the feedback — nothing is logged and
  // possession does not move. The long-press takes the last one back.
  //
  // Both explain themselves exactly as Turn does, because they share every refusal
  // Turn has — the game not started, the pull not thrown, a call pending — so every
  // reason that reaches the hint has an `assist_blocked_*` string already written
  // for Turn.
  const tryPass = () => {
    if (recordBusy) return haptic('refused');
    const check = canPass(state);
    if (!check.ok) {
      haptic('refused');
      flashHint(t(`assist_blocked_${check.reason}` as never));
      return;
    }
    haptic('tap');
    setPassFlash((n) => n + 1);
    dispatch({ type: 'PASS' });
  };

  const tryUndoPass = () => {
    if (recordBusy) return haptic('refused');
    const check = canUndoPass(state);
    if (!check.ok) {
      haptic('refused');
      flashHint(t(`assist_blocked_${check.reason}` as never));
      return;
    }
    haptic('undo');
    setPassFlash((n) => n + 1);
    dispatch({ type: 'UNDO_PASS' });
  };

  // The Call menu closes on every choice. Both a call and a travel then ask "who
  // called it?" — but only when the game is tracking activity; otherwise they log
  // straight away with no team, same as StoppageDialog does for a technical stoppage.
  const chooseCall = (choice: CallChoice) => {
    setShowCall(false);
    if (choice.type === 'call') {
      if (statsTrackingEnabled(state.config)) setCallKind(choice.kind);
      else dispatch({ type: 'CALL_MADE', kind: choice.kind });
    } else {
      if (statsTrackingEnabled(state.config)) setShowTravel(true);
      else dispatch({ type: 'TRAVEL' });
    }
  };

  // Between points, nothing has happened yet for a call to be about — requiresPull
  // catches that here, the same way canTurnover already does for tryTurnover,
  // rather than the button going quietly dead: it stays tappable and explains
  // itself, same as every other reason on this row.
  const openCall = () => {
    const check = canRecordEvent(state, { requiresPull: true });
    if (!check.ok) {
      flashHint(t(`assist_blocked_${check.reason}` as never));
      return;
    }
    setShowCall(true);
  };

  // One of the record flows is already on screen — starting a second one on top of
  // it would answer a question nobody asked yet.
  const dialogBusy =
    showStoppage ||
    showNote ||
    showTravel ||
    showCall ||
    callKind !== null ||
    turnoverTeam !== null;

  // Shared by the action-row buttons that record something about the play: a call
  // or a stoppage awaiting resolution, an SOTG stoppage in progress (its own
  // dedicated "Resume game" button is the one way out), the game having finished.
  // Log and Roster are exempt: they only read.
  const recordBusy =
    state.pendingCall !== null ||
    state.pendingStoppage !== null ||
    paused ||
    state.status === 'finished' ||
    dialogBusy;

  // The raised hand is deliberately NOT part of recordBusy: a stoppage interrupts
  // whatever is running, an open call included, so mid-game the only thing that
  // greys it out is another dialog already being up, and every other refusal is
  // left to tryStoppage to explain. A finished game is the one exception — there
  // is no play left to interrupt, so it goes dead like every other button on the
  // row bar Log rather than flashing a hint nobody can act on.
  const stoppageBusy = dialogBusy || state.status === 'finished';

  // Nothing that advances play may run past an open stoppage: the pull, timeout and
  // half-time clocks are frozen under one (see playHalted), and the reducer refuses
  // all three, so the buttons say so rather than doing nothing.
  const stoppageBlocksPlay = state.pendingStoppage !== null;

  // Turn appears for any game recording a turnover at all — team-level detail
  // included, even though that game's turnover carries no player. Pass sits
  // immediately right of it and needs turnovers too (see passesTracked), so the
  // row grows rightward one button at a time as a game records more.
  //
  // Roster is no longer here: it moved into the header menu when Pass arrived,
  // because the row is capped at five for a 360px phone and Roster was the one
  // button on it that only reads. Its two doors (the roster editor and the line
  // dialog) became two menu rows — see GameMenuDialog.
  const showTurnBtn = turnoversTracked(state.config);
  const showPassBtn = passesTracked(state.config);
  // The possession the Pass badge counts, and whose colour it takes.
  const passRun = currentPassRun(state);
  // The team whose lines are recorded, or null when line tracking is off — which is
  // also what decides whether the Roster button opens a chooser or the editor.
  const lineTracked = lineTeam(state.config);
  // The possession rule under the score panels, and the border it carries for the
  // action row below it — both stand or fall together.
  const possessionRule = possessionTracked(state);
  // Five buttons get a portrait layout of their own: two columns, the three that
  // only read stacked on the left and Turn/Pass stacked on the right. At five
  // across a button is ~60px square, which is the smallest target on the screen
  // and carries a 9px label — this trades height off the score panels (which are
  // `flex-1`, so they simply give it up) for buttons ~3x the area, and makes the
  // two most-tapped ones half again as tall as the rest. Three and four keep the
  // single row, where they are already 90-120px wide.
  //
  // `passesTracked` implies `turnoversTracked`, so Pass showing is enough on its
  // own to mean five; the conjunction is written out anyway because that
  // implication lives in another file.
  const twoColumnActions = showTurnBtn && showPassBtn;
  const actionRowCols = 3 + (showTurnBtn ? 1 : 0) + (showPassBtn ? 1 : 0);
  // Only 3 or 4 reach this — 5 goes down the two-column path above.
  const actionRowColsClass = actionRowCols === 4 ? 'grid-cols-4' : 'grid-cols-3';
  // Portrait's glyph in the two-column block, where there is room for a real one.
  // Landscape keeps the size it has always had, in both layouts.
  const actionIcon = twoColumnActions ? 'w-7 h-7 lscape:w-4 lscape:h-4' : undefined;

  return (
    <div className="h-dvh flex flex-col bg-pitch text-chalk overflow-y-auto">
      {/* Header: where and when on the left, the menu on the right — the same corner
          the setup screen keeps it in. The target is not shown: it is set before
          the game and rarely asked mid-game, and once a cap moves it the cap chip
          on the board says so (the setup dialog in the menu has the rest). */}
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-1.5 lscape:py-0.5 text-sm lscape:text-[11px] bg-panel border-b border-line shrink-0">
        {/* `max-w-full`: aligned to the start, it would grow as wide as a long field
            name and run into the clock, where it has to truncate it instead. */}
        <span className="flex items-baseline gap-2 min-w-0 max-w-full justify-self-start">
          <span className="font-board font-semibold uppercase tracking-wide truncate">
            {t('field', { n: state.config.fieldNumber })}
          </span>
          {/* A game played straight through has no halves to number. */}
          {state.config.halfTimeEnabled && (
            <span className="shrink-0 font-board text-xs lscape:text-[9px] uppercase tracking-wide text-chalk/60">
              {state.half === 1 ? t('half1') : t('half2')}
            </span>
          )}
        </span>
        <span className="font-clock justify-self-center text-chalk/60">
          {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}
        </span>
        {/* One menu for every status, naming its destinations in words — see
            GameMenuDialog. */}
        <button
          type="button"
          className="justify-self-end shrink-0 flex items-center justify-center w-8 h-8 lscape:w-6 lscape:h-6 rounded-md bg-panel border border-line text-chalk/70 active:scale-95"
          onClick={() => setShowMenu(true)}
          aria-label={t('menuTitle')}
          title={t('menuTitle')}
        >
          <MenuIcon size="w-5 h-5 lscape:w-3.5 lscape:h-3.5" />
        </button>
      </header>
      <TournamentBar onShowUnsent={() => setShowUnsent(true)} />

      {/* Score panels. A size container, so the hand-signal card can size itself to
          the room left under the numbers (see SignalCard and .score-board). */}
      <div
        className="score-board flex flex-1 min-h-0 relative"
        style={{ '--chip-room': `${chipRoom}px` } as CSSProperties}
      >
        {/* Why a tap was refused. It floats over the top of the board rather than
            taking a row of its own: a row pushed the panels down for 2.5 s, right
            under the thumb that had just been refused. It takes no taps, so the
            timeouts and chips it covers stay pressable underneath. */}
        {actionHint && (
          <p
            role="tooltip"
            className="pointer-events-none absolute top-2 lscape:top-1 inset-x-3 z-30 mx-auto w-fit max-w-full rounded-lg bg-chalk text-pitch px-3 py-2 lscape:py-1 text-center text-sm lscape:text-[10px] leading-snug shadow-lg animate-signalIn"
          >
            {actionHint}
          </p>
        )}
        <ScorePanel team={left} side="left" />
        <ScorePanel team={right} side="right" />
        {/* Each team's timeout, in the top outer corner of that team's own panel.
            Siblings of the panels, not children — see TimeoutButton. */}
        {timeoutsOn && (
          <>
            <TimeoutButton team={left} side="left" onCall={tryTimeout} />
            <TimeoutButton team={right} side="right" onCall={tryTimeout} />
          </>
        )}
        {/* Hand signal for the current message, floating over the bottom-left corner. */}
        <SignalCard />
        {/* Once finished, none of these chips mean anything any more (no more pulls,
            no more universe point, targets already reached) — hidden along with the
            rest of the blocked UI, and back the moment an undo of the finishing goal
            un-finishes the game. */}
        {chipsShown && (
          <div
            ref={chipsRef}
            className="absolute left-1/2 top-2 -translate-x-1/2 flex flex-col items-center gap-1"
          >
            {isMixed && <RatioSignalChip />}
            {/* A game cap in force is the number that decides the game — a half
                target next to it would only argue with it, so the half chip steps
                aside once the game chip has anything of its own to show. */}
            {!capChipVisible(state, 'game') && (
              <CapChip which="half" onOpen={() => setCapTarget('half')} />
            )}
            {/* Absorbs the universe-point badge that used to render here — see the
                docblock on CapChip. */}
            <CapChip which="game" onOpen={() => setCapTarget('game')} />
            {/* Only meaningful up to the moment the pull is thrown — the same
                window the "Pull thrown" button occupies in the action row below.
                Leaving it up once the point is live risks reading as "this team
                still has to pull", when the disc may since have changed hands
                entirely (see the possession rule below the panels, which takes
                over that job for the rest of the point). Also shown through
                half-time: the next pull is exactly as settled during the break as it is once
                'awaitingPull' starts, and it's the reminder of who resumes into.
                A water break is the same case again — it only ever happens in that
                gap and hands the teams straight back to it. And shown before the
                game even opens ('notStarted'/'awaitingStart'): pullingTeam is
                fixed by the coin toss in config, so it's exactly as settled as
                the ratio chip above, which shows through the same statuses.

                Hidden rather than unmounted the rest of the time, like the invisible
                twin beside a team's name: the panels pad their top by the stack's
                height (--chip-room), so a chip that came and went with every point
                dropped the name and number 15 px at each goal and lifted them back
                at each pull. */}
            {(() => {
              const pullChipShown =
                state.status === 'notStarted' ||
                state.status === 'awaitingStart' ||
                state.status === 'awaitingPull' ||
                state.status === 'halftime' ||
                state.status === 'waterBreak';
              return (
                <div
                  data-pull-chip={pullChipShown ? 'shown' : 'reserved'}
                  aria-live="polite"
                  aria-hidden={pullChipShown ? undefined : true}
                  className={`rounded-md px-2.5 py-1 text-xs sm:text-sm font-board bg-panel border border-line text-chalk ${
                    pullChipShown ? '' : 'invisible'
                  }`}
                >
                  {pullLabel(state, t as never)}
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Who has the disc, as a 4 px rule across the seam between the score panels
          and the action row, lit on the holder's half. Position rather than words:
          the panels keep a fixed side all game, so the lit half names the team
          without naming it — which is why this replaced a chip that spelled out a
          name already on screen in 52 px letters, and gave the chip stack back a
          row it needs most in landscape.

          The hairline above it is the border the action row used to draw, moved up
          rather than added (hence the conditional below), so the whole thing costs
          4 px. That hairline is also what keeps the amber legible for a team that
          picked yellow: down here the fill only ever meets a team colour along that
          one edge, so one border does the job a ring around the bar would have.

          Same gate as the chip it replaced — in `none` there is no Turn button, so
          the fill could never move. aria-hidden: it carries no wording of its own. */}
      {possessionRule && (
        <div
          data-possession={state.possessionTeam ?? 'none'}
          aria-hidden="true"
          className="h-[6px] lscape:h-[4px] bg-pitch border-t border-line shrink-0 overflow-hidden"
        >
          {/* Mounted only while the disc is live, and that is what makes the motion
              read right: inside a point the element persists, so a turnover slides
              it across the centre; between points it unmounts, so the next point's
              fill appears in place instead of gliding in from the side that just
              lost it. */}
          {state.possessionTeam !== null && (
            <div
              className={`h-full w-1/2 bg-accent transition-transform duration-200 ease-out motion-reduce:transition-none ${
                state.possessionTeam === right ? 'translate-x-full' : ''
              }`}
            />
          )}
        </div>
      )}

      {/* Timeout / pull / halftime action. Height is reserved (min-h) rather than
          only appearing when active: the score panels above are flex-1, so an
          on/off row would resize them the instant this appears — most often
          right when a goal is scored, putting a new button exactly where the
          volunteer's finger already was tapping to score. A fixed-height slot
          keeps the score panel boundary stable so that never happens. */}
      <div
        className={`min-h-[72px] lscape:min-h-10 px-3 lscape:px-2 py-2 lscape:py-1 bg-panel shrink-0 flex ${
          // Sharing the row, a label takes two or three lines: set tighter, so that
          // the slot keeps its height.
          promptsBesideButton
            ? 'items-stretch gap-3 [&_button]:py-1 [&_button]:leading-tight [&>button]:text-sm'
            : 'items-center'
        } ${possessionRule ? '' : 'border-t border-line'}`}
      >
        {/* The three call answers take this slot when one is open. They can never
            collide with the buttons below: every status that puts a button here is
            a status a call cannot be open in (see CallResolutionRow). */}
        <CallResolutionRow />
        {(actionRowStatus === 'notStarted' || actionRowStatus === 'awaitingStart') && (
          <button className={playAdvanceButton} onClick={() => dispatch({ type: 'BEGIN_PLAY' })}>
            {t('startGame')}
          </button>
        )}
        {actionRowStatus === 'awaitingPull' && (
          <button
            className={playAdvanceButton}
            disabled={stoppageBlocksPlay}
            onClick={() => dispatch({ type: 'PULL_THROWN' })}
          >
            {t('pullThrown')}
          </button>
        )}
        {actionRowStatus === 'paused' && (
          <button className={playAdvanceButton} onClick={resumeFromPause}>
            {t('btnResumeGame')}
          </button>
        )}
        {actionRowStatus === 'timeout' && (
          <button
            className={`${breakEndButton} disabled:opacity-40`}
            disabled={stoppageBlocksPlay}
            onClick={() => dispatch({ type: 'TIMEOUT_END' })}
          >
            {t('btnEndTimeout')}
          </button>
        )}
        {actionRowStatus === 'halftime' && (
          <button
            className={`${breakEndButton} disabled:opacity-40`}
            disabled={stoppageBlocksPlay}
            onClick={() => dispatch({ type: 'HALFTIME_END' })}
          >
            {t('btnEndHalftime')}
          </button>
        )}
        {/* The amber flavour, not the quiet one the other two breaks use: a water
            break never runs out on its own, so this is the only way back to play —
            the same job "Pull thrown" does, in the same place. */}
        {actionRowStatus === 'waterBreak' && (
          <button
            className={playAdvanceButton}
            disabled={stoppageBlocksPlay}
            onClick={() => dispatch({ type: 'WATER_BREAK_END' })}
          >
            {t('btnEndWaterBreak')}
          </button>
        )}
        {actionRowStatus === 'finished' && (
          <button
            className={playAdvanceButton}
            onClick={() => leaveGameTo({ type: 'OPEN_REPORT' })}
          >
            {t('openReport')}
          </button>
        )}
        {/* While the disc is live the slot is otherwise empty — live stats fill
            it, and hide themselves the instant a call's answers need the space
            (see StatsSlot, which self-gates the same way CallResolutionRow does). */}
        {promptsInSlot ? (
          <div className={`[&>div]:h-full ${promptsBesideButton ? besideWidth : 'w-full'}`}>
            {prompts}
          </div>
        ) : (
          <StatsSlot />
        )}
      </div>

      {/* Clocks + actions */}
      <div className="flex flex-col gap-2 lscape:gap-1 px-3 lscape:px-2 py-2 lscape:py-0.5 bg-panel border-t border-line shrink-0">
        {/* Answer to an open stoppage — nothing else matters until it's given. The
            call answers are up in the action row slot instead; the two never show
            at once anyway, since an open stoppage means playHalted. */}
        <StoppageResolutionRow />

        {/* The same slot, when it is free: who is on for this point, who scored the
            last. On a short screen they are in the action slot. */}
        {!promptsInSlot && prompts}

        {/* Clocks and action buttons stack in portrait; landscape has the height to
            spare but not the width, so they share one row instead — clocks first,
            then buttons, each keeping its own internal grid. */}
        <div className="flex flex-col gap-2 lscape:flex-row lscape:items-stretch lscape:gap-1.5">
          {/* Both clocks in one strip, split by a hairline rather than boxed apart:
              they are one instrument, read together. */}
          <div className="grid grid-cols-2 divide-x divide-line rounded-lg bg-pitch lscape:flex-none lscape:basis-[38%]">
            <div className="px-3 py-1.5 lscape:px-1.5 lscape:py-0.5">
              <div className="font-board text-[10px] lscape:text-[8px] uppercase tracking-widest text-chalk/60">
                {countdownSeconds !== null ? t('timeBeforeGame') : t('gameClock')}
              </div>
              <div className="flex items-center justify-between gap-1">
                <div
                  className={`font-clock font-semibold text-4xl leading-none lscape:text-base ${paused ? 'text-chalk/40' : 'text-chalk'}`}
                >
                  {formatClock(countdownSeconds ?? displayGameSeconds)}
                </div>
                {gameStarted && state.status !== 'finished' && (
                  <button
                    type="button"
                    onClick={togglePause}
                    disabled={!canTogglePause}
                    aria-label={t(paused ? 'btnResumeGame' : 'btnPauseGame')}
                    title={t(paused ? 'btnResumeGame' : 'btnPauseGame')}
                    className="shrink-0 flex items-center justify-center w-8 h-8 lscape:w-5 lscape:h-5 rounded-md bg-panel border border-line text-chalk active:scale-95 disabled:opacity-40"
                  >
                    {paused ? <PlayIcon /> : <PauseIcon />}
                  </button>
                )}
              </div>
            </div>

            <SecondaryClockBox
              // The label the box carries, in the order the box gives itself up:
              // whatever stopped play, then whichever break or pull clock is
              // running, then the live point — named by the team holding the disc
              // when that is what it is counting, since the score panels keep a
              // fixed side all game and a name is the only thing that says whose
              // seconds these are.
              label={
                stoppage
                  ? stoppage.label
                  : state.secondary?.kind === 'timeout'
                    ? t('timeoutTimer')
                    : state.secondary?.kind === 'halftime'
                      ? t('halftimeTimer')
                      : state.secondary?.kind === 'waterBreak'
                        ? t('waterBreakTimer')
                        : liveClock
                          ? liveClock.team !== null
                            ? state.config.teams[liveClock.team].name
                            : t('pointClock')
                          : t('pullTimer')
              }
              dotColor={
                liveClock && liveClock.team !== null
                  ? state.config.teams[liveClock.team].color
                  : null
              }
              value={
                stoppage
                  ? formatClock(stoppage.seconds)
                  : state.secondary
                    ? formatClock(state.secondary.seconds)
                    : liveClock
                      ? formatClock(liveClock.seconds)
                      : '--:--'
              }
              // The live point clock is never amber: nothing about a point running
              // long is something the volunteer has to act on.
              amber={
                stoppage !== null ||
                (state.secondary?.kind === 'pull' && state.secondary.seconds >= 45) ||
                // A water break counts up and never stops itself, so amber is what
                // says the configured duration is up and the teams are due back.
                (state.secondary?.kind === 'waterBreak' &&
                  state.secondary.seconds >= (state.secondary.total ?? 0))
              }
              reading={liveClock ? (liveClock.team !== null ? 'possession' : 'point') : null}
              onToggle={clockToggle ? toggleClockView : null}
              toggleLabel={t('btnClockView')}
            />
          </div>

          {/* Log / Stoppage / Call on the left, Pass / Turn on the right — split by
            the surfaces that only read against the ones that record something, so
            the thumb's reach matches how consequential the button is. Timeouts left
            this row for the score panels and Roster left it for the header menu.
            Turn and Pass each appear only as the game records more, leaving three,
            four or five (see showTurnBtn/showPassBtn), and five is the one that
            reflows into two columns — see twoColumnActions.

            The markup order is Turn then Pass throughout, which is the order the
            landscape row wants; portrait's right-hand column puts Pass on top with
            `order` instead of a second tree. */}
          <div
            className={
              twoColumnActions
                ? `grid grid-cols-2 gap-2 ${shortScreen ? 'h-[148px]' : 'h-[160px]'} lscape:h-auto lscape:grid-cols-5 lscape:gap-1 lscape:flex-1`
                : `grid ${actionRowColsClass} gap-2 lscape:gap-1 lscape:flex-1`
            }
          >
            {/* `display: contents` is what lets one DOM tree be both layouts rather
              than two trees with the same five buttons in them. In the two-column
              portrait block these wrappers are real grids that stack their buttons;
              everywhere else — landscape, and every three- or four-button game —
              they dissolve, and the buttons are direct children of the outer grid
              exactly as they have always been. */}
            <div
              className={twoColumnActions ? 'grid grid-rows-3 gap-2 lscape:contents' : 'contents'}
            >
              <ActionButton
                big={twoColumnActions}
                icon={<LogIcon size={actionIcon} />}
                label={t('lblLog')}
                name={t('btnLog')}
                onClick={() => setShowLog(true)}
              />
              <ActionButton
                big={twoColumnActions}
                icon={<StoppageIcon size={actionIcon} />}
                label={t('lblStoppage')}
                name={t('btnStoppageSotg')}
                onClick={tryStoppage}
                disabled={stoppageBusy}
              />
              <ActionButton
                big={twoColumnActions}
                icon={<CallIcon size={actionIcon} />}
                label={t('lblCall')}
                name={t('callDialogTitle')}
                onClick={openCall}
                disabled={recordBusy}
              />
            </div>
            {/* Two rows against the left column's three, at one shared column
              height — so the pair that gets tapped most is half again as tall as
              anything else on the screen. Pass sits in the first row (see its
              `order-first`), Turn in the second. */}
            <div
              className={twoColumnActions ? 'grid grid-rows-2 gap-2 lscape:contents' : 'contents'}
            >
              {showTurnBtn && (
                <ActionButton
                  big={twoColumnActions}
                  tone="strong"
                  icon={<TurnIcon size={actionIcon} />}
                  label={t('lblTurn')}
                  name={t('btnTurnoverHold')}
                  // Turnovers in the point being played, which is the counter that
                  // already resets on PULL_THROWN/GOAL and comes back down on this
                  // button's own long-press — so the badge self-corrects with no
                  // state of its own. It is also the only confirmation that a press
                  // landed: when the disc goes back to a team that has already held
                  // it this point, the rule below the panels returns to a half it
                  // has been on before and nothing else on screen moves.
                  badge={state.pointTurnovers}
                  flash={turnFlash}
                  onClick={tryTurnover}
                  onHold={tryUndoTurnover}
                  dimmed={recordBusy}
                />
              )}
              {showPassBtn && (
                <ActionButton
                  big={twoColumnActions}
                  tone="strong"
                  icon={<PassIcon size={actionIcon} />}
                  label={t('lblPass')}
                  name={t('btnPass')}
                  // The passes of the possession in progress — one team's, which is
                  // what the colour says. It starts again at every turnover, not just
                  // at the pull, because the run does. It matters more here than on
                  // Turn: a pass writes no log entry, moves no possession rule and
                  // changes nothing else on screen, so the badge is the only thing
                  // that confirms the tap landed.
                  //
                  // In a game following one team the button stays live while the
                  // other side has the disc: counting theirs is optional, and the
                  // badge in their colour is what says whose passes a tap would add.
                  badge={passRun?.passes ?? 0}
                  badgeColor={passRun ? state.config.teams[passRun.team].color : undefined}
                  // Top of the right-hand column, above Turn. Done with `order`
                  // rather than by swapping the two in the markup, because this
                  // one DOM tree is also the landscape row (see the wrappers
                  // above) and that row keeps Turn first — `lscape:order-none` is
                  // what hands it back. Pass only ever renders in the two-column
                  // layout, passes needing turnovers, but the flag is read anyway
                  // so the class and the layout it belongs to are named together.
                  className={twoColumnActions ? 'order-first lscape:order-none' : undefined}
                  flash={passFlash}
                  onClick={tryPass}
                  onHold={tryUndoPass}
                  dimmed={recordBusy}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      <AssistanceBar />

      {showLog && (
        <GameLog
          onClose={() => setShowLog(false)}
          onAddEvent={() => {
            setShowLog(false);
            setShowNote(true);
          }}
        />
      )}
      {showPlayers && <PlayersDialog onClose={() => setShowPlayers(false)} />}
      {showLine && lineTracked && (
        <LineDialog team={lineTracked} onClose={() => setShowLine(false)} />
      )}
      {showMenu && (
        <GameMenuDialog
          leave={leaveKind}
          onNewGame={startNewGame}
          onClose={() => setShowMenu(false)}
          // Both surfaces replace the menu rather than stacking on it: the menu is
          // a signpost, and there is nothing left to choose once you have arrived.
          onSetup={() => {
            setShowMenu(false);
            setShowSetup(true);
          }}
          onSettings={() => {
            setShowMenu(false);
            setShowSettings(true);
          }}
          // The two doors the Roster action button used to hold behind a chooser,
          // now one row each — the menu has the height the action row did not.
          // Roster needs a roster to show; Line additionally needs tracking on, so
          // it never appears without Roster above it.
          onRoster={
            rosterTeams(state.config).length > 0
              ? () => {
                  setShowMenu(false);
                  setShowPlayers(true);
                }
              : undefined
          }
          onLine={
            lineTracked
              ? () => {
                  setShowMenu(false);
                  setShowLine(true);
                }
              : undefined
          }
          onShare={
            tournamentGame && state.status !== 'finished'
              ? () => {
                  setShowMenu(false);
                  setShowShare(true);
                }
              : undefined
          }
          onUnsent={
            takenUnsent
              ? () => {
                  setShowMenu(false);
                  setShowTakenUnsent(true);
                }
              : undefined
          }
          // Hidden once the game is finished: the leave row below is already
          // "Open report", and this would be a second door to the same place.
          onReport={
            leaveKind !== 'openReport'
              ? () => {
                  setShowMenu(false);
                  navigate({ name: 'report' });
                }
              : undefined
          }
          onLeave={leaveFromMenu}
        />
      )}
      {showSetup && <GameSetupDialog onClose={() => setShowSetup(false)} />}
      {showUnsent && stopped && (
        <UnsentDialog
          gameId={state.id}
          events={tournamentGame.events}
          confirmed={tournamentGame.sending!.pending[0].order - 1}
          stop={stopped}
          onClose={() => setShowUnsent(false)}
        />
      )}
      {showShare && tournamentGame && (
        <ShareGameDialog
          token={tournamentGame.entry.token}
          gameId={state.id}
          onClose={() => setShowShare(false)}
        />
      )}
      {showTakenUnsent && takenUnsent && (
        <UnsentDialog
          gameId={state.id}
          events={takenUnsent.events}
          confirmed={takenUnsent.confirmed}
          stop={{ reason: 'wrongControl', control: 1 }}
          onClose={() => setShowTakenUnsent(false)}
        />
      )}
      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} />}
      {showCall && <CallDialog onClose={() => setShowCall(false)} onChoose={chooseCall} />}
      {callKind && <CallTeamDialog kind={callKind} onClose={() => setCallKind(null)} />}
      {showNote && <NoteDialog onClose={() => setShowNote(false)} />}
      {showTravel && <TravelTeamDialog onClose={() => setShowTravel(false)} />}
      {capTarget && <CapTargetDialog which={capTarget} onClose={() => setCapTarget(null)} />}
      {showStoppage && <StoppageDialog onClose={() => setShowStoppage(false)} />}
      {turnoverTeam && (
        <TurnoverDialog attacking={turnoverTeam} onClose={() => setTurnoverTeam(null)} />
      )}
      {pendingAssistPoint && showGoalDialog && (
        <AssistGoalDialog
          team={pendingAssistPoint.scoredBy}
          onClose={() => setShowGoalDialog(false)}
          onSaved={resolveAssistDialog}
        />
      )}
      {showEndGameConfirm && (
        <ConfirmEndGameDialog
          onCancel={closeEndGameConfirm}
          onConfirm={() => {
            closeEndGameConfirm();
            dispatch({ type: 'END_GAME' });
          }}
        />
      )}
      {showPauseConfirm && (
        <ConfirmPauseGameDialog
          onCancel={() => setShowPauseConfirm(false)}
          onConfirm={() => {
            setShowPauseConfirm(false);
            dispatch({ type: 'SOTG_TOGGLE', silent: true });
          }}
        />
      )}
      {showLeaveConfirm && (
        <ConfirmLeaveGameDialog
          onCancel={() => setShowLeaveConfirm(false)}
          onConfirm={() => {
            setShowLeaveConfirm(false);
            leaveGameTo({ type: 'BACK_TO_CONFIG' });
          }}
        />
      )}
    </div>
  );
}
