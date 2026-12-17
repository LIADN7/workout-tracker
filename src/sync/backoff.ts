const STEPS_SECONDS = [5, 15, 45, 120, 300] as const;

/** Waiting time before retry number `failures` (from 1), with ±20% jitter. */
export function backoffMs(failures: number, random: () => number = Math.random): number {
  const index = Math.min(Math.max(failures, 1), STEPS_SECONDS.length) - 1;
  const seconds = STEPS_SECONDS[index] ?? STEPS_SECONDS[0];
  return Math.round(seconds * 1000 * (0.8 + random() * 0.4));
}
