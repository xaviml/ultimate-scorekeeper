import { serve } from '@hono/node-server';
import { sql } from 'drizzle-orm';
import { app } from './app';
import { connect } from './db/connect';
import { web } from './web';

const port = Number(process.env.PORT ?? 3000);

// A wrong address stops the server here rather than at the first request.
await connect().execute(sql`select 1`);

// Set in the Docker image. In development, Vite serves the app instead.
if (process.env.WEB_DIR) app.route('/', web(process.env.WEB_DIR));

serve({ fetch: app.fetch, port }, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
