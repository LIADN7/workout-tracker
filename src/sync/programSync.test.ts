import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalDatabase, requestResult } from '../data/local/database.ts';
import {
  parseRevision,
  revisionPath,
  serializeRevision,
  type ProgramRevision,
} from '../domain/programRevision.ts';
import { sessionPath } from '../domain/session.ts';
import { FakeGitHub, TEST_TOKEN } from '../test/fakeGitHub.ts';
import { revisionOf } from '../test/programs.ts';
import { createTestServices } from '../test/services.ts';
import { ABC_ACTIVE } from '../test/workouts.ts';

// Program synchronization against a MOCK of GitHub, with real services and an in-memory
// IndexedDB. They prove the rules (parents first, no silent overwrite, no fork of a chain), not
// that the live API behaves the same way.

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  vi.useRealTimers();
});

type Device = Awaited<ReturnType<typeof openDevice>>;

async function openDevice(options: Parameters<typeof createTestServices>[0] = {}) {
  const context = createTestServices(options);
  const { history, workout, sync, programs } = context.services;
  await Promise.all([history.reload(), workout.load(), sync.load(), programs.load()]);
  return { ...context, history, workout, sync, programs };
}

const idle = (device: Device) =>
  vi.waitFor(() => {
    const { connection, syncing } = device.sync.state.get();
    expect(connection).not.toBe('connecting');
    expect(syncing).toBe(false);
  });

async function connect(device: Device) {
  expect(await device.sync.connect(TEST_TOKEN)).toBeNull();
  await idle(device);
}

async function sync(device: Device) {
  await device.sync.sync();
  await idle(device);
  await device.programs.load();
}

const programFiles = (gitHub: FakeGitHub) =>
  [...gitHub.files].filter(([path]) => path.startsWith('programs/'));
const programWrites = (gitHub: FakeGitHub) =>
  gitHub.writes().filter(({ url }) => url.includes('/contents/programs/'));

/** Every program in the repository is a complete chain: 1, 2, 3 …, each naming the previous one. */
function expectChainsToBeValid(gitHub: FakeGitHub) {
  const revisions = programFiles(gitHub).map(([path, content]) => {
    const revision = parseRevision(content);
    expect(revisionPath(revision), path).toBe(path);
    return revision;
  });
  for (const programId of new Set(revisions.map((revision) => revision.programId))) {
    const chain = revisions
      .filter((revision) => revision.programId === programId)
      .sort((a, b) => a.revision - b.revision);
    chain.forEach((revision, index) => {
      expect(revision.revision, programId).toBe(index + 1);
      expect(revision.parentRevisionId, `${programId} ${revision.revision}`).toBe(
        index === 0 ? null : chain[index - 1]?.revisionId,
      );
    });
  }
}

const head = (device: Device, programId: string) => device.programs.personal(programId)!.head;
const lineage = (device: Device, programId: string) => device.programs.personal(programId)!.lineage;

/** A program with revisions 1 and 2, both in the repository, downloaded by the given devices. */
async function sharedProgram(...devices: Device[]) {
  const [first] = devices as [Device];
  const programId = await first.programs.duplicate('ab', 'משותפת');
  await first.programs.rename(programId, 'משותפת 2');
  await connect(first);
  for (const device of devices.slice(1)) await connect(device);
  for (const device of devices) await sync(device);
  return programId;
}

describe('saving a program while disconnected', () => {
  it('keeps the revision on the device, sends nothing and says what is waiting', async () => {
    const device = await openDevice();
    const programId = await device.programs.duplicate('ab', 'לא מחובר');
    await device.sync.programSaved();
    expect(device.gitHub.requests).toEqual([]);
    expect(device.sync.state.get().programsWaiting).toBe(1);
    expect(lineage(device, programId).unconfirmed).toHaveLength(1);

    const reloaded = await openDevice({ databaseName: device.databaseName, gitHub: device.gitHub });
    expect(reloaded.sync.state.get().programsWaiting).toBe(1);
    expect(head(reloaded, programId).program.name.he).toBe('לא מחובר');
  });
});

describe('uploading', () => {
  it('creates one file per revision, oldest first, and then knows that it is synchronized', async () => {
    const device = await openDevice();
    const programId = await device.programs.duplicate('ab', 'ראשונה');
    await device.programs.rename(programId, 'שנייה');
    await device.programs.setArchived(programId, true);
    await connect(device);

    expect(programFiles(device.gitHub).map(([path]) => path)).toEqual([
      `programs/${programId}/000001.json`,
      `programs/${programId}/000002.json`,
      `programs/${programId}/000003.json`,
    ]);
    expectChainsToBeValid(device.gitHub);
    expect(lineage(device, programId).unconfirmed).toEqual([]);
    expect(device.sync.state.get()).toMatchObject({
      programsWaiting: 0,
      programsNeedingAttention: 0,
    });
    const [, content] = programFiles(device.gitHub)[2]!;
    expect(parseRevision(content)).toEqual(head(device, programId));
    expect(content).toBe(serializeRevision(head(device, programId)));
  });

  it('writes one request at a time, with a pause between writes', async () => {
    const sleeps: number[] = [];
    const device = await openDevice({ sleep: (ms) => (sleeps.push(ms), Promise.resolve()) });
    const programId = await device.programs.duplicate('ab', 'א');
    await device.programs.rename(programId, 'ב');
    await device.programs.rename(programId, 'ג');
    await connect(device);
    expect(programWrites(device.gitHub)).toHaveLength(3);
    expect(sleeps.filter((ms) => ms === 1000)).toHaveLength(2);
  });

  it('uploads a saved revision at once while connected, and never again afterwards', async () => {
    const device = await openDevice();
    await connect(device);
    const programId = await device.programs.duplicate('ab', 'מחוברת');
    await vi.waitFor(() => expect(programFiles(device.gitHub)).toHaveLength(1));
    await idle(device);
    const writes = device.gitHub.writes().length;
    await sync(device);
    await sync(device);
    await device.sync.online();
    expect(device.gitHub.writes()).toHaveLength(writes);
    expect(lineage(device, programId).unconfirmed).toEqual([]);
  });

  it('shares one queue with workouts: nothing is written concurrently', async () => {
    const device = await openDevice();
    const programId = await device.programs.duplicate('ab', 'עם אימון');
    device.clock.now += 60_000;
    await device.workout.start(ABC_ACTIVE, 'a');
    const session = await device.workout.finish();
    await connect(device);
    const paths = device.gitHub.writes().map(({ url }) => new URL(url).pathname);
    expect(paths).toHaveLength(2);
    expect(device.gitHub.files.has(sessionPath(session))).toBe(true);
    expect(device.gitHub.files.has(`programs/${programId}/000001.json`)).toBe(true);
  });

  it('treats a write whose answer was lost as done, without creating a second file', async () => {
    const device = await openDevice();
    const programId = await device.programs.duplicate('ab', 'אובדן תשובה');
    device.gitHub.faults.push({ method: 'PUT', fault: 'lost-response' });
    await connect(device);
    // The file exists but the device does not know yet.
    expect(programFiles(device.gitHub)).toHaveLength(1);
    expect(lineage(device, programId).unconfirmed).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(6000);
    await idle(device);
    await sync(device);
    expect(programFiles(device.gitHub)).toHaveLength(1);
    expect(lineage(device, programId).unconfirmed).toEqual([]);
    expect(device.sync.state.get().programsNeedingAttention).toBe(0);
  });

  it('accepts an identical file that is already there after a refusal', async () => {
    const device = await openDevice();
    const programId = await device.programs.duplicate('ab', 'זהה');
    const only = head(device, programId);
    device.gitHub.files.set(revisionPath(only), serializeRevision(only));
    await connect(device);
    expect(programWrites(device.gitHub)).toHaveLength(1);
    expect(lineage(device, programId).unconfirmed).toEqual([]);
  });

  it('does not take every refusal for success: other content at the same path is a conflict', async () => {
    const device = await openDevice();
    const programId = await device.programs.duplicate('ab', 'מקומית');
    const foreign = revisionOf({ programId, id: 70, revision: 1, parent: null, name: 'מהמאגר' });
    device.gitHub.files.set(revisionPath(foreign), serializeRevision(foreign));
    const before = device.gitHub.files.get(revisionPath(foreign));
    await connect(device);
    // The repository's file is untouched, and so is the local program: both are kept.
    expect(device.gitHub.files.get(revisionPath(foreign))).toBe(before);
    expect(programFiles(device.gitHub)).toHaveLength(1);
    expect(device.sync.state.get().programsNeedingAttention).toBe(1);
  });

  it('waits and tries again after a rate limit, and keeps the revision meanwhile', async () => {
    const device = await openDevice();
    const programId = await device.programs.duplicate('ab', 'מגבלה');
    device.gitHub.faults.push({
      method: 'PUT',
      fault: { status: 403, headers: { 'retry-after': '120' }, message: 'API rate limit exceeded' },
    });
    await connect(device);
    expect(device.sync.state.get().problem?.kind).toBe('rate-limited');
    expect(programFiles(device.gitHub)).toEqual([]);
    expect(lineage(device, programId).unconfirmed).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(121_000);
    await idle(device);
    expect(programFiles(device.gitHub)).toHaveLength(1);
    expect(device.sync.state.get().problem).toBeNull();
  });

  it('keeps a refused revision for the user, and uploads it when asked', async () => {
    const device = await openDevice();
    const programId = await device.programs.duplicate('ab', 'סירוב');
    device.gitHub.faults.push({ method: 'PUT', fault: { status: 422 } });
    await connect(device);
    expect(lineage(device, programId).tailIssue?.issue).toBe('rejected');
    expect(device.sync.state.get().programsNeedingAttention).toBe(1);
    // Nothing is retried by itself, and nothing after it is sent.
    await sync(device);
    expect(programFiles(device.gitHub)).toEqual([]);

    const [only] = lineage(device, programId).unconfirmed;
    await device.sync.retryRevision(only!.revisionId);
    await idle(device);
    await device.programs.load();
    expect(programFiles(device.gitHub)).toHaveLength(1);
    expect(lineage(device, programId).tailIssue).toBeNull();
  });
});

describe('downloading', () => {
  it('gives a second device the program and all its revisions, once', async () => {
    const a = await openDevice();
    const b = await openDevice({ gitHub: a.gitHub });
    const programId = await sharedProgram(a, b);
    expect(head(b, programId)).toEqual(head(a, programId));
    expect(lineage(b, programId).chain).toHaveLength(2);
    expect(lineage(b, programId).unconfirmed).toEqual([]);

    const writes = a.gitHub.writes().length;
    await sync(a);
    await sync(b);
    await sync(b);
    expect(a.gitHub.writes()).toHaveLength(writes);
    expect(b.programs.state.get().personal).toHaveLength(1);
    expect(programFiles(a.gitHub)).toHaveLength(2);
  });

  it('keeps the active program of each device its own', async () => {
    const a = await openDevice();
    const b = await openDevice({ gitHub: a.gitHub });
    const programId = await sharedProgram(a, b);
    await a.programs.activate(programId);
    expect(a.programs.state.get().active.program.id).toBe(programId);
    await sync(a);
    await sync(b);
    expect(b.programs.state.get().active.program.id).toBe('abc');
    await b.programs.activate('full-body');
    await sync(a);
    expect(a.programs.state.get().active.program.id).toBe(programId);
    // No file or request ever carried the choice.
    for (const [, content] of programFiles(a.gitHub))
      expect(content).not.toContain('activeProgram');
  });

  it('finds workouts and programs in one listing, also when GitHub cuts the listing short', async () => {
    const a = await openDevice();
    await a.programs.duplicate('ab', 'מעורב');
    a.clock.now += 60_000;
    await a.workout.start(ABC_ACTIVE, 'a');
    await a.workout.finish();
    await connect(a);

    for (const limit of [Infinity, 2]) {
      a.gitHub.treeLimit = limit;
      const b = await openDevice({ gitHub: a.gitHub });
      await connect(b);
      expect(b.programs.state.get().personal).toHaveLength(1);
      await b.history.reload();
      expect(b.history.sessions).toHaveLength(1);
    }
  });

  it('adopts archiving by another device as the newer revision', async () => {
    const a = await openDevice();
    const b = await openDevice({ gitHub: a.gitHub });
    const programId = await sharedProgram(a, b);
    await a.programs.setArchived(programId, true);
    await sync(a);
    await sync(b);
    expect(head(b, programId).archived).toBe(true);
    expect(head(b, programId).revision).toBe(3);
  });

  it('keeps a revision from a newer app version aside, reports it and does not lose it', async () => {
    const a = await openDevice();
    const programId = await a.programs.duplicate('ab', 'ישנה');
    const future = { ...head(a, programId), schemaVersion: 2 };
    a.gitHub.files.set(`programs/p-ffffffffffff/000001.json`, JSON.stringify(future));
    await connect(a);
    expect(a.sync.state.get().unusableFiles.map(({ path, status }) => [path, status])).toEqual([
      ['programs/p-ffffffffffff/000001.json', 'unsupported'],
    ]);
    expect(a.gitHub.files.has('programs/p-ffffffffffff/000001.json')).toBe(true);
    // It is not examined again on every sync.
    const reads = a.gitHub.requests.length;
    await sync(a);
    expect(a.gitHub.requests.slice(reads).some(({ url }) => url.includes('/git/blobs/'))).toBe(
      false,
    );
  });

  it('reports a damaged file or a file at the wrong path as unreadable, and imports nothing', async () => {
    const a = await openDevice();
    const real = revisionOf({ id: 1, revision: 1, parent: null });
    a.gitHub.files.set('programs/p-0123456789ab/000001.json', '{ not json');
    a.gitHub.files.set('programs/p-0123456789ab/000002.json', serializeRevision(real));
    a.gitHub.files.set('programs/p-0123456789ab/notes.json', serializeRevision(real));
    await connect(a);
    expect(a.sync.state.get().unusableFiles.map(({ status }) => status)).toEqual([
      'malformed',
      'malformed',
      'malformed',
    ]);
    expect(a.programs.state.get().personal).toEqual([]);
  });

  it('imports a program that uses an exercise this version does not know, flagged as needing a newer app', async () => {
    const a = await openDevice();
    const base = revisionOf({ id: 1, revision: 1, parent: null });
    const day = base.program.days[0]!;
    const group = day.groups[0]!;
    const future: ProgramRevision = {
      ...base,
      program: {
        ...base.program,
        days: [
          {
            ...day,
            groups: [
              {
                ...group,
                exercises: [{ ...group.exercises[0]!, exerciseId: 'exercise-from-the-future' }],
              },
              ...day.groups.slice(1),
            ],
          },
          ...base.program.days.slice(1),
        ],
      },
    };
    a.gitHub.files.set(revisionPath(base), serializeRevision(future));
    await connect(a);
    await a.programs.load();
    const program = a.programs.personal(base.programId)!;
    expect(program.unknownExercises).toEqual(['exercise-from-the-future']);
    await expect(a.programs.activate(base.programId)).rejects.toThrow();
    // Still in the repository and on the device, untouched.
    expect(a.gitHub.files.get(revisionPath(base))).toBe(serializeRevision(future));
  });
});

describe('two devices that edit offline', () => {
  /** A and B both hold revisions 1 and 2 of one program. */
  async function twoDevices() {
    const a = await openDevice();
    const b = await openDevice({ gitHub: a.gitHub });
    const programId = await sharedProgram(a, b);
    await a.sync.disconnect();
    await b.sync.disconnect();
    return { a, b, programId };
  }

  it('cannot corrupt the chain: the first to synchronize wins, the other keeps all its work', async () => {
    const { a, b, programId } = await twoDevices();
    // A makes revisions 3 and 4. B makes its own revisions 3, 4 and 5.
    await a.programs.rename(programId, 'א3');
    await a.programs.rename(programId, 'א4');
    await b.programs.rename(programId, 'ב3');
    await b.programs.rename(programId, 'ב4');
    await b.programs.rename(programId, 'ב5');
    const aWork = lineage(a, programId).chain.slice(2);
    const bWork = lineage(b, programId).chain.slice(2);
    expect(aWork.map((r) => r.revision)).toEqual([3, 4]);
    expect(bWork.map((r) => r.revision)).toEqual([3, 4, 5]);

    // B synchronizes first.
    await connect(b);
    expect(programFiles(a.gitHub)).toHaveLength(5);
    // A, with a higher number of its own revisions than... fewer than B, tries next.
    await connect(a);
    await sync(a);

    // Nothing of A reached the repository, in particular not its revision 4.
    expect(programFiles(a.gitHub)).toHaveLength(5);
    expectChainsToBeValid(a.gitHub);
    expect(programWrites(a.gitHub).filter(({ url }) => url.includes('000004'))).toHaveLength(1);

    // A now shows B's program, as the head, and keeps its own two revisions apart.
    expect(head(a, programId).program.name.he).toBe('ב5');
    expect(head(a, programId).revisionId).toBe(head(b, programId).revisionId);
    expect(lineage(a, programId).diverged.map((r) => [r.revision, r.program.name.he])).toEqual([
      [3, 'א3'],
      [4, 'א4'],
    ]);
    expect(a.programs.personal(programId)!.conflict?.tips[0]?.program.name.he).toBe('א4');
    expect(a.sync.state.get().programsNeedingAttention).toBe(1);
    expect(lineage(a, programId).next).toBeNull();
  });

  it('does not upload revision 4 while revision 3 is in conflict, even though it has a higher number', async () => {
    const { a, b, programId } = await twoDevices();
    await a.programs.rename(programId, 'א3');
    await a.programs.rename(programId, 'א4');
    await b.programs.rename(programId, 'ב3');
    await connect(b);

    // A connects and pushes before it has pulled: its revision 3 is refused, revision 4 never sent.
    await connect(a);
    const attempts = programWrites(a.gitHub).map(({ url }) => url.match(/\/(\d{6})\.json/)?.[1]);
    expect(attempts.filter((number) => number === '000004')).toEqual([]);
    expect(attempts.filter((number) => number === '000003')).toHaveLength(2); // B's, then A's refused
    expect(programFiles(a.gitHub).filter(([path]) => path.endsWith('000004.json'))).toEqual([]);
    expectChainsToBeValid(a.gitHub);
  });

  it('keeps the local version as a new program, which is then uploaded like any other', async () => {
    const { a, b, programId } = await twoDevices();
    await a.programs.rename(programId, 'א3');
    await a.programs.rename(programId, 'א4');
    await b.programs.rename(programId, 'ב3');
    await connect(b);
    await connect(a);
    await sync(a);
    expect(a.programs.personal(programId)!.conflict).not.toBeNull();

    const [copyId] = await a.programs.keepLocalVersion(programId);
    await idle(a);
    await sync(a);
    // The old program is the repository's, again without a conflict; the copy has A's content.
    expect(a.programs.personal(programId)!.conflict).toBeNull();
    expect(head(a, programId).program.name.he).toBe('ב3');
    expect(head(a, copyId!).program.name.he).toBe('א4 (העתק מקומי)');
    expect(a.sync.state.get().programsNeedingAttention).toBe(0);
    expect(a.gitHub.files.has(`programs/${copyId}/000001.json`)).toBe(true);
    expectChainsToBeValid(a.gitHub);

    // The revisions that were set aside are still on the device and readable.
    const stored = await new LocalDatabase(a.databaseName).transaction(
      ['programRevisions'],
      'readonly',
      (store) => requestResult<unknown[]>(store('programRevisions').getAll()),
    );
    expect(stored.length).toBeGreaterThanOrEqual(6);
    // B receives both programs and never sees a conflict.
    await connect(b);
    await sync(b);
    expect(b.programs.state.get().personal).toHaveLength(2);
    expect(b.sync.state.get().programsNeedingAttention).toBe(0);
  });

  it('is never resolved by overwriting or deleting: the repository files stay exactly as they were', async () => {
    const { a, b, programId } = await twoDevices();
    await a.programs.rename(programId, 'א3');
    await b.programs.rename(programId, 'ב3');
    await connect(b);
    const snapshot = new Map(a.gitHub.files);
    await connect(a);
    await sync(a);
    await a.programs.keepLocalVersion(programId);
    await sync(a);
    for (const [path, content] of snapshot) expect(a.gitHub.files.get(path)).toBe(content);
  });

  it('adopts the repository head when the local device has nothing of its own to add', async () => {
    const { a, b, programId } = await twoDevices();
    await b.programs.rename(programId, 'רק ב');
    await connect(b);
    await connect(a);
    await sync(a);
    expect(head(a, programId).program.name.he).toBe('רק ב');
    expect(a.programs.personal(programId)!.conflict).toBeNull();
    expect(a.sync.state.get().programsNeedingAttention).toBe(0);
  });

  it('continues from the adopted head: a revision made after the conflict is uploaded', async () => {
    const { a, b, programId } = await twoDevices();
    await a.programs.rename(programId, 'א3');
    await b.programs.rename(programId, 'ב3');
    await connect(b);
    await connect(a);
    await sync(a);
    await a.programs.rename(programId, 'אחרי ההתנגשות');
    await sync(a);
    expect(a.gitHub.files.has(`programs/${programId}/000004.json`)).toBe(true);
    expectChainsToBeValid(a.gitHub);
    expect(a.programs.personal(programId)!.conflict).not.toBeNull();
  });
});

describe('a revision that disappears from the repository', () => {
  it('stays on the device, is flagged after the listing has had time to catch up, and can be uploaded again', async () => {
    const device = await openDevice();
    const programId = await device.programs.duplicate('ab', 'נמחקה');
    await connect(device);
    device.gitHub.files.delete(`programs/${programId}/000001.json`);
    device.gitHub.files.set('keep.json', '{}');
    device.clock.now += 11 * 60_000;
    await sync(device);
    expect(lineage(device, programId).tailIssue?.issue).toBe('removed');
    expect(head(device, programId).program.name.he).toBe('נמחקה');

    const [only] = lineage(device, programId).unconfirmed;
    await device.sync.retryRevision(only!.revisionId);
    await idle(device);
    await device.programs.load();
    expect(device.gitHub.files.has(`programs/${programId}/000001.json`)).toBe(true);
    expect(lineage(device, programId).tailIssue).toBeNull();
  });
});

describe('workout synchronization is unchanged', () => {
  it('still uploads a workout to its own path, and shows no program files', async () => {
    const device = await openDevice();
    device.clock.now += 60_000;
    await device.workout.start(ABC_ACTIVE, 'a');
    const session = await device.workout.finish();
    await connect(device);
    expect([...device.gitHub.files.keys()].filter((path) => path.startsWith('sessions/'))).toEqual([
      sessionPath(session),
    ]);
    expect(programFiles(device.gitHub)).toEqual([]);
    expect(device.sync.state.get().confirmed.has(session.id)).toBe(true);
  });
});
