import type { DivisionRules, DivisionStats, PreparedSettings } from '@scorekeeper/contracts';
import type { GameEventAction } from '@scorekeeper/core';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  json,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * The database's tables. A change here reaches a database only through a
 * migration: run `pnpm db:generate` and commit what it writes.
 */
export const tournaments = pgTable('tournaments', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  startsOn: date('starts_on').notNull(),
  endsOn: date('ends_on').notNull(),
  venue: text('venue'),
});

export const divisions = pgTable(
  'divisions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** What its new games are played by. */
    rules: jsonb('rules').$type<DivisionRules>().notNull(),
    /** What they record besides the score. */
    stats: jsonb('stats')
      .$type<DivisionStats>()
      .notNull()
      .default({ goals: false, turnovers: false, turnoverPlayers: false, passes: false }),
  },
  (table) => [index('divisions_tournament_id_idx').on(table.tournamentId)],
);

export const teams = pgTable(
  'teams',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    divisionId: uuid('division_id')
      .notNull()
      .references(() => divisions.id, { onDelete: 'cascade' }),
    /** In capitals, and no two of a division alike, as the two teams of a game cannot be. */
    name: text('name').notNull(),
    color: text('color').notNull(),
  },
  (table) => [
    unique('teams_division_id_name_unique').on(table.divisionId, table.name),
    index('teams_tournament_id_idx').on(table.tournamentId),
  ],
);

/** The teams' rosters. */
export const players = pgTable(
  'players',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    /** Its place on the roster, which is kept as it was written. */
    position: integer('position').notNull(),
    /** Empty when the player is known by name alone, as the name is by number alone. */
    number: text('number').notNull(),
    name: text('name').notNull(),
    gender: text('gender', { enum: ['male', 'female'] }),
  },
  (table) => [
    index('players_team_id_idx').on(table.teamId),
    index('players_tournament_id_idx').on(table.tournamentId),
  ],
);

/**
 * The links scorekeepers get in with (src/scorekeeperLinks.ts). The token itself is never
 * stored: its hash is what finds the link, and with the server's secret `seed` gives it
 * again. A revoked link is kept, to tell whoever opens it. A link is a division's, or
 * that of one game its organizers prepared (`gameId`).
 */
export const scorekeeperLinks = pgTable(
  'scorekeeper_links',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    divisionId: uuid('division_id')
      .notNull()
      .references(() => divisions.id, { onDelete: 'cascade' }),
    /** Null for a division's link. */
    gameId: uuid('game_id').references(() => games.id, { onDelete: 'cascade' }),
    seed: text('seed').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('scorekeeper_links_division_working_unique')
      .on(table.divisionId)
      .where(sql`${table.revokedAt} is null and ${table.gameId} is null`),
    uniqueIndex('scorekeeper_links_game_working_unique')
      .on(table.gameId)
      .where(sql`${table.revokedAt} is null`),
    index('scorekeeper_links_tournament_id_idx').on(table.tournamentId),
  ],
);

/** Who organizes each tournament. All of its organizers can do the same. */
export const tournamentOrganizers = pgTable(
  'tournament_organizers',
  {
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.tournamentId, table.userId] }),
    index('tournament_organizers_user_id_idx').on(table.userId),
  ],
);

/*
 * The organizers' accounts. Better Auth (src/signIn.ts) reads and writes these five
 * tables, and finds them and their columns by the names they have here in code.
 */

const createdAt = timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

/** The organizers. Nobody else has an account. */
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Empty for whoever signed in by email, which does not say it. */
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt,
  updatedAt,
});

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt,
    updatedAt,
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)],
);

/** A user's account at Google. Signing in by email needs none. */
export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    providerId: text('provider_id').notNull(),
    accountId: text('account_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    /** Always null, as there are no passwords, but Better Auth expects the column. */
    password: text('password'),
    createdAt,
    updatedAt,
  },
  (table) => [index('accounts_user_id_idx').on(table.userId)],
);

/** What is waiting to be confirmed: the links sent by email, as hashes, and the visits to Google. */
export const verifications = pgTable(
  'verifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [index('verifications_identifier_idx').on(table.identifier)],
);

/** Better Auth's own counts, for signing in. It deletes any row here it takes for an old one. */
export const rateLimits = pgTable('rate_limits', {
  id: uuid('id').primaryKey().defaultRandom(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});

/** Our counts of what is limited: invitations and scorekeeper links (`rateLimit.ts`). */
export const requestCounts = pgTable(
  'request_counts',
  {
    key: text('key').primaryKey(),
    count: integer('count').notNull(),
    /** When the window being counted ends, and with it the count. */
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('request_counts_expires_at_idx').on(table.expiresAt)],
);

/**
 * Who has been invited to organize a tournament and not accepted yet. An invitation is
 * for whoever signs in with its email, so it needs no secret, and it goes once accepted.
 */
export const tournamentInvitations = pgTable(
  'tournament_invitations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    /** In lower case, as `users.email` is. */
    email: text('email').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('tournament_invitations_tournament_id_email_unique').on(table.tournamentId, table.email),
    index('tournament_invitations_email_idx').on(table.email),
  ],
);

/** A tournament game: whose it is and who may add to it. What happened in it is its events. */
export const games = pgTable(
  'games',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    divisionId: uuid('division_id')
      .notNull()
      .references(() => divisions.id, { onDelete: 'cascade' }),
    /**
     * Its two teams, for what they are called now (src/teamNames.ts). Null for one that has
     * been removed: the game goes on with the name in its events.
     */
    teamAId: uuid('team_a_id').references(() => teams.id, { onDelete: 'set null' }),
    teamBId: uuid('team_b_id').references(() => teams.id, { onDelete: 'set null' }),
    /** Goes up at every handover. Only events carrying it are accepted. */
    control: integer('control').notNull().default(1),
    /** When the phone with control was last heard from, to say whether it is offline. */
    seenAt: timestamp('seen_at', { withTimezone: true }),
    /**
     * The name of whoever started it, when they gave one. Only for the tournament's
     * organizers: never in an event, nor in anything the public can read.
     */
    scorekeeper: text('scorekeeper'),
    /** Where to watch it, for anyone to see. Its organizers set it. */
    streamUrl: text('stream_url'),
    /**
     * What its organizers chose for a game they prepared in advance, which whoever starts
     * it has to follow. Null for a game started from a division's link. A prepared game has
     * no events until it starts.
     */
    prepared: jsonb('prepared').$type<PreparedSettings>(),
  },
  (table) => [
    index('games_tournament_id_idx').on(table.tournamentId),
    index('games_division_id_idx').on(table.divisionId),
    index('games_team_a_id_idx').on(table.teamAId),
    index('games_team_b_id_idx').on(table.teamBId),
  ],
);

/**
 * The games' events (core's `GameEvent`), which are only ever added (src/gameEvents.ts).
 * The keys are what keeps two servers from storing an event twice, or two in one place.
 */
export const gameEvents = pgTable(
  'game_events',
  {
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    gameId: uuid('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    order: integer('order').notNull(),
    /** The device's own, so only unique within its game. */
    id: text('id').notNull(),
    format: integer('format').notNull(),
    rules: integer('rules').notNull(),
    control: integer('control').notNull(),
    atMs: bigint('at_ms', { mode: 'number' }).notNull(),
    /** `json`, not `jsonb`, which refuses some text a phone can send, like half an emoji. */
    action: json('action').$type<GameEventAction>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.gameId, table.order] }),
    unique('game_events_game_id_id_unique').on(table.gameId, table.id),
    index('game_events_tournament_id_idx').on(table.tournamentId),
  ],
);
