// Minimal app-shell service worker. The whole build is stored on install, and
// other sites' files (the fonts) the first time they are fetched;
// game state is intentionally NEVER persisted (in-memory only, per spec).
//
// The version placeholder below is stamped in by scripts/stamp-sw-version.mjs
// after every build, so this file's bytes differ per deploy — that's what makes
// browsers notice there's a new service worker to install, and what makes
// `activate` drop the previous deploy's cache instead of keeping it forever.
//
// The placeholder token is deliberately written nowhere else in this file: the
// stamper replaces the first occurrence, so a second mention (in a comment,
// say) would silently eat the stamp and leave the cache name constant.
const CACHE = 'scorekeeper-__CACHE_VERSION__';

// The one HTML file, which is every page of the app. It names assets that change
// with every build, so it is taken past the browser's own cache: an old copy
// would point at files this build does not have.
const SHELL = './';

// Every other file of the build, filled in by scripts/stamp-sw-version.mjs. Left to
// the fetch rule below, a file would only be there offline if it had been used
// before: a hand signal not shown yet would be missing, and so would the scripts,
// which the first visit fetches before this worker is in charge. The whistles could
// not be stored at all: a browser asks for audio in byte ranges, and the cache
// refuses the partial response (206). They are stored together with the page: if
// any is missing, the install fails and the browser tries again on a later visit.
const FILES = [];

// The whistles are asked for past the browser's own cache too. The page has already
// fetched them by byte ranges, and the browser would answer with that partial copy
// (206), which fails the whole install and leaves nothing to open offline.
const precache = (c) =>
  Promise.all([
    c.add(new Request(SHELL, { cache: 'reload' })),
    c.addAll(
      FILES.map((file) =>
        file.endsWith('.mp3') ? new Request(file, { cache: 'reload' }) : file,
      ),
    ),
  ]);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(precache));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

// Cuts the byte range a request asks for out of a whole cached file. Safari
// refuses to play audio when a range request is answered with the full file.
async function partial(range, res) {
  const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(range) || [];
  if (from === undefined) return res;
  const file = await res.blob();
  const start = Number(from);
  const end = Math.min(to ? Number(to) : Infinity, file.size - 1);
  if (start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${file.size}` } });
  }
  return new Response(file.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': res.headers.get('Content-Type') || '',
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${file.size}`,
    },
  });
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // A request that asks not to be cached is left to the network: the shared games
  // the app reads from its share server change, and a cached copy (or a cached
  // "not found") would be served forever by the cache-first rule below.
  if (e.request.cache === 'no-store') return;

  // The API is on the app's own address, and its answers are never the app's files.
  if (new URL(e.request.url).pathname.startsWith('/api/')) return;

  // Navigation requests (the app shell) go network-first: the HTML references
  // hashed asset filenames that change every build, so a stale cached shell
  // would point at assets that no longer exist. Hashed assets themselves are
  // safe to serve cache-first below, since a new build never reuses a name.
  // The stored shell answers for any page when there is no connection, or when the
  // server is down: a game on this phone needs neither.
  if (e.request.mode === 'navigate') {
    const shell = () => caches.match(SHELL);
    e.respondWith(
      fetch(e.request).then(
        (res) => (res.status >= 500 ? shell().then((hit) => hit || res) : res),
        shell,
      ),
    );
    return;
  }

  const range = e.request.headers.get('range');
  e.respondWith(
    caches.match(e.request).then((hit) => {
      if (hit) return range ? partial(range, hit) : hit;
      return fetch(e.request).then((res) => {
        // Never cache a failed response, or the cache-first rule would keep
        // serving it instead of retrying the network.
        // An opaque response (the fonts' stylesheet, another site's file asked
        // for without CORS) hides its status and always reads as not ok, so it is
        // let through: refusing it would lose the fonts offline.
        if (res.ok || res.type === 'opaque') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        }
        return res;
      });
    }),
  );
});
