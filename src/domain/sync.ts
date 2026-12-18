import type { ProgramSnapshot } from './ports.ts';
import type { RevisionIssue } from './programLineage.ts';
import { PROGRAM_REVISION_SCHEMA_VERSION, type ProgramRevision } from './programRevision.ts';
import type { RemoteFile } from './remote.ts';
import { SESSION_SCHEMA_VERSION, type WorkoutSession } from './session.ts';

/**
 * Version of everything the bookkeeping depends on: the workout and the program revision formats.
 * When it changes, files that were too new before are examined again and the next listing is
 * complete, because an app update may understand more of the repository.
 */
export const SYNC_FORMATS_VERSION = SESSION_SCHEMA_VERSION * 100 + PROGRAM_REVISION_SCHEMA_VERSION;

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
  /** `imported`: the same workout or revision exists locally. The others are reported and left untouched. */
  status: 'imported' | 'conflict' | 'malformed' | 'unsupported';
  /** The workout in a file below `sessions/`; `null` for everything else. */
  sessionId: string | null;
  /** The program revision in a file below `programs/`; `null` for everything else. */
  revisionId: string | null;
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

  // Personal program revisions. Same rules: add only, one transaction per call.

  loadPrograms(): Promise<ProgramSnapshot>;
  /** The repository holds exactly this revision: remember the file and clear its issue. */
  confirmRevision(revisionId: string, file: RemoteFile, at: string): Promise<void>;
  setRevisionIssue(revisionId: string, issue: RevisionIssue | null): Promise<void>;
  /**
   * Adds a revision from the repository, filed under its own id. A local revision is never
   * changed: the same revision with equal content is confirmed, different content under the same
   * id is a conflict. Another revision with the same number is not a conflict here; the lineage
   * decides which of the two is the program.
   */
  importRevision(
    revision: ProgramRevision,
    file: RemoteFile,
    at: string,
  ): Promise<'added' | 'confirmed' | 'conflict'>;
}
