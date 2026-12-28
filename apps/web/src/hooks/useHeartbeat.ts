import { useEffect } from 'react';

/**
 * Calls `tick` every second while `running`. The interval is only what prompts a tick:
 * how much game time passes is the wall clock's answer (see TICK), because a browser
 * throttles or suspends timers in a hidden tab. So it also ticks at once, on starting
 * and whenever the page comes back into view, rather than up to a second after someone
 * is looking at it again.
 *
 * `tick` has to be stable: a new one starts the heartbeat again.
 */
export function useHeartbeat(running: boolean, tick: () => void): void {
  useEffect(() => {
    if (!running) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    tick();
    const id = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', tick);
    };
  }, [running, tick]);
}
