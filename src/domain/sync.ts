import type { RemoteFile } from './remote.ts';
import type { WorkoutSession } from './session.ts';

/**
 * Why an unsynchronized workout is not simply waiting:
 * - `conflict`: the repository holds different content for the same workout.
 * - `rejected`: GitHub refused the file although none exists at its path.
 * - `removed`: the file was saved before but no longer exists in the repository.
 */
export type OutboxIssue = 'conflict' | 'rejected' | 'removed';

/** A workout that is not confirmed in the repository. Entries with an issue wait for the user. */
export type OutboxEntry = { sessionId: string; issue: OutboxIssue | null };

/** What is known about one file in the repository. `sha` pins the content that was examined. */
export type KnownFile = RemoteFile & {
  /** `imported`: the same workout exists locally. The others are reported and left untouched. */
  status: 'imported' | 'conflict' | 'malformed' | 'unsupported';
  sessionId: string | null;
  /** When this device last confirmed the file, as a UTC timestamp. */
  confirmedAt: string;
};

export type SyncSnapshot = {
  outbox: OutboxEntry[];
  files: KnownFile[];
  etag: string | null;
  lastSyncAt: string | null;
};

/** Local bookkeeping of synchronization. Every method is one atomic transaction. */
export interface SyncStore {
  load(): Promise<SyncSnapshot>;
  readSession(sessionId: string): Promise<WorkoutSession | null>;
  /** The repository holds exactly this workout: forget the outbox entry, remember the file. */
  confirm(sessionId: string, file: RemoteFile, at: string): Promise<void>;
  setIssue(sessionId: string, issue: OutboxIssue | null): Promise<void>;
  /**
   * Adds a workout from the repository. A local workout with the same id is never changed: equal
   * content confirms it, different content is recorded as a conflict.
   */
  importSession(
    session: WorkoutSession,
    file: RemoteFile,
    at: string,
  ): Promise<'added' | 'confirmed' | 'conflict'>;
  /** Remembers a file that cannot be used, so that it is reported but not downloaded again. */
  recordUnusable(file: RemoteFile, status: 'malformed' | 'unsupported', at: string): Promise<void>;
  /** Ends a complete pull. `removed` files are gone; their workouts stay and are flagged. */
  finishPull(result: { etag: string | null; at: string; removed: KnownFile[] }): Promise<void>;
}
