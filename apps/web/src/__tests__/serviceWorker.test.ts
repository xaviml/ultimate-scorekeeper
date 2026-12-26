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
    request: { method: 'GET', cache: 'default', mode, headers: new Headers() },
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

describe('the whistles', () => {
  /** Runs sw.js with every request already cached as a ten-byte audio file. */
  function start() {
    const listeners: Record<string, (e: unknown) => void> = {};
    const scope = {
      addEventListener: (type: string, fn: (e: unknown) => void) => (listeners[type] = fn),
      skipWaiting: () => {},
    };
    const addAll = vi.fn<(urls: string[]) => Promise<void>>(() => Promise.resolve());
    const file = {
      headers: new Headers({ 'Content-Type': 'audio/mpeg' }),
      blob: () => Promise.resolve(new Blob(['0123456789'])),
    };
    const caches = { open: () => Promise.resolve({ addAll }), match: () => Promise.resolve(file) };
    // The parts of a Response the worker sets, since jsdom's Blob is not one Node's accepts.
    class FakeResponse {
      status: number;
      headers: Headers;
      constructor(
        public body: Blob | null,
        init: { status: number; headers: Record<string, string> },
      ) {
        this.status = init.status;
        this.headers = new Headers(init.headers);
      }
    }
    const offline = () => Promise.reject(new Error('offline'));
    new Function('self', 'caches', 'fetch', 'Response', source)(
      scope,
      caches,
      offline,
      FakeResponse,
    );
    const get = async (range?: string) => {
      let answer: Promise<unknown> = Promise.resolve();
      listeners.fetch({
        request: {
          method: 'GET',
          cache: 'default',
          mode: 'no-cors',
          // Not a Headers: jsdom's drops `range` as a header scripts may not set.
          headers: { get: () => range ?? null },
        },
        respondWith: (p: Promise<unknown>) => (answer = p),
      });
      return (await answer) as FakeResponse;
    };
    return { listeners, addAll, file, get };
  }

  it('are stored when the worker installs', async () => {
    const { listeners, addAll } = start();
    let installed: Promise<unknown> = Promise.resolve();
    listeners.install({ waitUntil: (p: Promise<unknown>) => (installed = p) });
    await installed;
    expect(addAll.mock.calls[0][0]).toEqual(
      expect.arrayContaining(['whistle1.mp3', 'whistle2.mp3', 'whistle3.mp3']),
    );
  });

  it.each([
    ['bytes=0-', 'bytes 0-9/10', 10],
    ['bytes=0-1', 'bytes 0-1/10', 2],
    ['bytes=4-99', 'bytes 4-9/10', 6],
  ])('answer %s from the cache with that part of the file', async (range, contentRange, size) => {
    const res = await start().get(range);
    expect(res.status).toBe(206);
    expect(res.headers.get('Content-Range')).toBe(contentRange);
    expect(res.headers.get('Content-Length')).toBe(String(size));
    expect(res.headers.get('Content-Type')).toBe('audio/mpeg');
    expect(res.body?.size).toBe(size);
  });

  it('refuse a range past the end of the file', async () => {
    expect((await start().get('bytes=10-')).status).toBe(416);
  });

  it('are answered whole when no range is asked for', async () => {
    const { file, get } = start();
    expect(await get()).toBe(file);
  });
});
