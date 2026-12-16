import type { PreferenceStore } from '../domain/ports.ts';
import {
  adjust,
  canAdjust,
  createTimer,
  pause,
  remainingSeconds,
  reset,
  restoreTimer,
  resume,
  selectRest,
  startHold,
  startRest,
  tick,
  type RestTimer,
} from '../domain/restTimer.ts';
import type { Chime } from '../platform/chime.ts';
import { Observable } from './observable.ts';

const TIMER_KEY = 'restTimer';
const MUTED_KEY = 'timerMuted';
const TICK_MS = 250;
/** A timer noticed much later than it ended (locked phone, suspended tab) finishes silently. */
const SOUND_GRACE_MS = 5000;

export type TimerView = {
  timer: RestTimer;
  remainingSeconds: number;
  canIncrease: boolean;
  canDecrease: boolean;
  muted: boolean;
};

type Dependencies = { preferences: PreferenceStore; chime: Chime; now: () => number };

export class RestTimerService {
  readonly state: Observable<TimerView>;
  #interval: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly deps: Dependencies) {
    this.state = new Observable(this.#view(createTimer(), false));
  }

  async load(): Promise<void> {
    const { preferences, now } = this.deps;
    const [timer, muted] = await Promise.all([
      preferences.read(TIMER_KEY).catch(() => undefined),
      preferences.read(MUTED_KEY).catch(() => undefined),
    ]);
    this.#show(restoreTimer(timer, now()), muted === true);
  }

  start(): void {
    this.deps.chime.unlock();
    this.#apply((timer, now) =>
      timer.status === 'paused' ? resume(timer, now) : startRest(timer, now),
    );
  }

  startHold(seconds: number): void {
    this.deps.chime.unlock();
    this.#apply((timer, now) => startHold(timer, seconds, now));
  }

  /** Chooses a preset and starts it right away: one tap between sets. */
  startPreset(seconds: number): void {
    this.deps.chime.unlock();
    this.#apply((_timer, now) => startRest(selectRest(seconds), now));
  }

  pause(): void {
    this.#apply(pause);
  }

  reset(): void {
    this.#apply(reset);
  }

  adjust(direction: 1 | -1): void {
    this.#apply((timer, now) => adjust(timer, direction, now));
  }

  toggleMuted(): void {
    const { timer, muted } = this.state.get();
    this.deps.chime.unlock();
    this.#show(timer, !muted);
    this.#persist(MUTED_KEY, !muted);
  }

  /** Re-evaluates the clock; also called when the page becomes visible again. */
  readonly tick = (): void => {
    const { timer, muted } = this.state.get();
    const now = this.deps.now();
    const next = tick(timer, now);
    if (next.status === 'finished' && timer.status !== 'finished') {
      if (!muted && now - next.endedAt <= SOUND_GRACE_MS) this.deps.chime.play();
      this.#persist(TIMER_KEY, next);
    }
    this.#show(next, muted);
  };

  #apply(change: (timer: RestTimer, now: number) => RestTimer): void {
    const { timer, muted } = this.state.get();
    const next = change(timer, this.deps.now());
    if (next === timer) return;
    this.#show(next, muted);
    this.#persist(TIMER_KEY, next);
  }

  #view(timer: RestTimer, muted: boolean): TimerView {
    const now = this.deps.now();
    return {
      timer,
      remainingSeconds: remainingSeconds(timer, now),
      canIncrease: canAdjust(timer, 1, now),
      canDecrease: canAdjust(timer, -1, now),
      muted,
    };
  }

  #show(timer: RestTimer, muted: boolean): void {
    const next = this.#view(timer, muted);
    const current = this.state.get();
    const keys = Object.keys(next) as (keyof TimerView)[];
    if (keys.some((key) => next[key] !== current[key])) this.state.set(next);

    if (timer.status === 'running') {
      this.#interval ??= setInterval(this.tick, TICK_MS);
    } else if (this.#interval !== null) {
      clearInterval(this.#interval);
      this.#interval = null;
    }
  }

  /** The timer is a convenience: failing to remember it must never disturb the workout. */
  #persist(key: string, value: unknown): void {
    void this.deps.preferences.write(key, value).catch(() => undefined);
  }
}
