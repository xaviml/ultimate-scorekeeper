// Fills in dist/sw.js after a build, with what only the build knows:
//
// - The version, in place of __CACHE_VERSION__, so the service worker's bytes
//   change on every deploy and browsers pick up the update instead of serving a
//   stale app shell forever. It is the same string the About dialog shows
//   (scripts/version.mjs), so the cache name in devtools names the build a bug
//   report quotes.
// - The names of all its files, so the worker can store them on install and the
//   app has them offline: scripts, styles, images and sounds.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { appVersion } from './version.mjs';

const dist = new URL('../dist/', import.meta.url);
const swPath = new URL('sw.js', dist);

// This step used to fail silently — the placeholder was mentioned twice (once
// in a comment) and `replace` only takes the first, so the cache name shipped
// unstamped. Fail the build instead: a wrong cache name is invisible until an
// old cache is serving an old app weeks later.
function stamp(contents, placeholder, value) {
  const occurrences = contents.split(placeholder).length - 1;
  if (occurrences !== 1) {
    throw new Error(
      `Expected exactly one ${placeholder} in dist/sw.js, found ${occurrences}. ` +
        'It would not be stamped; check public/sw.js.',
    );
  }
  return contents.replace(placeholder, () => value);
}

// The page is stored on its own (SHELL in sw.js), and the worker never stores itself.
const files = readdirSync(dist, { recursive: true }).filter(
  (name) => /\.\w+$/.test(name) && name !== 'index.html' && name !== 'sw.js',
);

let contents = readFileSync(swPath, 'utf8');
contents = stamp(contents, '__CACHE_VERSION__', appVersion);
contents = stamp(contents, 'const FILES = [];', `const FILES = ${JSON.stringify(files)};`);
writeFileSync(swPath, contents);
