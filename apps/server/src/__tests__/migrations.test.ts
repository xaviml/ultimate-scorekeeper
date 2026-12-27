import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { describe, expect, it } from 'vitest';
import * as schema from '../db/schema';

const migrationsFolder = fileURLToPath(new URL('../../migrations', import.meta.url));

describe('migrations', () => {
  it('build the schema on an empty database, and can run again', async () => {
    const client = new PGlite();
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder });

    const tournament = {
      name: 'Spring Cup',
      slug: 'spring-cup',
      startsOn: '2027-04-10',
      endsOn: '2027-04-11',
    };
    await db.insert(schema.tournaments).values(tournament);
    await migrate(db, { migrationsFolder });

    expect(await db.select().from(schema.tournaments)).toMatchObject([tournament]);
    await client.close();
  });

  it('are not missing a change made to the schema', async () => {
    const latest = readdirSync(`${migrationsFolder}/meta`)
      .filter((file) => file.endsWith('_snapshot.json'))
      .sort()
      .at(-1);
    const snapshot = JSON.parse(readFileSync(`${migrationsFolder}/meta/${latest}`, 'utf8'));

    // If this fails, run `pnpm db:generate`.
    expect(await generateMigration(snapshot, generateDrizzleJson(schema))).toEqual([]);
  });
});
