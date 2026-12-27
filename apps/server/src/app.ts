import type { Health } from '@scorekeeper/contracts';
import { Hono } from 'hono';

/**
 * The server's routes, apart from the port they are served on so that tests
 * call them directly. Nothing may be kept in memory between requests: any
 * instance has to be able to answer any of them.
 */
export const app = new Hono();

app.get('/health', (c) => c.json<Health>({ status: 'ok' }));
