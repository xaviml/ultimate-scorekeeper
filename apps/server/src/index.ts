import { serve } from '@hono/node-server';
import { sql } from 'drizzle-orm';
import { createApp } from './app';
import { connect } from './db/connect';
import { invitationSender } from './invitationEmail';
import { createSignIn } from './signIn';
import { web } from './web';

const port = Number(process.env.PORT ?? 3000);

// A wrong address stops the server here rather than at the first request.
const db = connect();
await db.execute(sql`select 1`);

const signIn = createSignIn(db, process.env);
const app = createApp(db, signIn, invitationSender(process.env));

// Set in the Docker image. In development, Vite serves the app instead.
if (process.env.WEB_DIR) app.route('/', web(process.env.WEB_DIR));

serve({ fetch: app.fetch, port }, () => {
  console.log(`Server listening on http://localhost:${port}`);
  const { google, email } = signIn.methods;
  console.log(
    `Organizers sign in with: Google ${google ? 'on' : 'off'}, email ${email ? 'on' : 'off'}`,
  );
});
