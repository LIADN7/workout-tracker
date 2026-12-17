import type { ActiveWorkout, WorkoutSession } from './session.ts';

// Interfaces between the application and its storage. Implementations live in `src/data`.

export type StoredDraft = { workout: ActiveWorkout; revision: number };

export type StoredSessions = {
  sessions: WorkoutSession[];
  /** Records that failed validation. They are kept in storage and reported, never deleted. */
  unreadable: number;
};

/**
 * The draft in storage is not the one the caller knows: another tab changed, completed or
 * discarded it. The caller must reload instead of overwriting.
 */
export class StaleDraftError extends Error {
  constructor() {
    super('The stored draft changed elsewhere.');
    this.name = 'StaleDraftError';
  }
}

/** A draft exists but cannot be validated. It stays in storage until explicitly discarded. */
export class UnreadableDraftError extends Error {
  constructor() {
    super('The stored draft is not readable.');
    this.name = 'UnreadableDraftError';
  }
}

/** What restoring workouts from a backup did. Nothing is ever replaced or deleted. */
export type RestoreOutcome = {
  /** Workouts that were not on this device. They are stored and wait for synchronization. */
  added: string[];
  /** Workouts that this device already holds with exactly the same content. */
  identical: number;
  /** Workouts whose id exists here with different content. The local version is kept. */
  conflicts: number;
};

export interface WorkoutStore {
  loadDraft(): Promise<StoredDraft | null>;
  /** Fails with `StaleDraftError` when another draft already exists. */
  createDraft(workout: ActiveWorkout): Promise<StoredDraft>;
  /** Saves over the given revision and returns the new one. */
  saveDraft(workout: ActiveWorkout, revision: number): Promise<number>;
  /**
   * Removes the draft of this workout, or with `null` a draft that cannot be read. Fails with
   * `StaleDraftError` when something else is stored.
   */
  discardDraft(workoutId: string | null): Promise<void>;
  /**
   * Atomically stores the session, queues it for synchronization and removes the given revision of
   * its draft. Fails with `StaleDraftError` when the stored draft has changed since. Repeating the
   * call with the same session id returns the session stored first and changes nothing.
   */
  completeDraft(session: WorkoutSession, revision: number): Promise<WorkoutSession>;
  listSessions(): Promise<StoredSessions>;
  /**
   * Adds completed workouts from a backup in one transaction. Unknown ones are stored and queued
   * for synchronization; existing ones are never changed, whatever the backup says.
   */
  restoreSessions(sessions: readonly WorkoutSession[]): Promise<RestoreOutcome>;
}

export interface PreferenceStore {
  read(key: string): Promise<unknown>;
  write(key: string, value: unknown): Promise<void>;
}
