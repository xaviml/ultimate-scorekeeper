import { describe, expect, it, vi } from 'vitest';
import source from '../../public/sw.js?raw';

const SHELL = { shell: true };

/** Runs sw.js against stand-ins and has it answer one GET with `response`, or offline without one. */
async function serve(
  response: { ok: boolean; type: string; status?: number } | null,
  { mode = 'no-cors', path = '/icon.svg' } = {},
) {
  const put = vi.fn(() => Promise.resolve());
  const listeners: Record<string, (e: unknown) => void> = {};
  const scope = {
    addEventListener: (type: string, fn: (e: unknown) => void) => (listeners[type] = fn),
  };
  const caches = {
    open: () => Promise.resolve({ put }),
    match: (key: unknown) => Promise.resolve(key === './' ? SHELL : undefined),
  };
  const res = response && { ...response, clone: () => response };
  const fetch = () => (res ? Promise.resolve(res) : Promise.reject(new Error('offline')));
  new Function('self', 'caches', 'fetch', source)(scope, caches, fetch);
  const respondWith = vi.fn<(answer: Promise<unknown>) => void>();
  listeners.fetch({
    request: {
      method: 'GET',
      cache: 'default',
      mode,
      url: `https://app.test${path}`,
      headers: new Headers(),
    },
    respondWith,
  });
  const answer = await respondWith.mock.calls[0]?.[0];
  await Promise.resolve();
  return { put, res, answer, handled: respondWith.mock.calls.length > 0 };
}

describe('the service worker cache', () => {
  it('never stores a failed response', async () => {
    const { put, res, answer } = await serve({ ok: false, type: 'basic' });
    expect(answer).toBe(res);
    expect(put).not.toHaveBeenCalled();
  });

  it('stores a good response', async () => {
    const { put, res, answer } = await serve({ ok: true, type: 'basic' });
    expect(answer).toBe(res);
    expect(put).toHaveBeenCalledTimes(1);
  });

  // The fonts' stylesheet comes from another site without CORS: its status is hidden
  // and `ok` is always false, but it has to work offline.
  it('stores an opaque response', async () => {
    expect((await serve({ ok: false, type: 'opaque' })).put).toHaveBeenCalledTimes(1);
  });

  it('leaves the API to the network', async () => {
    const { handled } = await serve({ ok: true, type: 'basic' }, { path: '/api/games' });
    expect(handled).toBe(false);
  });
});

describe('a page of the app', () => {
  const page = { mode: 'navigate', path: '/s/k3J9xQ2aBc' };

  it('comes from the server when it answers', async () => {
    const { res, answer } = await serve({ ok: true, type: 'basic', status: 200 }, page);
    expect(answer).toBe(res);
  });

  it('opens without a connection, even one never visited', async () => {
    expect((await serve(null, page)).answer).toBe(SHELL);
  });

  it('opens while the server is down', async () => {
    const { answer } = await serve({ ok: false, type: 'basic', status: 502 }, page);
    expect(answer).toBe(SHELL);
  });
});

describe('the whistles', () => {
  /** Runs sw.js with every request already cached as a ten-byte audio file. */
  function start(script = source) {
    const listeners: Record<string, (e: unknown) => void> = {};
    const scope = {
      addEventListener: (type: string, fn: (e: unknown) => void) => (listeners[type] = fn),
      skipWaiting: () => {},
    };
    const addAll = vi.fn<(urls: string[]) => Promise<void>>(() => Promise.resolve());
    const add = vi.fn<(request: { url: string; cache: string }) => Promise<void>>(() =>
      Promise.resolve(),
    );
    const file = {
      headers: new Headers({ 'Content-Type': 'audio/mpeg' }),
      blob: () => Promise.resolve(new Blob(['0123456789'])),
    };
    const caches = {
      open: () => Promise.resolve({ add, addAll }),
      match: () => Promise.resolve(file),
    };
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
    // Node's refuses a relative address, which a worker resolves against its own.
    class FakeRequest {
      cache: string;
      constructor(
        public url: string,
        init: { cache: string },
      ) {
        this.cache = init.cache;
      }
    }
    const offline = () => Promise.reject(new Error('offline'));
    new Function('self', 'caches', 'fetch', 'Request', 'Response', script)(
      scope,
      caches,
      offline,
      FakeRequest,
      FakeResponse,
    );
    const get = async (range?: string) => {
      let answer: Promise<unknown> = Promise.resolve();
      listeners.fetch({
        request: {
          method: 'GET',
          cache: 'default',
          mode: 'no-cors',
          url: 'https://app.test/whistle1.mp3',
          // Not a Headers: jsdom's drops `range` as a header scripts may not set.
          headers: { get: () => range ?? null },
        },
        respondWith: (p: Promise<unknown>) => (answer = p),
      });
      return (await answer) as FakeResponse;
    };
    return { listeners, add, addAll, file, get };
  }

  it('are stored when the worker installs, with a fresh copy of the page', async () => {
    const { listeners, add, addAll } = start();
    let installed: Promise<unknown> = Promise.resolve();
    listeners.install({ waitUntil: (p: Promise<unknown>) => (installed = p) });
    await installed;
    expect(add).toHaveBeenCalledWith({ url: './', cache: 'reload' });
    expect(addAll.mock.calls[0][0]).toEqual(
      expect.arrayContaining(['whistle1.mp3', 'whistle2.mp3', 'whistle3.mp3']),
    );
  });

  // The first visit fetches them before the worker is in charge, so nothing else
  // would store them, and the stored page without them is a blank screen.
  it("are stored along with the build's scripts and styles", async () => {
    const assets = ['assets/index-abc.js', 'assets/index-def.css'];
    const { listeners, addAll } = start(
      source.replace('const ASSETS = [];', `const ASSETS = ${JSON.stringify(assets)};`),
    );
    let installed: Promise<unknown> = Promise.resolve();
    listeners.install({ waitUntil: (p: Promise<unknown>) => (installed = p) });
    await installed;
    expect(addAll.mock.calls[0][0]).toEqual(expect.arrayContaining(assets));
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
