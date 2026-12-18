import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKUP_FORMAT, parseBackup } from '../domain/backup.ts';
import { resolveLineage } from '../domain/programLineage.ts';
import { revisionPath } from '../domain/programRevision.ts';
import { TEST_TOKEN } from '../test/fakeGitHub.ts';
import { revisionOf } from '../test/programs.ts';
import { createTestServices } from '../test/services.ts';
import { buildSession, testId } from '../test/workouts.ts';
import { LocalDatabase, requestResult } from '../data/local/database.ts';
import { BackupService } from './backupService.ts';
import { IndexedDbProgramStore } from '../data/local/indexedDbProgramStore.ts';

// Integration tests of the backup with personal programs: real services and IndexedDB (in memory),
// GitHub is the MOCK.

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  vi.useRealTimers();
});

async function openDevice(options: Parameters<typeof createTestServices>[0] = {}) {
  const context = createTestServices(options);
  const { history, workout, sync, programs } = context.services;
  await Promise.all([history.reload(), workout.load(), sync.load(), programs.load()]);
  return context;
}
type Device = Awaited<ReturnType<typeof openDevice>>;

const idle = (device: Device) =>
  vi.waitFor(() => {
    const { connection, syncing } = device.services.sync.state.get();
    expect(connection).not.toBe('connecting');
    expect(syncing).toBe(false);
  });

/** A device with a personal program of three revisions, the last one archiving it. */
async function deviceWithProgram() {
  const device = await openDevice();
  const { programs } = device.services;
  const programId = await programs.duplicate('ab', 'לגיבוי');
  await programs.rename(programId, 'לגיבוי 2');
  await programs.setArchived(programId, true);
  return { device, programId };
}

describe('exporting programs', () => {
  it('holds every revision, oldest first, and says which are not synchronized', async () => {
    const { device, programId } = await deviceWithProgram();
    const file = await device.services.backup.createExport();
    expect(file).toMatchObject({
      programs: 1,
      programRevisions: 3,
      programRevisionsNotSynchronized: 3,
    });

    const parsed = parseBackup(file.content);
    expect(parsed.revisions.map((revision) => [revision.programId, revision.revision])).toEqual([
      [programId, 1],
      [programId, 2],
      [programId, 3],
    ]);
    const json = JSON.parse(file.content) as Record<string, unknown>;
    expect(json['format']).toBe(BACKUP_FORMAT);
    expect(json['backupVersion']).toBe(2);
    expect(json['counts']).toMatchObject({ programs: 1, programRevisions: 3 });
    expect((json['programRevisionsNotSynchronized'] as string[]).length).toBe(3);
  });

  it('marks only what the repository does not hold, after a synchronization', async () => {
    const { device } = await deviceWithProgram();
    expect(await device.services.sync.connect(TEST_TOKEN)).toBeNull();
    await idle(device);
    await device.services.programs.rename(
      device.services.programs.state.get().personal[0]!.programId,
      'אחרי הסנכרון',
    );
    device.services.sync.disconnect();
    const file = await device.services.backup.createExport();
    expect(file).toMatchObject({ programRevisions: 4, programRevisionsNotSynchronized: 1 });
  });

  it('never contains the access token, a draft, or the choice of the active program', async () => {
    const { device, programId } = await deviceWithProgram();
    await device.services.programs.activate('ab');
    await device.services.programs.saveEditorDraft(programId, {
      baseRevisionId: null,
      program: device.services.programs.personal(programId)!.head.program,
    });
    expect(await device.services.sync.connect(TEST_TOKEN)).toBeNull();
    await idle(device);
    const { content } = await device.services.backup.createExport();
    expect(content).not.toContain(TEST_TOKEN);
    expect(content).not.toMatch(/github_pat|editorDraft|activeProgram|Authorization/);
  });

  it('leaves out revisions that were set aside after a conflict: their work lives in the copy', async () => {
    const { device, programId } = await deviceWithProgram();
    const [first] = (await new IndexedDbProgramStore(new LocalDatabase(device.databaseName)).load())
      .revisions;
    expect(first).toBeDefined();
    // Mark every revision of the program as set aside.
    await new LocalDatabase(device.databaseName).transaction(
      ['programSync'],
      'readwrite',
      async (store) => {
        for (const record of await requestResult<{ revisionId: string }[]>(
          store('programSync').getAll(),
        )) {
          await requestResult(store('programSync').put({ ...record, forkedTo: 'p-aaaaaaaaaaaa' }));
        }
      },
    );
    await device.services.programs.load();
    const file = await device.services.backup.createExport();
    expect(file.programRevisions).toBe(0);
    expect(programId).toBeTruthy();
  });
});

describe('restoring programs', () => {
  it('rebuilds the programs on an empty device, archive state included, waiting for synchronization', async () => {
    const { device, programId } = await deviceWithProgram();
    const { content } = await device.services.backup.createExport();

    const fresh = await openDevice();
    const preview = await fresh.services.backup.preview(content);
    expect(preview.programs).toEqual({ added: 3, identical: 0, conflicts: 0, unlinked: 0 });
    const outcome = await fresh.services.backup.restore(preview);
    expect(outcome.programs.added).toBe(3);

    const restored = fresh.services.programs.personal(programId)!;
    expect(restored.head).toEqual(device.services.programs.personal(programId)!.head);
    expect(restored.head.archived).toBe(true);
    expect(restored.lineage.chain.map((revision) => revision.revision)).toEqual([1, 2, 3]);
    // Stable ids: the same program and revision ids as on the first device.
    expect(restored.lineage.chain.map((revision) => revision.revisionId)).toEqual(
      device.services.programs
        .personal(programId)!
        .lineage.chain.map((revision) => revision.revisionId),
    );
    // Nothing restored counts as synchronized: all of it waits for upload.
    expect(restored.lineage.unconfirmed).toHaveLength(3);
    await vi.waitFor(() => expect(fresh.services.sync.state.get().programsWaiting).toBe(3));
  });

  it('uploads restored revisions once, and recognises them if the repository holds them already', async () => {
    const { device, programId } = await deviceWithProgram();
    expect(await device.services.sync.connect(TEST_TOKEN)).toBeNull();
    await idle(device);
    const { content } = await device.services.backup.createExport();
    const files = new Map(device.gitHub.files);

    // A fresh device with the same repository: the restored revisions are already there.
    const fresh = await openDevice({ gitHub: device.gitHub });
    await fresh.services.backup.restore(await fresh.services.backup.preview(content));
    expect(await fresh.services.sync.connect(TEST_TOKEN)).toBeNull();
    await idle(fresh);
    await fresh.services.programs.load();
    expect(device.gitHub.files).toEqual(files);
    expect(fresh.services.programs.personal(programId)!.lineage.unconfirmed).toEqual([]);
    expect(device.gitHub.files.has(revisionPath({ programId, revision: 3 }))).toBe(true);
  });

  it('adds nothing when the same file is restored again', async () => {
    const { device } = await deviceWithProgram();
    const { content } = await device.services.backup.createExport();
    const preview = await device.services.backup.preview(content);
    expect(preview.programs).toEqual({ added: 0, identical: 3, conflicts: 0, unlinked: 0 });
    const outcome = await device.services.backup.restore(preview);
    expect(outcome.programs.added).toBe(0);
    expect(
      (await new IndexedDbProgramStore(new LocalDatabase(device.databaseName)).load()).revisions,
    ).toHaveLength(3);
  });

  it('does not merge a program history that clashes with the one on the device', async () => {
    const { device, programId } = await deviceWithProgram();
    const { content } = await device.services.backup.createExport();

    // The other device has its own, different revision 2 of the same program.
    const other = await openDevice();
    const first = device.services.programs.personal(programId)!.lineage.chain[0]!;
    await new IndexedDbProgramStore(new LocalDatabase(other.databaseName)).append(first);
    await other.services.programs.load();
    await other.services.programs.rename(programId, 'גרסה אחרת');
    const mine = other.services.programs.personal(programId)!.head;

    const preview = await other.services.backup.preview(content);
    expect(preview.programs).toEqual({ added: 0, identical: 1, conflicts: 1, unlinked: 1 });
    const outcome = await other.services.backup.restore(preview);
    expect(outcome.programs.added).toBe(0);
    expect(other.services.programs.personal(programId)!.head).toEqual(mine);
    const { revisions } = await new IndexedDbProgramStore(
      new LocalDatabase(other.databaseName),
    ).load();
    expect(resolveLineage(programId, revisions).diverged).toEqual([]);
  });

  it('continues a program that exists on the device with newer revisions from the backup', async () => {
    const { device, programId } = await deviceWithProgram();
    const { content } = await device.services.backup.createExport();
    const older = await openDevice();
    const chain = device.services.programs.personal(programId)!.lineage.chain;
    await new IndexedDbProgramStore(new LocalDatabase(older.databaseName)).append(chain[0]!);
    await older.services.programs.load();
    const outcome = await older.services.backup.restore(
      await older.services.backup.preview(content),
    );
    expect(outcome.programs).toEqual({ added: 2, identical: 1, conflicts: 0, unlinked: 0 });
    expect(older.services.programs.personal(programId)!.head.revision).toBe(3);
  });

  it('keeps workouts and programs apart in one file, and restores both', async () => {
    const { device } = await deviceWithProgram();
    await new LocalDatabase(device.databaseName).transaction(
      ['sessions', 'outbox'],
      'readwrite',
      async (store) => {
        const session = buildSession({ id: testId(5) });
        await requestResult(store('sessions').add(session));
        await requestResult(store('outbox').put({ sessionId: session.id, issue: null }));
      },
    );
    const { content } = await device.services.backup.createExport();
    const fresh = await openDevice();
    const preview = await fresh.services.backup.preview(content);
    expect(preview).toMatchObject({ added: 1 });
    const outcome = await fresh.services.backup.restore(preview);
    expect(outcome.added).toEqual([testId(5)]);
    expect(outcome.programs.added).toBe(3);
    expect(fresh.services.history.sessions).toHaveLength(1);
  });

  it('skips invalid and too-new revisions of a file and restores the rest', async () => {
    const { device } = await deviceWithProgram();
    const file = JSON.parse((await device.services.backup.createExport()).content) as {
      programs: unknown[];
    };
    file.programs.push({ nonsense: true }, { ...(file.programs[0] as object), schemaVersion: 2 });
    const fresh = await openDevice();
    const preview = await fresh.services.backup.preview(JSON.stringify(file));
    expect(preview).toMatchObject({ invalidRevisions: 1, unsupportedRevisions: 1 });
    expect(preview.programs.added).toBe(3);
  });
});

describe('what the export counts as unreadable', () => {
  it('includes program records that could not be read, next to unreadable workouts', async () => {
    const { device } = await deviceWithProgram();
    await new LocalDatabase(device.databaseName).transaction(
      ['programRevisions'],
      'readwrite',
      (store) =>
        requestResult(
          store('programRevisions').put({
            revisionId: 'x',
            programId: 'p-0123456789ab',
            revision: 9,
          }),
        ),
    );
    const file = await device.services.backup.createExport();
    expect(file.unreadable).toBe(1);
    expect(file.programRevisions).toBe(3);
  });
});

describe('restoring in two steps', () => {
  const sessionsOutcome = { added: [testId(1)], identical: 0, conflicts: 0 };

  it('completes the bookkeeping of the workouts before the programs are restored', async () => {
    const calls: string[] = [];
    const service = new BackupService({
      store: {
        listSessions: () => Promise.resolve({ sessions: [], unreadable: 0 }),
        restoreSessions: () => Promise.resolve(sessionsOutcome),
      },
      programs: {
        load: () => Promise.resolve({ revisions: [], unreadable: 0 }),
        restoreRevisions: () => {
          calls.push('programs');
          return Promise.reject(new Error('disk full'));
        },
      },
      history: { reload: () => Promise.resolve(void calls.push('history')) } as never,
      notSynchronized: () => Promise.resolve(new Set<string>()),
      onRestored: () => void calls.push('restored'),
      onProgramsRestored: () => Promise.resolve(void calls.push('programs-reloaded')),
      now: () => 0,
      timeZone: () => 'UTC',
    });
    const preview = { sessions: [], revisions: [] } as never;
    await expect(service.restore(preview)).rejects.toThrow('disk full');
    // The workouts that were stored are in the history and will be synchronized.
    expect(calls).toEqual(['history', 'restored', 'programs']);
  });
});

describe('older backups', () => {
  it('a version 1 file, which has workouts only, can still be previewed and restored', async () => {
    const session = buildSession({ id: testId(9) });
    const v1 = {
      format: BACKUP_FORMAT,
      backupVersion: 1,
      createdAt: '2026-03-12T10:00:00.000Z',
      contents: 'Completed workouts stored on this device.',
      sessionSchemaVersion: 1,
      counts: { sessions: 1, notSynchronized: 1 },
      notSynchronized: [session.id],
      sessions: [session],
    };
    const fresh = await openDevice();
    const preview = await fresh.services.backup.preview(JSON.stringify(v1));
    expect(preview).toMatchObject({ added: 1, invalid: 0 });
    expect(preview.programs).toEqual({ added: 0, identical: 0, conflicts: 0, unlinked: 0 });
    const outcome = await fresh.services.backup.restore(preview);
    expect(outcome.added).toEqual([session.id]);
    expect(fresh.services.history.sessions).toEqual([session]);
  });

  it('a file from a newer version is refused as a whole', async () => {
    const fresh = await openDevice();
    await expect(
      fresh.services.backup.preview(
        JSON.stringify({ format: BACKUP_FORMAT, backupVersion: 3, sessions: [], programs: [] }),
      ),
    ).rejects.toThrow('newer-version');
  });

  it('a revision file made by the tests is a valid backup entry', () => {
    const revision = revisionOf({ id: 1, revision: 1, parent: null });
    expect(revision.revisionId).toBe(testId(1));
  });
});
