import { number, object, literal, nullable, string } from '../../domain/decode.ts';
import { decodeUtcTimestamp, decodeUuid } from '../../domain/common.ts';
import type { RemoteFile } from '../../domain/remote.ts';
import {
  canonicalSession,
  decodeSession,
  SESSION_SCHEMA_VERSION,
  type WorkoutSession,
} from '../../domain/session.ts';
import type {
  KnownFile,
  OutboxEntry,
  OutboxIssue,
  SyncSnapshot,
  SyncStore,
} from '../../domain/sync.ts';
import { requestResult, type LocalDatabase } from './database.ts';

const META_KEY = 'repository';

const decodeOutboxEntry = object({
  sessionId: decodeUuid,
  issue: nullable(literal('conflict', 'rejected', 'removed')),
});
const decodeKnownFile = object({
  path: string(),
  sha: string(),
  status: literal('imported', 'conflict', 'malformed', 'unsupported'),
  sessionId: nullable(decodeUuid),
  confirmedAt: decodeUtcTimestamp,
});
const decodeMeta = object({
  key: literal(META_KEY),
  etag: nullable(string()),
  lastSyncAt: decodeUtcTimestamp,
  /** Newest workout schema this bookkeeping was made with. */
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
    const current = meta?.schemaVersion === SESSION_SCHEMA_VERSION;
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
    const known: KnownFile = { ...file, status: 'imported', sessionId, confirmedAt: at };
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
    const known = { ...file, sessionId: session.id, confirmedAt: at };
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
    const known: KnownFile = { ...file, status, sessionId: null, confirmedAt: at };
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
      ['outbox', 'remoteFiles', 'syncMeta'],
      'readwrite',
      async (store) => {
        for (const { path, status, sessionId } of result.removed) {
          await requestResult(store('remoteFiles').delete(path));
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
            schemaVersion: SESSION_SCHEMA_VERSION,
          }),
        );
      },
    );
  }
}
