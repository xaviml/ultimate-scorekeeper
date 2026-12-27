import { date, pgTable, text, uuid } from 'drizzle-orm/pg-core';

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
