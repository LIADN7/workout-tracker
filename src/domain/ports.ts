import type { ProgramRestoreOutcome } from './programRestore.ts';
import type { ProgramRevision } from './programRevision.ts';
import type { RevisionState } from './programLineage.ts';
import type { ActiveWorkout, WorkoutSession } from './session.ts';
import type { WorkoutPlan } from './workoutPlan.ts';

// Interfaces between the application and its storage. Implementations live in `src/data`.

export type StoredDraft = {
  workout: ActiveWorkout;
  revision: number;
  /** What the workout needs from its program. `null` for a draft stored before plans existed. */
  plan: WorkoutPlan | null;
};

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
  createDraft(workout: ActiveWorkout, plan: WorkoutPlan): Promise<StoredDraft>;
  /** Saves over the given revision and returns the new one. The plan of the draft is kept. */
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

export type ProgramSnapshot = {
  /** Every personal program revision on this device, with what is known about it. */
  revisions: RevisionState[];
  /** Records that failed validation. They are kept in storage and reported, never deleted. */
  unreadable: number;
};

/**
 * The program is not in the state the caller based its change on: another tab saved a revision, or
 * synchronization adopted one. The caller must reload instead of forking the program.
 */
export class StaleProgramError extends Error {
  constructor() {
    super('The stored program changed elsewhere.');
    this.name = 'StaleProgramError';
  }
}

/** Keeping device-only work that lost against the repository as new programs. */
export type KeepLocalWork = {
  programId: string;
  /** The revisions that are set aside. They must be exactly the program's conflicted work. */
  setAside: readonly string[];
  /** First revisions of the new programs, one per branch. */
  copies: readonly ProgramRevision[];
};

export interface ProgramStore {
  load(): Promise<ProgramSnapshot>;
  /**
   * Stores a revision and queues it for synchronization in one transaction. It must continue the
   * program's current head (or be revision 1 of a new program); otherwise `StaleProgramError`.
   * Repeating the call with the same revision changes nothing.
   */
  append(revision: ProgramRevision): Promise<void>;
  /**
   * Stores the copies as new programs and sets the conflicted revisions aside, atomically. Nothing
   * is deleted: the set-aside revisions stay readable. `StaleProgramError` if the conflicted work
   * is no longer what the caller saw.
   */
  keepLocalWork(request: KeepLocalWork): Promise<void>;
  /**
   * Adds revisions from a backup in one transaction, under the rules of `planProgramRestore`.
   * They wait for synchronization like any new revision; nothing is marked as confirmed.
   */
  restoreRevisions(revisions: readonly ProgramRevision[]): Promise<ProgramRestoreOutcome>;
}
