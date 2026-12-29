import { serve } from '@hono/node-server';
import { sql } from 'drizzle-orm';
import { createApp } from './app';
import { connect } from './db/connect';
import { pgListener } from './db/listen';
import { invitationSender } from './invitationEmail';
import { createLiveEvents } from './liveEvents';
import { createSignIn } from './signIn';
import { web } from './web';

const port = Number(process.env.PORT ?? 3000);

// A wrong address stops the server here rather than at the first request.
const db = connect();
await db.execute(sql`select 1`);

const signIn = createSignIn(db, process.env);
// `connect` has checked that there is an address.
const live = createLiveEvents(db, pgListener(process.env.DATABASE_URL!));
// Without `AUTH_SECRET` nobody can sign in, so no link is ever made with an empty one.
const linkSecret = process.env.AUTH_SECRET ?? '';
const app = createApp(db, signIn, invitationSender(process.env), live, linkSecret);

// Set in the Docker image. In development, Vite serves the app instead.
if (process.env.WEB_DIR) app.route('/', web(process.env.WEB_DIR));

const server = serve({ fetch: app.fetch, port }, () => {
  console.log(`Server listening on http://localhost:${port}`);
  const { google, email } = signIn.methods;
  console.log(
    `Organizers sign in with: Google ${google ? 'on' : 'off'}, email ${email ? 'on' : 'off'}`,
  );
});

// A deploy stops the server with SIGTERM. The live streams are ended rather than cut,
// so that their viewers connect again, and get a few seconds to leave.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    live.close();
    server.close(() => process.exit(0));
    // An ended stream leaves its connection open and idle, which would keep the server up.
    if ('closeIdleConnections' in server) {
      setInterval(() => server.closeIdleConnections(), 100);
    }
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
