import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { StaleProgramError } from '../../domain/ports.ts';
import { resolveLineage } from '../../domain/programLineage.ts';
import { PROGRAM_ID, revisionOf } from '../../test/programs.ts';
import { uniqueDatabaseName } from '../../test/services.ts';
import { buildDraft, buildPlan, buildSession, testId } from '../../test/workouts.ts';
import { LocalDatabase, migrations, requestResult, type StoreName } from './database.ts';
import { IndexedDbPreferenceStore } from './indexedDbPreferenceStore.ts';
import { IndexedDbProgramStore } from './indexedDbProgramStore.ts';
import { IndexedDbSyncStore } from './indexedDbSyncStore.ts';
import { IndexedDbWorkoutStore } from './indexedDbWorkoutStore.ts';

let name: string;
/** Every call opens its own connection, like a reloaded page or a second tab. */
const openStore = () => new IndexedDbProgramStore(new LocalDatabase(name));

const rev = (n: number, revision: number, parent: number | null) =>
  revisionOf({ id: n, revision, parent });

const putRaw = (store: StoreName, record: unknown) =>
  new LocalDatabase(name).transaction([store], 'readwrite', (open) =>
    requestResult(open(store).put(record)),
  );

const allRaw = (store: StoreName) =>
  new LocalDatabase(name).transaction([store], 'readonly', (open) =>
    requestResult<unknown[]>(open(store).getAll()),
  );

beforeEach(() => {
  name = uniqueDatabaseName();
});

describe('program persistence', () => {
  it('has no program in a new database', async () => {
    expect(await openStore().load()).toEqual({ revisions: [], unreadable: 0 });
  });

  it('stores revisions durably, as waiting, and reads them through a new connection', async () => {
    await openStore().append(rev(1, 1, null));
    await openStore().append(rev(2, 2, 1));
    const { revisions, unreadable } = await openStore().load();
    expect(unreadable).toBe(0);
    expect(revisions.map((state) => state.revision.revision).sort()).toEqual([1, 2]);
    for (const state of revisions) {
      expect(state).toMatchObject({ confirmed: false, issue: null, forkedTo: null });
    }
    const lineage = resolveLineage(PROGRAM_ID, revisions);
    expect(lineage.head?.revisionId).toBe(testId(2));
    expect(lineage.next?.revisionId).toBe(testId(1));
  });

  it('never changes a stored revision', async () => {
    const first = rev(1, 1, null);
    await openStore().append(first);
    const before = JSON.stringify(await allRaw('programRevisions'));
    await openStore().append(rev(2, 2, 1));
    await putRaw('programSync', {
      revisionId: first.revisionId,
      programId: PROGRAM_ID,
      issue: 'rejected',
      forkedTo: null,
    });
    const after = (await allRaw('programRevisions')) as { revisionId: string }[];
    expect(JSON.stringify(after.filter((record) => record.revisionId === first.revisionId))).toBe(
      JSON.stringify(JSON.parse(before)),
    );
  });

  it('accepts the same revision again without a second copy, and refuses other content under its id', async () => {
    const first = rev(1, 1, null);
    await openStore().append(first);
    await openStore().append(first);
    expect((await allRaw('programRevisions')).length).toBe(1);

    const impostor = revisionOf({ id: 1, revision: 1, parent: null, name: 'שם אחר' });
    await expect(openStore().append(impostor)).rejects.toThrow(StaleProgramError);
    expect((await allRaw('programRevisions')).length).toBe(1);
  });

  it('accepts only a revision that continues the head', async () => {
    await openStore().append(rev(1, 1, null));
    await openStore().append(rev(2, 2, 1));
    // Based on revision 1 instead of the head, a repeated number, and a gap.
    await expect(openStore().append(rev(3, 2, 1))).rejects.toThrow(StaleProgramError);
    await expect(openStore().append(rev(4, 3, 1))).rejects.toThrow(StaleProgramError);
    await expect(openStore().append(rev(5, 4, 2))).rejects.toThrow(StaleProgramError);
    expect((await allRaw('programRevisions')).length).toBe(2);
  });

  it('lets exactly one of two tabs save from the same head', async () => {
    await openStore().append(rev(1, 1, null));
    const results = await Promise.allSettled([
      openStore().append(rev(2, 2, 1)),
      openStore().append(rev(12, 2, 1)),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected?.status === 'rejected' && rejected.reason).toBeInstanceOf(StaleProgramError);
    expect((await allRaw('programRevisions')).length).toBe(2);
  });

  it('lets two tabs save different programs at the same time', async () => {
    const other = revisionOf({ programId: 'p-ba9876543210', id: 30, revision: 1, parent: null });
    await Promise.all([openStore().append(rev(1, 1, null)), openStore().append(other)]);
    expect((await allRaw('programRevisions')).length).toBe(2);
  });

  it('does not start a program with a revision that is not the first', async () => {
    await expect(openStore().append(rev(2, 2, 1))).rejects.toThrow(StaleProgramError);
  });

  it('reads which revisions the repository holds from the synchronization bookkeeping', async () => {
    await openStore().append(rev(1, 1, null));
    await openStore().append(rev(2, 2, 1));
    await putRaw('remoteFiles', {
      path: 'programs/p-0123456789ab/000001.json',
      sha: 'abc',
      status: 'imported',
      sessionId: null,
      revisionId: testId(1),
      confirmedAt: '2026-03-10T08:00:00.000Z',
    });
    const { revisions } = await openStore().load();
    expect(revisions.map((state) => [state.revision.revision, state.confirmed])).toEqual(
      expect.arrayContaining([
        [1, true],
        [2, false],
      ]),
    );
  });

  it('keeps and counts records that cannot be read', async () => {
    await openStore().append(rev(1, 1, null));
    await putRaw('programRevisions', { revisionId: 'x', programId: PROGRAM_ID, revision: 9 });
    const snapshot = await openStore().load();
    expect(snapshot.unreadable).toBe(1);
    expect(snapshot.revisions).toHaveLength(1);
    expect((await allRaw('programRevisions')).length).toBe(2);
  });

  describe('keeping device-only work', () => {
    const conflicted = async () => {
      // This device made revisions 2 and 3; the repository's revision 2 (id 20) won.
      const store = openStore();
      await store.append(rev(1, 1, null));
      await store.append(rev(2, 2, 1));
      await store.append(rev(3, 3, 2));
      await putRaw('programRevisions', {
        revisionId: testId(20),
        programId: PROGRAM_ID,
        revision: 2,
        envelope: rev(20, 2, 1),
      });
      await putRaw('remoteFiles', {
        path: 'programs/p-0123456789ab/000002.json',
        sha: 'def',
        status: 'imported',
        sessionId: null,
        revisionId: testId(20),
        confirmedAt: '2026-03-10T09:00:00.000Z',
      });
    };
    const copy = revisionOf({ programId: 'p-aaaaaaaaaaaa', id: 40, revision: 1, parent: null });

    it('stores the copy as a new program and sets the old revisions aside, deleting nothing', async () => {
      await conflicted();
      await openStore().keepLocalWork({
        programId: PROGRAM_ID,
        setAside: [testId(2), testId(3)],
        copies: [copy],
      });
      const { revisions } = await openStore().load();
      expect(revisions).toHaveLength(5);
      expect(
        revisions
          .filter((state) => state.forkedTo !== null)
          .map((state) => [state.revision.revisionId, state.forkedTo]),
      ).toEqual(
        expect.arrayContaining([
          [testId(2), 'p-aaaaaaaaaaaa'],
          [testId(3), 'p-aaaaaaaaaaaa'],
        ]),
      );
      const lineage = resolveLineage(PROGRAM_ID, revisions);
      expect(lineage.head?.revisionId).toBe(testId(20));
      expect(lineage.diverged).toEqual([]);
      expect(resolveLineage('p-aaaaaaaaaaaa', revisions).head?.revisionId).toBe(testId(40));
    });

    it('refuses when the conflicted work is no longer what the caller saw', async () => {
      await conflicted();
      await expect(
        openStore().keepLocalWork({ programId: PROGRAM_ID, setAside: [testId(2)], copies: [copy] }),
      ).rejects.toThrow(StaleProgramError);
      await expect(
        openStore().keepLocalWork({
          programId: PROGRAM_ID,
          setAside: [testId(2), testId(3), testId(99)],
          copies: [copy],
        }),
      ).rejects.toThrow(StaleProgramError);
      expect((await openStore().load()).revisions).toHaveLength(4);
    });

    it('refuses when there is nothing to keep, and applies nothing if the copy is refused', async () => {
      await openStore().append(rev(1, 1, null));
      await expect(
        openStore().keepLocalWork({ programId: PROGRAM_ID, setAside: [], copies: [copy] }),
      ).rejects.toThrow(StaleProgramError);

      await conflicted();
      const taken = revisionOf({ id: 41, revision: 1, parent: null, programId: PROGRAM_ID });
      await expect(
        openStore().keepLocalWork({
          programId: PROGRAM_ID,
          setAside: [testId(2), testId(3)],
          copies: [taken],
        }),
      ).rejects.toThrow(StaleProgramError);
      const { revisions } = await openStore().load();
      expect(revisions.every((state) => state.forkedTo === null)).toBe(true);
    });
  });
});

describe('upgrade from the released database', () => {
  it('keeps workouts, a running draft, the upload queue, files and preferences', async () => {
    // Exactly what the released app (database version 2) writes.
    const released = new LocalDatabase(name, migrations.slice(0, 2));
    const finished = buildSession({ id: testId(7) });
    const waiting = buildSession({ id: testId(8), day: 'b' });
    const draft = buildDraft({ id: testId(9), day: 'c' });
    await released.transaction(
      ['sessions', 'drafts', 'outbox', 'remoteFiles', 'syncMeta', 'preferences'],
      'readwrite',
      async (store) => {
        await requestResult(store('sessions').add(finished));
        await requestResult(store('sessions').add(waiting));
        await requestResult(store('drafts').add({ slot: 'active', revision: 5, workout: draft }));
        await requestResult(store('outbox').add({ sessionId: waiting.id, issue: null }));
        await requestResult(
          store('remoteFiles').add({
            path: 'sessions/2026/03/00000000-0000-4000-8000-000000000007.json',
            sha: 'a1b2',
            status: 'imported',
            sessionId: finished.id,
            confirmedAt: '2026-03-10T17:00:00.000Z',
          }),
        );
        await requestResult(
          store('syncMeta').add({
            key: 'repository',
            etag: 'W/"etag"',
            lastSyncAt: '2026-03-10T17:00:00.000Z',
            schemaVersion: 1,
          }),
        );
        await requestResult(store('preferences').add({ key: 'timerMuted', value: true }));
      },
    );
    await released.close();

    const database = new LocalDatabase(name);
    const workouts = new IndexedDbWorkoutStore(database);
    expect((await workouts.listSessions()).sessions.map((session) => session.id).sort()).toEqual(
      [finished.id, waiting.id].sort(),
    );
    // The draft is still there; it simply has no plan, and says so.
    expect(await workouts.loadDraft()).toEqual({ workout: draft, revision: 5, plan: null });
    const sync = await new IndexedDbSyncStore(database).load();
    expect(sync.outbox).toEqual([{ sessionId: waiting.id, issue: null }]);
    expect(sync.files.map((file) => file.sessionId)).toEqual([finished.id]);
    // The first listing after the upgrade is complete again, so that files of a kind this app did
    // not know before are found: the old ETag is not used.
    expect(sync.etag).toBeNull();
    expect(await new IndexedDbPreferenceStore(database).read('timerMuted')).toBe(true);

    // The new stores exist, are empty, and work.
    const programs = new IndexedDbProgramStore(database);
    expect(await programs.load()).toEqual({ revisions: [], unreadable: 0 });
    await programs.append(rev(1, 1, null));
    expect((await programs.load()).revisions).toHaveLength(1);

    // The running workout is untouched by the new stores and can still be saved and finished.
    await workouts.saveDraft(draft, 5);
    expect((await workouts.loadDraft())?.revision).toBe(6);
  });

  it('adds only the two program stores and an index on each', async () => {
    const released = new LocalDatabase(name, migrations.slice(0, 2));
    await released.transaction(['sessions'], 'readonly', (store) =>
      requestResult(store('sessions').count()),
    );
    await released.close();
    const upgraded = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, migrations.length);
      request.onupgradeneeded = (event) => {
        for (const migrate of migrations.slice(event.oldVersion)) migrate(request.result);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    expect([...upgraded.objectStoreNames].sort()).toEqual([
      'drafts',
      'outbox',
      'preferences',
      'programRevisions',
      'programSync',
      'remoteFiles',
      'sessions',
      'syncMeta',
    ]);
    const transaction = upgraded.transaction(['programRevisions', 'programSync'], 'readonly');
    expect([...transaction.objectStore('programRevisions').indexNames]).toEqual(['byProgram']);
    expect([...transaction.objectStore('programSync').indexNames]).toEqual(['byProgram']);
    upgraded.close();
  });

  it('keeps the draft plan when the workout is saved, and stores it with a new draft', async () => {
    const workouts = new IndexedDbWorkoutStore(new LocalDatabase(name));
    const plan = buildPlan('b');
    await workouts.createDraft(buildDraft({ day: 'b' }), plan);
    await workouts.saveDraft(buildDraft({ day: 'b' }), 1);
    expect(await new IndexedDbWorkoutStore(new LocalDatabase(name)).loadDraft()).toMatchObject({
      revision: 2,
      plan,
    });
  });
});
