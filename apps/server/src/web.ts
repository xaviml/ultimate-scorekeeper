import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';

/** What is not a page of the app: the API, and anything with a file extension. */
const NOT_A_PAGE = /^\/api(\/|$)|\.\w+$/;

/**
 * Serves the built app from `root`. Its pages (`/history`, `/s/<id>`) are not
 * files: they are all index.html, and the app reads the address. A missing file
 * is still a 404, or the service worker would store the page in its place.
 *
 * Vite puts a hash in the names under `/assets`, so those never change.
 * Everything else keeps its name between versions and has to be asked for again,
 * or phones would stay on an old one.
 */
export function web(root: string) {
  const app = new Hono();
  app.use(
    serveStatic({
      root,
      onFound: (_path, c) => {
        const hashed = c.req.path.startsWith('/assets/');
        c.header('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    }),
  );
  const page = serveStatic({
    root,
    path: 'index.html',
    onFound: (_path, c) => c.header('Cache-Control', 'no-cache'),
  });
  app.use((c, next) => (NOT_A_PAGE.test(c.req.path) ? next() : page(c, next)));
  return app;
}
