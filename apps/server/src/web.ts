import { serveStatic } from '@hono/node-server/serve-static';

/**
 * Serves the built app from `root`. Vite puts a hash in the names under
 * `/assets`, so those never change. Everything else keeps its name between
 * versions and has to be asked for again, or phones would stay on an old one.
 */
export function web(root: string) {
  return serveStatic({
    root,
    onFound: (_path, c) => {
      const hashed = c.req.path.startsWith('/assets/');
      c.header('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });
}
