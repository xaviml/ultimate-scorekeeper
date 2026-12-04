import { useCallback, useEffect, useState } from 'react';
import { pingShareServer } from '../state/shareApi';
import { useOnline } from './useOnline';

/** How often an unreachable server is asked again, while something wants it. */
const RETRY_MS = 15_000;

/**
 * Whether the share server answers right now — the test the report's Share / Copy
 * link buttons are shown on.
 *
 * `navigator.onLine` is not enough on its own: it only means "a network is up", and
 * it stays true in airplane mode on a laptop whose virtual interfaces (Docker, a VPN)
 * are still up, and on a phone back on a wifi with no internet behind it. So when it
 * says online, the server is asked: on mount, whenever the connection or the page's
 * visibility changes, and every RETRY_MS while it does not answer. Any answer counts,
 * a 404 included — it is the network being tested, not the server's data. When the
 * browser says offline it is believed at once, with no request.
 *
 * `enabled` false (a game still being played, no server configured) asks nothing.
 * `recheck` asks again now — for a request that just failed, which may be the first
 * sign the connection is gone while the browser still says online.
 */
export function useShareServer(enabled: boolean): { reachable: boolean; recheck: () => void } {
  const online = useOnline();
  const [reachable, setReachable] = useState(false);
  const [asked, setAsked] = useState(0);
  const recheck = useCallback(() => setAsked((n) => n + 1), []);

  useEffect(() => {
    if (!enabled || !online) {
      setReachable(false);
      return;
    }
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(timer);
      void pingShareServer().then((ok) => {
        if (!alive) return;
        setReachable(ok);
        if (!ok) timer = setTimeout(check, RETRY_MS);
      });
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    check();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, online, asked]);

  return { reachable: enabled && online && reachable, recheck };
}
