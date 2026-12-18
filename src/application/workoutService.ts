import { completeWorkout, startWorkout } from '../domain/activeWorkout.ts';
import type { ExerciseCatalog } from '../domain/exercise.ts';
import { createId } from '../domain/identity.ts';
import { lastWeights } from '../domain/performance.ts';
import { StaleDraftError, UnreadableDraftError, type WorkoutStore } from '../domain/ports.ts';
import { findDay } from '../domain/program.ts';
import type { ActiveWorkout, WorkoutSession } from '../domain/session.ts';
import { planOf, type WorkoutPlan } from '../domain/workoutPlan.ts';
import type { HistoryService } from './historyService.ts';
import { Observable } from './observable.ts';
import type { ActiveProgram } from './programService.ts';

/**
 * Whether the workout on screen is stored on this device. `saved` is set only after the storage
 * transaction has committed, never when a change is merely shown.
 */
export type SaveStatus = 'saved' | 'saving' | 'failed';

export type WorkoutState =
  | { status: 'loading' }
  /** Local storage could not be opened, so a workout could not be kept safely. */
  | { status: 'unavailable' }
  | { status: 'none' }
  /** A stored draft exists but cannot be read by this version of the app. */
  | { status: 'unreadable' }
  | {
      status: 'active';
      workout: ActiveWorkout;
      /**
       * What the workout needs from its program, copied when it started. The running workout never
       * looks at the current program, which may be edited or switched at any time.
       */
      plan: WorkoutPlan | null;
      save: SaveStatus;
    };

type Dependencies = {
  store: WorkoutStore;
  history: HistoryService;
  catalog: ExerciseCatalog;
  /** Recognises the plan of a draft stored before plans existed, if its program is known. */
  legacyPlan: (workout: ActiveWorkout) => WorkoutPlan | null;
  now: () => number;
  timeZone: () => string;
  /** Asks the browser to keep local data once there is something worth keeping. */
  protectStorage: () => void;
  /** Called after a completed workout is stored safely. */
  onCompleted: (sessionId: string) => void;
};

/**
 * Owns the in-progress workout. Changes are visible immediately and saved right away in the
 * background; saves run one at a time and always write the latest state. The state says whether
 * the latest change is stored yet, and finishing waits for every save.
 */
export class WorkoutService {
  readonly state = new Observable<WorkoutState>({ status: 'loading' });
  #revision = 0;
  #saved: ActiveWorkout | null = null;
  #saving: Promise<void> | null = null;
  #finishing: Promise<WorkoutSession> | null = null;

  constructor(private readonly deps: Dependencies) {}

  async load(): Promise<void> {
    this.#adopt(await this.#read());
  }

  /** Picks up changes made in another tab. Anything that happens in this one takes precedence. */
  async refresh(): Promise<void> {
    const before = this.state.get();
    const active = before.status === 'active' ? before.workout : null;
    if (active !== null && active !== this.#saved) return;

    const stored = await this.#read();
    // A change made while reading is newer than what was read.
    if (this.state.get() !== before || this.#saving || this.#finishing) return;
    // One failed read says nothing about a workout that is safely stored and on screen.
    if (active !== null && stored.state.status === 'unavailable') return;
    this.#adopt(stored);
  }

  /**
   * Starts a workout of the given day of the program the user is looking at. An existing workout
   * is never replaced; it is shown instead.
   */
  async start(selection: ActiveProgram, dayId: string): Promise<void> {
    if (this.state.get().status !== 'none') return;
    const { store, history, catalog, now, timeZone } = this.deps;
    const { program } = selection;
    const day = findDay(program, dayId);
    if (!day) throw new Error(`Unknown workout day "${dayId}".`);
    const workout = startWorkout({
      id: createId(),
      program,
      day,
      catalog,
      now: now(),
      timeZone: timeZone(),
      suggestedWeights: lastWeights(history.sessions),
    });
    try {
      const draft = await store.createDraft(workout, planOf(day, selection.revisionId));
      this.#revision = draft.revision;
      this.#saved = draft.workout;
      this.state.set({ status: 'active', workout: draft.workout, plan: draft.plan, save: 'saved' });
      this.deps.protectStorage();
    } catch (error) {
      if (!(error instanceof StaleDraftError)) throw error;
      await this.load();
    }
  }

  update(change: (workout: ActiveWorkout) => ActiveWorkout): void {
    const state = this.state.get();
    if (state.status !== 'active' || this.#finishing) return;
    const workout = change(state.workout);
    if (workout === state.workout) return;
    this.state.set({ ...state, workout, save: 'saving' });
    void this.#save();
  }

  /**
   * Waits until every change made so far is stored, retrying a save that failed. Returns false if
   * something on screen is still not stored, so the caller can stay where the user can see it.
   */
  async flush(): Promise<boolean> {
    await this.#save();
    const state = this.state.get();
    return state.status !== 'active' || state.save === 'saved';
  }

  /**
   * True while something shown on screen could still be lost by closing the page. Finishing needs
   * no extra care: it starts only after every save, and an interrupted finish leaves the stored
   * workout active.
   */
  hasUnsavedChanges(): boolean {
    const state = this.state.get();
    return state.status === 'active' && state.save !== 'saved';
  }

  /**
   * Completes the workout and returns the stored session. Repeated calls while one is running
   * share its result, and the store rejects a second record for the same id.
   */
  finish(): Promise<WorkoutSession> {
    this.#finishing ??= this.#complete().finally(() => {
      this.#finishing = null;
    });
    return this.#finishing;
  }

  /** Deletes the workout on screen, or a draft that cannot be read; never any other one. */
  async discard(): Promise<void> {
    await this.#saving;
    const state = this.state.get();
    try {
      await this.deps.store.discardDraft(state.status === 'active' ? state.workout.id : null);
      this.#saved = null;
      this.state.set({ status: 'none' });
    } catch (error) {
      if (error instanceof StaleDraftError) await this.#adoptStoredState();
      throw error;
    }
  }

  async #complete(): Promise<WorkoutSession> {
    await this.#saving;
    const state = this.state.get();
    if (state.status !== 'active') throw new StaleDraftError();
    try {
      const session = await this.deps.store.completeDraft(
        completeWorkout(state.workout, this.deps.now()),
        this.#revision,
      );
      this.#saved = null;
      this.state.set({ status: 'none' });
      this.deps.history.add(session);
      this.deps.onCompleted(session.id);
      return session;
    } catch (error) {
      if (error instanceof StaleDraftError) await this.#adoptStoredState();
      throw error;
    }
  }

  #save(): Promise<void> {
    this.#saving ??= this.#saveLatest().finally(() => {
      this.#saving = null;
    });
    return this.#saving;
  }

  /** Stores the latest workout, again and again while changes keep arriving during a save. */
  async #saveLatest(): Promise<void> {
    for (;;) {
      const state = this.state.get();
      if (state.status !== 'active') return;
      if (state.workout === this.#saved) {
        this.#setSave('saved');
        return;
      }
      try {
        this.#revision = await this.deps.store.saveDraft(state.workout, this.#revision);
        this.#saved = state.workout;
      } catch (error) {
        if (error instanceof StaleDraftError) await this.#adoptStoredState();
        else this.#setSave('failed');
        return;
      }
    }
  }

  async #read(): Promise<{ state: WorkoutState; revision: number }> {
    try {
      const draft = await this.deps.store.loadDraft();
      if (!draft) return { state: { status: 'none' }, revision: 0 };
      const { workout, revision } = draft;
      const plan = draft.plan ?? this.deps.legacyPlan(workout);
      return { state: { status: 'active', workout, plan, save: 'saved' }, revision };
    } catch (error) {
      const status = error instanceof UnreadableDraftError ? 'unreadable' : 'unavailable';
      return { state: { status }, revision: 0 };
    }
  }

  #adopt({ state, revision }: { state: WorkoutState; revision: number }): void {
    this.#revision = revision;
    this.#saved = state.status === 'active' ? state.workout : null;
    this.state.set(state);
  }

  /** Another tab changed, completed or discarded the workout: show what is really stored. */
  async #adoptStoredState(): Promise<void> {
    await Promise.all([this.load(), this.deps.history.reload()]);
  }

  #setSave(save: SaveStatus): void {
    const state = this.state.get();
    if (state.status === 'active' && state.save !== save) this.state.set({ ...state, save });
  }
}
