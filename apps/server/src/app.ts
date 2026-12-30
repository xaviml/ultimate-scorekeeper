import type { Health, SignInMethods } from '@scorekeeper/contracts';
import { Hono } from 'hono';
import type { Database } from './db/connect';
import type { SendInvitation } from './invitationEmail';
import { invitationRoutes } from './organizers';
import type { LiveEvents } from './liveEvents';
import { publicRoutes } from './publicPage';
import { publicLinkRoutes } from './scorekeeperLinks';
import type { SignIn } from './signIn';
import { tournamentRoutes } from './tournaments';

/**
 * The server's routes, apart from the port they are served on so that tests
 * call them directly. Nothing may be kept in memory between requests: any
 * instance has to be able to answer any of them.
 */
export function createApp(
  db: Database,
  signIn: SignIn,
  sendInvitation: SendInvitation,
  live: LiveEvents,
  linkSecret: string,
) {
  const app = new Hono();

  app.get('/health', (c) => c.json<Health>({ status: 'ok' }));

  app.get('/api/sign-in-methods', (c) => c.json<SignInMethods>(signIn.methods));
  app.all('/api/auth/*', (c) => signIn.handler(c.req.raw));
  app.route('/api/tournaments', tournamentRoutes(db, signIn, sendInvitation, live, linkSecret));
  app.route('/api/public/tournaments', publicRoutes(db, live));
  app.route('/api/public/links', publicLinkRoutes(db, live, linkSecret));
  app.route('/api/invitations', invitationRoutes(db, signIn));

  return app;
}
