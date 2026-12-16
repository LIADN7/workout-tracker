/**
 * Rest timer as a pure state machine. A running timer stores the moment it ends rather than a
 * countdown, so throttled intervals, background tabs and page reloads cannot make it drift.
 */
export const TIMER_STEP_SECONDS = 15;
export const TIMER_MIN_SECONDS = 15;
export const TIMER_MAX_SECONDS = 15 * 60;
export const TIMER_PRESETS_SECONDS = [60, 90, 120, 180] as const;
export const DEFAULT_REST_SECONDS = 60;

/** `hold` counts down a timed exercise; it does not change the chosen rest duration. */
export type TimerPurpose = 'rest' | 'hold';

export type RestTimer = {
  /** Chosen rest duration; used by the next start and by reset. */
  restSeconds: number;
  purpose: TimerPurpose;
} & (
  | { status: 'idle' }
  | { status: 'running'; endsAt: number }
  | { status: 'paused'; remainingMs: number }
  | { status: 'finished'; endedAt: number }
);

export const createTimer = (restSeconds: number = DEFAULT_REST_SECONDS): RestTimer => ({
  restSeconds: clampDuration(restSeconds),
  purpose: 'rest',
  status: 'idle',
});

function clampDuration(seconds: number): number {
  if (!Number.isFinite(seconds)) return DEFAULT_REST_SECONDS;
  const stepped = Math.round(seconds / TIMER_STEP_SECONDS) * TIMER_STEP_SECONDS;
  return Math.min(TIMER_MAX_SECONDS, Math.max(TIMER_MIN_SECONDS, stepped));
}

export function remainingMs(timer: RestTimer, now: number): number {
  switch (timer.status) {
    case 'idle':
      return timer.restSeconds * 1000;
    case 'running':
      return Math.max(0, timer.endsAt - now);
    case 'paused':
      return timer.remainingMs;
    case 'finished':
      return 0;
  }
}

/** Whole seconds to display. Rounds up so that 0 appears only when the time is really over. */
export const remainingSeconds = (timer: RestTimer, now: number): number =>
  Math.ceil(remainingMs(timer, now) / 1000);

export const startRest = (timer: RestTimer, now: number): RestTimer => ({
  restSeconds: timer.restSeconds,
  purpose: 'rest',
  status: 'running',
  endsAt: now + timer.restSeconds * 1000,
});

/** Chooses a rest duration and returns to idle, ready to start. */
export const selectRest = (seconds: number): RestTimer => createTimer(seconds);

export const startHold = (timer: RestTimer, seconds: number, now: number): RestTimer => ({
  restSeconds: timer.restSeconds,
  purpose: 'hold',
  status: 'running',
  endsAt: now + seconds * 1000,
});

export function pause(timer: RestTimer, now: number): RestTimer {
  if (timer.status !== 'running') return timer;
  const { restSeconds, purpose } = timer;
  return { restSeconds, purpose, status: 'paused', remainingMs: remainingMs(timer, now) };
}

export function resume(timer: RestTimer, now: number): RestTimer {
  if (timer.status !== 'paused') return timer;
  const { restSeconds, purpose } = timer;
  return { restSeconds, purpose, status: 'running', endsAt: now + timer.remainingMs };
}

export const reset = (timer: RestTimer): RestTimer => createTimer(timer.restSeconds);

/** Whether a 15-second step is possible without ending the countdown or leaving the limits. */
export function canAdjust(timer: RestTimer, direction: 1 | -1, now: number): boolean {
  const next = remainingMs(timer, now) + direction * TIMER_STEP_SECONDS * 1000;
  if (timer.status === 'finished') return false;
  const minimum = timer.status === 'idle' ? TIMER_MIN_SECONDS * 1000 : 1;
  return next >= minimum && next <= TIMER_MAX_SECONDS * 1000;
}

/** While idle this changes the chosen duration; otherwise only the current countdown. */
export function adjust(timer: RestTimer, direction: 1 | -1, now: number): RestTimer {
  if (!canAdjust(timer, direction, now)) return timer;
  const deltaMs = direction * TIMER_STEP_SECONDS * 1000;
  switch (timer.status) {
    case 'idle':
      return createTimer(timer.restSeconds + direction * TIMER_STEP_SECONDS);
    case 'running':
      return { ...timer, endsAt: timer.endsAt + deltaMs };
    case 'paused':
      return { ...timer, remainingMs: timer.remainingMs + deltaMs };
    case 'finished':
      return timer;
  }
}

/** Moves the end of a running timer, to follow a correction of the device clock. */
export const shiftEnd = (timer: RestTimer, ms: number): RestTimer =>
  timer.status === 'running' ? { ...timer, endsAt: timer.endsAt + ms } : timer;

/** Moves a running timer to `finished` once its end has passed. */
export function tick(timer: RestTimer, now: number): RestTimer {
  if (timer.status !== 'running' || now < timer.endsAt) return timer;
  const { restSeconds, purpose, endsAt } = timer;
  return { restSeconds, purpose, status: 'finished', endedAt: endsAt };
}

/**
 * Restores persisted state. Anything unexpected, or a rest that ended longer ago than any rest
 * lasts, falls back to a fresh timer.
 */
export function restoreTimer(value: unknown, now: number): RestTimer {
  if (typeof value !== 'object' || value === null) return createTimer();
  const raw = value as Record<string, unknown>;
  const fresh = createTimer(typeof raw['restSeconds'] === 'number' ? raw['restSeconds'] : NaN);
  const purpose: TimerPurpose = raw['purpose'] === 'hold' ? 'hold' : 'rest';
  const inRange = (candidate: unknown): candidate is number =>
    typeof candidate === 'number' &&
    Number.isFinite(candidate) &&
    candidate <= TIMER_MAX_SECONDS * 1000;

  if (raw['status'] === 'running' && typeof raw['endsAt'] === 'number') {
    if (!inRange(Math.abs(raw['endsAt'] - now))) return fresh;
    return tick({ ...fresh, purpose, status: 'running', endsAt: raw['endsAt'] }, now);
  }
  if (raw['status'] === 'paused' && inRange(raw['remainingMs']) && raw['remainingMs'] > 0) {
    return { ...fresh, purpose, status: 'paused', remainingMs: raw['remainingMs'] };
  }
  return fresh;
}
