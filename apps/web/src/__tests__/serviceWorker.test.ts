import { describe, expect, it, vi } from 'vitest';
import source from '../../public/sw.js?raw';

/** Runs sw.js against stand-ins and answers one GET with `response`. */
async function serve(response: { ok: boolean; type: string }, mode = 'no-cors') {
  const put = vi.fn(() => Promise.resolve());
  const listeners: Record<string, (e: unknown) => void> = {};
  const scope = {
    addEventListener: (type: string, fn: (e: unknown) => void) => (listeners[type] = fn),
  };
  const caches = {
    open: () => Promise.resolve({ put }),
    match: () => Promise.resolve(undefined),
  };
  const res = { ...response, clone: () => response };
  new Function('self', 'caches', 'fetch', source)(scope, caches, () => Promise.resolve(res));
  let answer: Promise<unknown> = Promise.resolve();
  listeners.fetch({
    request: { method: 'GET', cache: 'default', mode },
    respondWith: (p: Promise<unknown>) => (answer = p),
  });
  expect(await answer).toBe(res);
  await Promise.resolve();
  return put;
}

describe('the service worker cache', () => {
  it.each(['no-cors', 'navigate'])('never stores a failed response (%s)', async (mode) => {
    expect(await serve({ ok: false, type: 'basic' }, mode)).not.toHaveBeenCalled();
  });

  it.each(['no-cors', 'navigate'])('stores a good response (%s)', async (mode) => {
    expect(await serve({ ok: true, type: 'basic' }, mode)).toHaveBeenCalledTimes(1);
  });

  // The fonts' stylesheet comes from another site without CORS: its status is hidden
  // and `ok` is always false, but it has to work offline.
  it('stores an opaque response', async () => {
    expect(await serve({ ok: false, type: 'opaque' })).toHaveBeenCalledTimes(1);
  });
});
