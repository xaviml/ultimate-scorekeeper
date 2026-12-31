import type { MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';

/**
 * Far more than anything the app sends. A full batch of events takes about 30 KB and a
 * squad's roster 5 KB; the largest roster the contracts allow, 650 KB.
 */
export const MAX_BODY_BYTES = 1024 * 1024;

/** Answers 413 to a larger body, whether or not the request says how long it is. */
export const limitedBody = bodyLimit({ maxSize: MAX_BODY_BYTES });

/*
 * Written out rather than Hono's `secureHeaders`, whose defaults are many more, some of
 * them not ours to decide: HSTS binds the whole domain, and `Cross-Origin-Resource-Policy`
 * would keep other sites from showing the app's icon in a link's preview.
 */
const HEADERS = {
  // No other site can show the app inside a page of its own, to have a button pressed
  // without knowing. The second is the same for old browsers.
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  // A scorekeeper link's address is its token, so other sites are told no address at all.
  'Referrer-Policy': 'same-origin',
};

/** Adds the headers above to every answer, errors included, and leaves the others alone. */
export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next();
  for (const [name, value] of Object.entries(HEADERS)) c.res.headers.set(name, value);
};
