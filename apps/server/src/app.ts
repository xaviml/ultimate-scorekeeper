import type { Health, SignInMethods } from '@scorekeeper/contracts';
import { Hono } from 'hono';
import type { SignIn } from './signIn';

/**
 * The server's routes, apart from the port they are served on so that tests
 * call them directly. Nothing may be kept in memory between requests: any
 * instance has to be able to answer any of them.
 */
export function createApp(signIn: SignIn) {
  const app = new Hono();

  app.get('/health', (c) => c.json<Health>({ status: 'ok' }));

  app.get('/api/sign-in-methods', (c) => c.json<SignInMethods>(signIn.methods));
  app.all('/api/auth/*', (c) => signIn.handler(c.req.raw));

  return app;
}
