import { useEffect, useState } from 'react';
import type { GameConfig } from '@scorekeeper/core';
import { minutesUntil, startingTimeIsFuture } from '../state/startingTime';

export interface StartingTimeStatus {
  /** False while a scheduled start is not ahead of now, which holds the game back. */
  ready: boolean;
  /** Minutes left until a scheduled start; null without one, or once it has passed. */
  minutesToStart: number | null;
}

/**
 * Where a scheduled start stands against the clock. It belongs to the screen that starts
 * the game rather than to the field, since its Start button depends on the answer.
 */
export function useStartingTime({ enabled, time }: GameConfig['startingTime']): StartingTimeStatus {
  // "Now", for the countdown. It only needs to move while a start time is set, and
  // half a minute is fine-grained enough for a figure in minutes.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [enabled, time]);
  return {
    ready: !enabled || startingTimeIsFuture(time),
    minutesToStart: enabled ? minutesUntil(time, nowMs) : null,
  };
}
