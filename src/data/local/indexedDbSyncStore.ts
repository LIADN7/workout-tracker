import { number, object, literal, nullable, string, isRecord } from '../../domain/decode.ts';
import { decodeUtcTimestamp, decodeUuid } from '../../domain/common.ts';
import type { ProgramSnapshot } from '../../domain/ports.ts';
import type { RevisionIssue } from '../../domain/programLineage.ts';
import {
  canonicalRevision,
  decodeProgramRevision,
  revisionPath,
  type ProgramRevision,
} from '../../domain/programRevision.ts';
import type { RemoteFile } from '../../domain/remote.ts';
import { canonicalSession, decodeSession, type WorkoutSession } from '../../domain/session.ts';
import {
  SYNC_FORMATS_VERSION,
  type KnownFile,
  type OutboxEntry,
  type OutboxIssue,
  type SyncSnapshot,
  type SyncStore,
} from '../../domain/sync.ts';
import { requestResult, type LocalDatabase } from './database.ts';
import { IndexedDbProgramStore } from './indexedDbProgramStore.ts';

const META_KEY = 'repository';

const decodeOutboxEntry = object({
  sessionId: decodeUuid,
  issue: nullable(literal('conflict', 'rejected', 'removed')),
});
const decodeKnownFileRecord = object({
  path: string(),
  sha: string(),
  status: literal('imported', 'conflict', 'malformed', 'unsupported'),
  sessionId: nullable(decodeUuid),
  revisionId: nullable(decodeUuid),
  confirmedAt: decodeUtcTimestamp,
});
/** Records written before program revisions existed have no `revisionId`: they are workouts. */
const decodeKnownFile = (value: unknown): KnownFile =>
  decodeKnownFileRecord(
    isRecord(value) && !Object.hasOwn(value, 'revisionId') ? { ...value, revisionId: null } : value,
  );
const decodeMeta = object({
  key: literal(META_KEY),
  etag: nullable(string()),
  lastSyncAt: decodeUtcTimestamp,
  /** Version of the workout and program formats this bookkeeping was made with. */
  schemaVersion: number({ min: 1, max: 100000, integer: true }),
});

/** Bookkeeping can be rebuilt from the repository, so unreadable records are simply ignored. */
function readable<T>(records: unknown[], decode: (value: unknown) => T): T[] {
  return records.flatMap((record) => {
    try {
      return [decode(record)];
    } catch {
      return [];
    }
  });
}

/** Stored workouts are compared by content; an unreadable one never counts as equal. */
function hasSameContent(stored: unknown, session: WorkoutSession): boolean {
  try {
    return canonicalSession(decodeSession(stored)) === canonicalSession(session);
  } catch {
    return false;
  }
}

export class IndexedDbSyncStore implements SyncStore {
  constructor(private readonly database: LocalDatabase) {}

  async load(): Promise<SyncSnapshot> {
    const [sessionIds, outboxRecords, fileRecords, metas] = await this.database.transaction(
      ['sessions', 'outbox', 'remoteFiles', 'syncMeta'],
      'readonly',
      (store) =>
        Promise.all([
          requestResult(store('sessions').getAllKeys()),
          requestResult<unknown[]>(store('outbox').getAll()),
          requestResult<unknown[]>(store('remoteFiles').getAll()),
          requestResult<unknown[]>(store('syncMeta').getAll()),
        ]),
    );
    const outbox = readable(outboxRecords, decodeOutboxEntry);
    const files = readable(fileRecords, decodeKnownFile);
    // A workout counts as synchronized only with proof. Without any bookkeeping (completed before
    // synchronization existed, or a damaged record) it is pending, never silently "done".
    const accounted = new Set([
      ...outbox.map((entry) => entry.sessionId),
      ...files.filter((file) => file.status === 'imported').map((file) => file.sessionId),
    ]);
    for (const id of sessionIds) {
      if (typeof id === 'string' && !accounted.has(id)) outbox.push({ sessionId: id, issue: null });
    }
    const meta = readable(metas, decodeMeta)[0];
    // After an app update, files that were too new before may be readable: examine them again.
    const current = meta?.schemaVersion === SYNC_FORMATS_VERSION;
    return {
      outbox,
      files: files.filter((file) => current || file.status !== 'unsupported'),
      etag: current ? meta.etag : null,
      lastSyncAt: meta?.lastSyncAt ?? null,
    };
  }

  async readSession(sessionId: string): Promise<WorkoutSession | null> {
    const record = await this.database.transaction(['sessions'], 'readonly', (store) =>
      requestResult<unknown>(store('sessions').get(sessionId)),
    );
    try {
      return decodeSession(record);
    } catch {
      return null;
    }
  }

  async confirm(sessionId: string, file: RemoteFile, at: string): Promise<void> {
    const known: KnownFile = {
      ...file,
      status: 'imported',
      sessionId,
      revisionId: null,
      confirmedAt: at,
    };
    await this.database.transaction(['outbox', 'remoteFiles'], 'readwrite', async (store) => {
      await requestResult(store('outbox').delete(sessionId));
      await requestResult(store('remoteFiles').put(known));
    });
  }

  async setIssue(sessionId: string, issue: OutboxIssue | null): Promise<void> {
    const entry: OutboxEntry = { sessionId, issue };
    await this.database.transaction(['outbox'], 'readwrite', (store) =>
      requestResult(store('outbox').put(entry)),
    );
  }

  importSession(
    session: WorkoutSession,
    file: RemoteFile,
    at: string,
  ): Promise<'added' | 'confirmed' | 'conflict'> {
    const known = { ...file, sessionId: session.id, revisionId: null, confirmedAt: at };
    return this.database.transaction(
      ['sessions', 'outbox', 'remoteFiles'],
      'readwrite',
      async (store) => {
        const stored = await requestResult<unknown>(store('sessions').get(session.id));
        if (stored !== undefined && !hasSameContent(stored, session)) {
          const entry: OutboxEntry = { sessionId: session.id, issue: 'conflict' };
          await requestResult(store('outbox').put(entry));
          await requestResult(store('remoteFiles').put({ ...known, status: 'conflict' }));
          return 'conflict';
        }
        if (stored === undefined) await requestResult(store('sessions').add(session));
        await requestResult(store('outbox').delete(session.id));
        await requestResult(store('remoteFiles').put({ ...known, status: 'imported' }));
        return stored === undefined ? 'added' : 'confirmed';
      },
    );
  }

  async recordUnusable(
    file: RemoteFile,
    status: 'malformed' | 'unsupported',
    at: string,
  ): Promise<void> {
    const known: KnownFile = {
      ...file,
      status,
      sessionId: null,
      revisionId: null,
      confirmedAt: at,
    };
    await this.database.transaction(['remoteFiles'], 'readwrite', (store) =>
      requestResult(store('remoteFiles').put(known)),
    );
  }

  async finishPull(result: {
    etag: string | null;
    at: string;
    removed: KnownFile[];
  }): Promise<void> {
    await this.database.transaction(
      ['outbox', 'remoteFiles', 'syncMeta', 'programSync'],
      'readwrite',
      async (store) => {
        for (const { path, status, sessionId, revisionId } of result.removed) {
          await requestResult(store('remoteFiles').delete(path));
          if (revisionId !== null) {
            // The revision stays on the device and waits for the user to upload it again.
            const sync = await requestResult<unknown>(store('programSync').get(revisionId));
            if (isRecord(sync)) {
              await requestResult(store('programSync').put({ ...sync, issue: 'removed' }));
            }
            continue;
          }
          if (sessionId === null) continue;
          // With the conflicting file gone, the local workout simply waits for its first upload.
          const entry: OutboxEntry = {
            sessionId,
            issue: status === 'conflict' ? null : 'removed',
          };
          await requestResult(store('outbox').put(entry));
        }
        await requestResult(
          store('syncMeta').put({
            key: META_KEY,
            etag: result.etag,
            lastSyncAt: result.at,
            schemaVersion: SYNC_FORMATS_VERSION,
          }),
        );
      },
    );
  }

  // Personal program revisions ------------------------------------------------------------------

  loadPrograms(): Promise<ProgramSnapshot> {
    return new IndexedDbProgramStore(this.database).load();
  }

  async confirmRevision(revisionId: string, file: RemoteFile, at: string): Promise<void> {
    await this.database.transaction(['programSync', 'remoteFiles'], 'readwrite', async (store) => {
      await this.#confirm(store, revisionId, file, at);
    });
  }

  async setRevisionIssue(revisionId: string, issue: RevisionIssue | null): Promise<void> {
    await this.database.transaction(['programSync'], 'readwrite', async (store) => {
      const sync = await requestResult<unknown>(store('programSync').get(revisionId));
      // Without bookkeeping there is no revision on this device that could have an issue.
      if (isRecord(sync)) await requestResult(store('programSync').put({ ...sync, issue }));
    });
  }

  importRevision(
    revision: ProgramRevision,
    file: RemoteFile,
    at: string,
  ): Promise<'added' | 'confirmed' | 'conflict'> {
    const valid = decodeProgramRevision(revision);
    return this.database.transaction(
      ['programRevisions', 'programSync', 'remoteFiles'],
      'readwrite',
      async (store) => {
        // The file must lie where its own content says; the caller checks, this keeps it true.
        if (revisionPath(valid) !== file.path) throw new Error('The file is not where it belongs.');
        const stored = await requestResult<unknown>(
          store('programRevisions').get(valid.revisionId),
        );
        if (stored !== undefined) {
          if (!hasSameRevision(stored, valid)) {
            const known: KnownFile = {
              ...file,
              status: 'conflict',
              sessionId: null,
              revisionId: valid.revisionId,
              confirmedAt: at,
            };
            await requestResult(store('remoteFiles').put(known));
            return 'conflict';
          }
          await this.#confirm(store, valid.revisionId, file, at);
          return 'confirmed';
        }
        await requestResult(
          store('programRevisions').add({
            revisionId: valid.revisionId,
            programId: valid.programId,
            revision: valid.revision,
            envelope: valid,
          }),
        );
        await requestResult(
          store('programSync').put({
            revisionId: valid.revisionId,
            programId: valid.programId,
            issue: null,
            forkedTo: null,
          }),
        );
        await this.#confirm(store, valid.revisionId, file, at);
        return 'added';
      },
    );
  }

  async #confirm(
    store: (name: 'programSync' | 'remoteFiles' | 'programRevisions') => IDBObjectStore,
    revisionId: string,
    file: RemoteFile,
    at: string,
  ): Promise<void> {
    const known: KnownFile = {
      ...file,
      status: 'imported',
      sessionId: null,
      revisionId,
      confirmedAt: at,
    };
    await requestResult(store('remoteFiles').put(known));
    const sync = await requestResult<unknown>(store('programSync').get(revisionId));
    if (isRecord(sync) && sync['issue'] !== null) {
      await requestResult(store('programSync').put({ ...sync, issue: null }));
    }
  }
}

/** Stored revisions are compared by content; an unreadable one never counts as equal. */
function hasSameRevision(stored: unknown, revision: ProgramRevision): boolean {
  try {
    return (
      isRecord(stored) &&
      canonicalRevision(decodeProgramRevision(stored['envelope'])) === canonicalRevision(revision)
    );
  } catch {
    return false;
  }
}
