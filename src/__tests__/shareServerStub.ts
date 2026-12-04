import { afterEach, vi } from 'vitest';

/**
 * A share server that answers, for tests about the report's sharing bar (Share or
 * Copy link, and Copy): the bar is only shown when one is configured and reachable.
 * Every request gets an empty 404 — enough for the reachability check, which is all
 * these tests need. Undone after each test.
 */
export function stubShareServer() {
  vi.stubEnv('VITE_SHARE_API_URL', 'https://share.test');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 404 })));
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
