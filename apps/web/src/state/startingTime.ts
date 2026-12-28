import type { GameConfig } from '@scorekeeper/core';

/** "HH:MM" for the next quarter-hour strictly after `date` (10:55→11:00, 10:31→10:45, 11:00→11:15). */
export function suggestedStartingTime(date: Date = new Date()): string {
  const totalMinutes = date.getHours() * 60 + date.getMinutes();
  const nextQuarter = (Math.floor(totalMinutes / 15) * 15 + 15) % (24 * 60);
  const h = Math.floor(nextQuarter / 60);
  const m = nextQuarter % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** The instant a configured "HH:MM" falls on today, on this phone's clock; null if it isn't a time. */
function todayAt(time: string, nowMs: number): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return null;
  return new Date(nowMs).setHours(Number(match[1]), Number(match[2]), 0, 0);
}

/** Whole minutes from now until a configured "HH:MM" today, rounded up; null if not ahead. */
export function minutesUntil(time: string, nowMs: number): number | null {
  const ms = (todayAt(time, nowMs) ?? nowMs) - nowMs;
  return ms > 0 ? Math.ceil(ms / 60000) : null;
}

/** Whether a configured "HH:MM" starting time is still ahead of the current time (today). */
export function startingTimeIsFuture(time: string): boolean {
  return minutesUntil(time, Date.now()) !== null;
}

/** The kickoff instant `START_GAME` takes: undefined for a game with no scheduled start. */
export function startingAtMs({ enabled, time }: GameConfig['startingTime']): number | undefined {
  return enabled ? (todayAt(time, Date.now()) ?? undefined) : undefined;
}
