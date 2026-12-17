import { isRecord } from '../../domain/decode.ts';
import {
  StaleDraftError,
  UnreadableDraftError,
  type RestoreOutcome,
  type StoredDraft,
  type StoredSessions,
  type WorkoutStore,
} from '../../domain/ports.ts';
import {
  canonicalSession,
  decodeActiveWorkout,
  decodeSession,
  newestFirst,
  type ActiveWorkout,
  type WorkoutSession,
} from '../../domain/session.ts';
import type { OutboxEntry } from '../../domain/sync.ts';
import { requestResult, type LocalDatabase, type StoreName } from './database.ts';

const ACTIVE_SLOT = 'active';

type DraftRecord = { slot: string; revision: number; workout: ActiveWorkout };

/** Reads only the identity of a stored draft; the workout itself may be unreadable. */
function identify(record: unknown): { id: unknown; revision: unknown } | null {
  if (!isRecord(record)) return null;
  const workout = record['workout'];
  return { id: isRecord(workout) ? workout['id'] : undefined, revision: record['revision'] };
}

function decodeDraft(record: unknown): StoredDraft {
  const revision = identify(record)?.revision;
  try {
    if (!isRecord(record) || typeof revision !== 'number') throw new UnreadableDraftError();
    return { workout: decodeActiveWorkout(record['workout']), revision };
  } catch {
    throw new UnreadableDraftError();
  }
}

/** Whether `record` is the draft that the user agreed to delete. */
function isDiscardable(record: unknown, workoutId: string | null): boolean {
  if (workoutId !== null) return identify(record)?.id === workoutId;
  if (record === undefined) return false;
  try {
    decodeDraft(record);
    return false;
  } catch {
    return true;
  }
}

export class IndexedDbWorkoutStore implements WorkoutStore {
  constructor(private readonly database: LocalDatabase) {}

  async loadDraft(): Promise<StoredDraft | null> {
    const record = await this.database.transaction(['drafts'], 'readonly', (store) =>
      requestResult<unknown>(store('drafts').get(ACTIVE_SLOT)),
    );
    return record === undefined ? null : decodeDraft(record);
  }

  createDraft(workout: ActiveWorkout): Promise<StoredDraft> {
    return this.database.transaction(['drafts'], 'readwrite', async (store) => {
      const existing = await requestResult<unknown>(store('drafts').get(ACTIVE_SLOT));
      if (existing !== undefined) throw new StaleDraftError();
      const record: DraftRecord = { slot: ACTIVE_SLOT, revision: 1, workout };
      await requestResult(store('drafts').add(record));
      return { workout, revision: record.revision };
    });
  }

  saveDraft(workout: ActiveWorkout, revision: number): Promise<number> {
    return this.database.transaction(['drafts'], 'readwrite', async (store) => {
      const current = identify(await requestResult<unknown>(store('drafts').get(ACTIVE_SLOT)));
      if (current?.id !== workout.id || current.revision !== revision) throw new StaleDraftError();
      const record: DraftRecord = { slot: ACTIVE_SLOT, revision: revision + 1, workout };
      await requestResult(store('drafts').put(record));
      return record.revision;
    });
  }

  async discardDraft(workoutId: string | null): Promise<void> {
    await this.database.transaction(['drafts'], 'readwrite', async (store) => {
      const record = await requestResult<unknown>(store('drafts').get(ACTIVE_SLOT));
      if (!isDiscardable(record, workoutId)) throw new StaleDraftError();
      await requestResult(store('drafts').delete(ACTIVE_SLOT));
    });
  }

  completeDraft(session: WorkoutSession, revision: number): Promise<WorkoutSession> {
    const stores: StoreName[] = ['drafts', 'sessions', 'outbox'];
    return this.database.transaction(stores, 'readwrite', async (store) => {
      const existing = await requestResult<unknown>(store('sessions').get(session.id));
      if (existing !== undefined) return decodeSession(existing);

      const draft = identify(await requestResult<unknown>(store('drafts').get(ACTIVE_SLOT)));
      if (draft?.id !== session.id || draft.revision !== revision) throw new StaleDraftError();
      const entry: OutboxEntry = { sessionId: session.id, issue: null };
      await requestResult(store('sessions').add(decodeSession(session)));
      await requestResult(store('outbox').put(entry));
      await requestResult(store('drafts').delete(ACTIVE_SLOT));
      return session;
    });
  }

  async listSessions(): Promise<StoredSessions> {
    const records = await this.database.transaction(['sessions'], 'readonly', (store) =>
      requestResult<unknown[]>(store('sessions').getAll()),
    );
    const sessions: WorkoutSession[] = [];
    let unreadable = 0;
    for (const record of records) {
      try {
        sessions.push(decodeSession(record));
      } catch {
        unreadable += 1;
      }
    }
    return { sessions: sessions.sort(newestFirst), unreadable };
  }

  restoreSessions(sessions: readonly WorkoutSession[]): Promise<RestoreOutcome> {
    return this.database.transaction(['sessions', 'outbox'], 'readwrite', async (store) => {
      const outcome: RestoreOutcome = { added: [], identical: 0, conflicts: 0 };
      for (const session of sessions) {
        const valid = decodeSession(session);
        const existing = await requestResult<unknown>(store('sessions').get(valid.id));
        if (existing === undefined) {
          const entry: OutboxEntry = { sessionId: valid.id, issue: null };
          await requestResult(store('sessions').add(valid));
          await requestResult(store('outbox').put(entry));
          outcome.added.push(valid.id);
        } else if (isSameSession(existing, valid)) {
          outcome.identical += 1;
        } else {
          // An unreadable local record also counts as a conflict: it is kept, never replaced.
          outcome.conflicts += 1;
        }
      }
      return outcome;
    });
  }
}

function isSameSession(stored: unknown, session: WorkoutSession): boolean {
  try {
    return canonicalSession(decodeSession(stored)) === canonicalSession(session);
  } catch {
    return false;
  }
}
