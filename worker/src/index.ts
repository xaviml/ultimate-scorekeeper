/**
 * The Worker's entry. Only the default export lives here: the runtime treats every
 * named export of this module as an entry point, so the handler and its constants
 * are in `handler.ts` (where the tests import them from).
 */
import { handle, type Env } from './handler';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await handle(request, env);
    } catch {
      return new Response(JSON.stringify({ error: 'serverError' }), {
        status: 500,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
      });
    }
  },
};
