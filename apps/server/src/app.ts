import {
  signInLinkSchema,
  type Health,
  type SignInCode,
  type SignInMethods,
} from '@scorekeeper/contracts';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { accountRoutes } from './account';
import type { Database } from './db/connect';
import { accountRemoved, parentRemoved } from './db/errors';
import type { SendInvitation } from './invitationEmail';
import { invitationRoutes } from './organizers';
import { jsonBody } from './jsonBody';
import type { LiveEvents } from './liveEvents';
import { publicRoutes } from './publicPage';
import { limitedBody, securityHeaders } from './protection';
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

  // Before any route, so that they apply to all of them, and to the app's own files.
  app.use(securityHeaders);
  app.use('/api/*', limitedBody);

  app.onError((error, c) => {
    if (error instanceof HTTPException) return error.getResponse();
    // It was there when the request was let through, and somebody removed it meanwhile.
    if (parentRemoved(error)) return c.body(null, 404);
    // And here, whoever asked deleted their account meanwhile, and their session with it.
    if (accountRemoved(error)) return c.body(null, 401);
    console.error(error);
    return c.text('Internal Server Error', 500);
  });

  app.get('/health', (c) => c.json<Health>({ status: 'ok' }));

  app.get('/api/sign-in-methods', (c) => c.json<SignInMethods>(signIn.methods));
  app.post('/api/sign-in-code', jsonBody(signInLinkSchema), async (c) => {
    const code = await signIn.codeOf(c.req.valid('json').token);
    const headers = { 'Cache-Control': 'no-store' };
    return code ? c.json<SignInCode>(code, 200, headers) : c.body(null, 404, headers);
  });
  app.all('/api/auth/*', (c) => signIn.handler(c.req.raw));
  app.route('/api/tournaments', tournamentRoutes(db, signIn, sendInvitation, live, linkSecret));
  app.route('/api/public/tournaments', publicRoutes(db, live));
  app.route('/api/public/links', publicLinkRoutes(db, live, linkSecret));
  app.route('/api/invitations', invitationRoutes(db, signIn));
  app.route('/api/account', accountRoutes(db, signIn));

  return app;
}
