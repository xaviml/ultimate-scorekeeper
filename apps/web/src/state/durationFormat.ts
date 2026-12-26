/**
 * A duration as "25s" / "1m 30s" — minutes only once there are any. This is a
 * length of time that has finished, not a clock that is running, which is why
 * it isn't `formatClock`'s zero-padded mm:ss: "01:30" reads as a moment in the
 * game, "1m 30s" reads as how long something took.
 */
export function formatSeconds(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

/** A running clock, `mm:ss`. */
export function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
