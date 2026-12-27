import { defineConfig } from 'drizzle-kit';

// Only for writing migrations, which needs no database. src/db/migrate.ts applies them.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './migrations',
});
