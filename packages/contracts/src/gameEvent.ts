import { EVENT_FORMAT, RULES_VERSION } from '@scorekeeper/core';
import type { GameConfig, GameEvent, GameEventAction } from '@scorekeeper/core';
import { z } from 'zod';
import { divisionRulesSchema, targetSchema } from './gameRules';
import { inStepWith } from './inStepWith';

/**
 * The shape of the events a phone sends. Whether an action is legal in its game is the
 * reducer's to say, not this file's.
 *
 * The types are core's (`gameEvent.ts`), and `inStepWith` fails the type check when
 * these schemas and those types differ. Properties the schemas do not know are dropped,
 * so nothing unchecked is ever stored.
 *
 * The limits are there because anyone can send an event. Where the app limits a field
 * they allow at least as much; several of its texts have no limit at all (a note, a
 * colour typed by hand, the names written on the Teams page), and for those they are
 * far beyond what anybody would type.
 */

/** A UUID in the app, but events may also name things by made-up ids (`replayFrom`). */
const id = z.string().min(1).max(64);
/** A team, a player, a line, a field: the setup screen stops at 40 or less. */
const name = z.string().max(200);
const note = z.string().max(10_000);
/** Up to the last instant a `Date` can hold: past it, showing the time throws. */
const instant = z.int().min(0).max(8_640_000_000_000_000);
const MAX_PLAYERS = 500;
const MAX_LINES = 200;

const teamId = z.enum(['A', 'B']);
const gender = z.enum(['male', 'female']);
const callResolution = z.enum(['accepted', 'contested', 'retracted']);

const teams = z.object({
  A: z.object({ name, color: z.string().max(64) }),
  B: z.object({ name, color: z.string().max(64) }),
});
const roster = z
  .array(z.object({ id, number: name, name, gender: gender.optional() }))
  .max(MAX_PLAYERS);
const savedLines = z
  .array(
    z.object({
      id,
      name,
      // A player's number and name in one text (`playerKey`).
      playerKeys: z.array(z.string().max(500)).max(MAX_PLAYERS),
    }),
  )
  .max(MAX_LINES);
const stoppagePlayers = z.array(z.object({ team: teamId, playerId: id })).max(2 * MAX_PLAYERS);
const line = { playerIds: z.array(id).max(MAX_PLAYERS), lineName: name.nullable().optional() };

export const gameConfigSchema = inStepWith<GameConfig>()(
  z.object({
    ...divisionRulesSchema.shape,
    fieldNumber: name,
    teams,
    startingOffense: teamId,
    startingSide: teamId,
    startingRatio: gender,
    // "HH:MM", or whatever was typed in a browser with no time field.
    startingTime: z.object({ enabled: z.boolean(), time: z.string().max(64) }),
    statsMode: z.enum(['none', 'teams', 'players']),
    trackedTeam: teamId.nullable(),
    trackTurnovers: z.boolean(),
    trackGoalPlayers: z.boolean(),
    trackTurnoverPlayers: z.boolean(),
    trackPasses: z.boolean(),
    lines: z.object({
      enabled: z.boolean(),
      genderCheck: z.enum(['none', 'gameRatio', 'fixed']),
      fixedFemale: z.int().min(0).max(15),
      saved: savedLines,
    }),
    players: z.object({ A: roster, B: roster }),
  }),
);

const logEdit = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('goalPlayers'),
    scorerId: id.optional(),
    assistId: id.optional(),
    callahan: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal('turnoverPlayers'),
    turnoverId: id.optional(),
    defenseId: id.optional(),
  }),
  z.object({ kind: z.literal('team'), team: teamId.optional() }),
  z.object({
    kind: z.literal('callResolution'),
    team: teamId.optional(),
    resolution: callResolution,
  }),
  z.object({
    kind: z.literal('injury'),
    team: teamId.optional(),
    players: stoppagePlayers.optional(),
  }),
  z.object({ kind: z.literal('note'), text: note }),
]);

const action = <T extends string, S extends z.ZodRawShape>(type: T, shape: S) =>
  z.object({ type: z.literal(type), ...shape });

export const gameEventActionSchema = inStepWith<GameEventAction>()(
  z.discriminatedUnion('type', [
    action('START_GAME', {
      config: gameConfigSchema,
      startingAtMs: instant.optional(),
      timeZone: z.string().max(100).optional(),
    }),
    action('BEGIN_PLAY', {}),
    action('PULL_THROWN', {}),
    action('GOAL', { team: teamId }),
    action('REVEAL_NEXT_RATIO', {}),
    action('SHOW_RATIO_SIGNAL', {}),
    action('TIMEOUT_START', { team: teamId }),
    action('TIMEOUT_END', {}),
    action('STOPPAGE', {
      kind: z.enum(['injury', 'technical']),
      team: teamId.optional(),
      players: stoppagePlayers.optional(),
    }),
    action('STOPPAGE_RESOLVED', {}),
    action('TURNOVER', { turnoverId: id.optional(), defenseId: id.optional() }),
    action('PASS', {}),
    action('TRAVEL', { team: teamId.optional() }),
    action('CALL_MADE', {
      kind: z.enum(['foul', 'stallOut', 'pick', 'discDown', 'out', 'offside', 'generic']),
      team: teamId.optional(),
    }),
    action('CALL_RESOLVED', { resolution: callResolution }),
    action('NOTE', { text: note }),
    action('SOTG_TOGGLE', { silent: z.boolean().optional(), team: teamId.optional() }),
    action('HALFTIME_END', {}),
    action('WATER_BREAK_START', {}),
    action('WATER_BREAK_END', {}),
    action('SET_CAP_TARGET', { which: z.enum(['game', 'half']), target: targetSchema }),
    action('END_GAME', {}),
    action('OPEN_REPORT', {}),
    action('BACK_TO_GAME', {}),
    action('EDIT_GAME_INFO', {
      fieldNumber: name,
      teams,
      load: z
        .object({
          A: z.object({ players: roster, lines: savedLines }).optional(),
          B: z.object({ players: roster, lines: savedLines }).optional(),
        })
        .optional(),
    }),
    action('ADD_PLAYER', { team: teamId, id, number: name, name }),
    action('REMOVE_PLAYER', { team: teamId, id }),
    action('SET_PLAYER_GENDER', { team: teamId, id, gender: gender.nullable() }),
    action('SET_LINE', line),
    action('SET_NEXT_LINE', line),
    action('CLEAR_NEXT_LINE', {}),
    action('SET_SAVED_LINES', { lines: savedLines }),
    // The corrections, which name the event they are about.
    z.object({
      type: z.enum(['UNDO_GOAL', 'UNDO_TURNOVER', 'UNDO_PASS', 'DELETE_LOG_ENTRY']),
      target: id,
    }),
    action('SET_GOAL_PLAYERS', {
      target: id,
      scorerId: id.nullable(),
      assistId: id.nullable(),
      callahan: z.boolean().optional(),
    }),
    action('EDIT_LOG_ENTRY', { target: id, edit: logEdit }),
  ]),
);

const version = z.int().min(1);

/** An event this version can read. `parseGameEvent` also says why another one is not. */
export const gameEventSchema = inStepWith<GameEvent>()(
  z.object({
    v: version.max(EVENT_FORMAT),
    // The server's database keys events by it, and no text there can hold a NUL.
    id: id.refine((value) => !value.includes('\0')),
    // A two-hour game with every pass recorded is about 1,300 events.
    order: z.int().min(1).max(100_000),
    atMs: instant,
    control: z.int().min(1),
    rules: version.max(RULES_VERSION),
    action: gameEventActionSchema,
  }),
);

/** Read before anything else: the rest of a newer event may look like nothing known here. */
const newerFormat = z.object({ v: version.min(EVENT_FORMAT + 1) });
const newerRules = z.object({ v: version, rules: version.min(RULES_VERSION + 1) });

export type ParsedGameEvent =
  | { ok: true; event: GameEvent }
  /** Written by a newer version of the app: not wrong, only unreadable from here. */
  | { ok: false; reason: 'newerVersion' }
  | { ok: false; reason: 'malformed'; error: z.ZodError };

/** Reads an event that came from outside. */
export function parseGameEvent(input: unknown): ParsedGameEvent {
  if (newerFormat.safeParse(input).success || newerRules.safeParse(input).success)
    return { ok: false, reason: 'newerVersion' };
  const { success, data, error } = gameEventSchema.safeParse(input);
  return success ? { ok: true, event: data } : { ok: false, reason: 'malformed', error };
}
