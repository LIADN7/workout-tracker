import { decodeUuid } from '../../domain/common.ts';
import { isRecord, literal, nullable, object, string } from '../../domain/decode.ts';
import {
  StaleProgramError,
  type KeepLocalWork,
  type ProgramSnapshot,
  type ProgramStore,
} from '../../domain/ports.ts';
import {
  conflictedWork,
  continuesHead,
  resolveLineage,
  type RevisionState,
} from '../../domain/programLineage.ts';
import {
  canonicalRevision,
  decodeProgramRevision,
  PERSONAL_PROGRAM_ID,
  type ProgramRevision,
} from '../../domain/programRevision.ts';
import { planProgramRestore, type ProgramRestoreOutcome } from '../../domain/programRestore.ts';
import { requestResult, type LocalDatabase } from './database.ts';

/** A stored revision: the immutable envelope, filed by what is needed to find it. */
type RevisionRecord = {
  revisionId: string;
  programId: string;
  revision: number;
  envelope: ProgramRevision;
};

/** What this device knows about a revision. Unlike the revision, it changes over time. */
const decodeSyncRecord = object({
  revisionId: decodeUuid,
  programId: string({ pattern: PERSONAL_PROGRAM_ID }),
  issue: nullable(literal('conflict', 'rejected', 'removed')),
  forkedTo: nullable(string({ pattern: PERSONAL_PROGRAM_ID })),
});
type SyncRecord = ReturnType<typeof decodeSyncRecord>;

/** Files of the repository that hold program revisions are filed below `programs/`. */
const programFiles = () => IDBKeyRange.bound('programs/', 'programs0', false, true);

function readRevision(record: unknown): ProgramRevision | null {
  try {
    return isRecord(record) ? decodeProgramRevision(record['envelope']) : null;
  } catch {
    return null;
  }
}

function readSync(record: unknown): SyncRecord | null {
  try {
    return decodeSyncRecord(record);
  } catch {
    return null;
  }
}

/** Ids of the revisions that the repository is known to hold exactly. */
function confirmedIds(files: unknown[]): Set<string> {
  return new Set(
    files.flatMap((file) =>
      isRecord(file) && file['status'] === 'imported' && typeof file['revisionId'] === 'string'
        ? [file['revisionId']]
        : [],
    ),
  );
}

function statesOf(
  revisionRecords: unknown[],
  syncRecords: unknown[],
  files: unknown[],
): { states: RevisionState[]; unreadable: number } {
  const sync = new Map(
    syncRecords.flatMap((record) => {
      const decoded = readSync(record);
      return decoded ? [[decoded.revisionId, decoded] as const] : [];
    }),
  );
  const confirmed = confirmedIds(files);
  const states: RevisionState[] = [];
  let unreadable = 0;
  for (const record of revisionRecords) {
    const revision = readRevision(record);
    if (!revision) {
      unreadable += 1;
      continue;
    }
    // A revision without bookkeeping is simply waiting; it is never taken for synchronized.
    const known = sync.get(revision.revisionId);
    states.push({
      revision,
      confirmed: confirmed.has(revision.revisionId),
      issue: known?.issue ?? null,
      forkedTo: known?.forkedTo ?? null,
    });
  }
  return { states, unreadable };
}

const STORES = ['programRevisions', 'programSync', 'remoteFiles'] as const;

/**
 * Personal program revisions on this device. Every change is one transaction, and a new revision
 * is accepted only if it continues the head that the transaction itself reads, so two tabs, or a
 * tab and a synchronization, can never put two revisions on one number by accident.
 */
export class IndexedDbProgramStore implements ProgramStore {
  constructor(private readonly database: LocalDatabase) {}

  async load(): Promise<ProgramSnapshot> {
    const [revisions, sync, files] = await this.database.transaction(
      [...STORES],
      'readonly',
      (store) =>
        Promise.all([
          requestResult<unknown[]>(store('programRevisions').getAll()),
          requestResult<unknown[]>(store('programSync').getAll()),
          requestResult<unknown[]>(store('remoteFiles').getAll(programFiles())),
        ]),
    );
    const { states, unreadable } = statesOf(revisions, sync, files);
    return { revisions: states, unreadable };
  }

  append(revision: ProgramRevision): Promise<void> {
    const valid = decodeProgramRevision(revision);
    return this.database.transaction([...STORES], 'readwrite', async (store) => {
      const { states } = await this.#programStates(store, valid.programId);
      const same = states.find(({ revision: stored }) => stored.revisionId === valid.revisionId);
      if (same) {
        // The same save made again (a repeated call) is fine; different content under one id is not.
        if (canonicalRevision(same.revision) === canonicalRevision(valid)) return;
        throw new StaleProgramError();
      }
      if (!continuesHead(resolveLineage(valid.programId, states), valid)) {
        throw new StaleProgramError();
      }
      await this.#add(store, valid);
    });
  }

  keepLocalWork({ programId, setAside, copies }: KeepLocalWork): Promise<void> {
    return this.database.transaction([...STORES], 'readwrite', async (store) => {
      const { states } = await this.#programStates(store, programId);
      const conflicted = conflictedWork(resolveLineage(programId, states));
      const expected = new Set(setAside);
      if (
        !conflicted ||
        conflicted.revisions.length !== expected.size ||
        conflicted.revisions.some(({ revisionId }) => !expected.has(revisionId))
      ) {
        throw new StaleProgramError();
      }
      for (const copy of copies) {
        const valid = decodeProgramRevision(copy);
        const { states: existing } = await this.#programStates(store, valid.programId);
        if (existing.length > 0 || valid.revision !== 1) throw new StaleProgramError();
        await this.#add(store, valid);
      }
      // The copies' ids are all the history needs to say where the work went.
      const target = copies[0]?.programId;
      for (const revision of conflicted.revisions) {
        const record: SyncRecord = {
          revisionId: revision.revisionId,
          programId,
          issue: states.find((state) => state.revision === revision)?.issue ?? null,
          forkedTo: target ?? null,
        };
        await requestResult(store('programSync').put(record));
      }
    });
  }

  restoreRevisions(revisions: readonly ProgramRevision[]): Promise<ProgramRestoreOutcome> {
    const incoming = revisions.map((revision) => decodeProgramRevision(revision));
    return this.database.transaction([...STORES], 'readwrite', async (store) => {
      const [records, sync, files] = await Promise.all([
        requestResult<unknown[]>(store('programRevisions').getAll()),
        requestResult<unknown[]>(store('programSync').getAll()),
        requestResult<unknown[]>(store('remoteFiles').getAll(programFiles())),
      ]);
      const { states } = statesOf(records, sync, files);
      const { revisions: toAdd, ...outcome } = planProgramRestore(
        states.map(({ revision }) => revision),
        incoming,
      );
      for (const revision of toAdd) await this.#add(store, revision);
      return outcome;
    });
  }

  async #programStates(
    store: (name: (typeof STORES)[number]) => IDBObjectStore,
    programId: string,
  ): Promise<{ states: RevisionState[]; unreadable: number }> {
    const [revisions, sync, files] = await Promise.all([
      requestResult<unknown[]>(store('programRevisions').index('byProgram').getAll(programId)),
      requestResult<unknown[]>(store('programSync').index('byProgram').getAll(programId)),
      requestResult<unknown[]>(store('remoteFiles').getAll(programFiles())),
    ]);
    return statesOf(revisions, sync, files);
  }

  async #add(
    store: (name: (typeof STORES)[number]) => IDBObjectStore,
    revision: ProgramRevision,
  ): Promise<void> {
    const record: RevisionRecord = {
      revisionId: revision.revisionId,
      programId: revision.programId,
      revision: revision.revision,
      envelope: revision,
    };
    const sync: SyncRecord = {
      revisionId: revision.revisionId,
      programId: revision.programId,
      issue: null,
      forkedTo: null,
    };
    await requestResult(store('programRevisions').add(record));
    await requestResult(store('programSync').put(sync));
  }
}
