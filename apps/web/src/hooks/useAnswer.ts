import { useCallback, useEffect, useState } from 'react';
import type { Answer } from '../state/tournamentsApi';

/**
 * What our server answers to `ask`, undefined until it does. It asks again each time the
 * page becomes `active`, showing the last answer meanwhile. `onExpired` hears that the
 * session is no longer valid. `ask` and `onExpired` have to be stable.
 */
export function useAnswer<T>(ask: () => Promise<Answer<T>>, onExpired: () => void, active = true) {
  const [answer, setAnswer] = useState<Answer<T>>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) return;
    let current = true;
    void ask().then((next) => {
      if (!current) return;
      setAnswer(next);
      if (!next.ok && next.status === 401) onExpired();
    });
    return () => {
      current = false;
    };
  }, [ask, onExpired, active, attempt]);

  const retry = useCallback(() => {
    setAnswer(undefined);
    setAttempt((n) => n + 1);
  }, []);

  return { answer, setAnswer, retry };
}
