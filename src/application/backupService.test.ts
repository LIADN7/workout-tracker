import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalDatabase, requestResult } from '../data/local/database.ts';
import { parseBackup } from '../domain/backup.ts';
import { sessionPath, serializeSession, type WorkoutSession } from '../domain/session.ts';
import { FakeGitHub, TEST_TOKEN } from '../test/fakeGitHub.ts';
import { createTestServices } from '../test/services.ts';
import { buildSession, testId } from '../test/workouts.ts';

// Integration tests: real services and IndexedDB (in memory); GitHub is the MOCK.

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  vi.useRealTimers();
});

async function openDevice(options: Parameters<typeof createTestServices>[0] = {}) {
  const context = createTestServices(options);
  const { history, workout, sync } = context.services;
  await Promise.all([history.reload(), workout.load(), sync.load()]);
  return context;
}
type Device = Awaited<ReturnType<typeof openDevice>>;

async function addSessions(device: Device, sessions: WorkoutSession[], pending = true) {
  await new LocalDatabase(device.databaseName).transaction(
    ['sessions', 'outbox'],
    'readwrite',
    async (store) => {
      for (const session of sessions) {
        await requestResult(store('sessions').add(session));
        if (pending) {
          await requestResult(store('outbox').put({ sessionId: session.id, issue: null }));
        }
      }
    },
  );
  await device.services.history.reload();
  await device.services.sync.load();
}

const idle = (device: Device) =>
  vi.waitFor(() => {
    const { connection, syncing } = device.services.sync.state.get();
    expect(connection).not.toBe('connecting');
    expect(syncing).toBe(false);
  });

const one = buildSession({ id: testId(1), day: 'a', slots: { 'machine-chest-press': { kg: 40 } } });
const two = buildSession({ id: testId(2), day: 'b' });

describe('export', () => {
  it('includes every completed workout, marks the unsynchronized ones and holds no token', async () => {
    const device = await openDevice();
    await addSessions(device, [one, two]);
    expect(await device.services.sync.connect(TEST_TOKEN)).toBeNull();
    device.services.sync.disconnect();

    const file = await device.services.backup.createExport();
    expect(file).toMatchObject({
      fileName: 'workout-tracker-backup-2026-03-10.json',
      sessions: 2,
      notSynchronized: 2,
      unreadable: 0,
    });
    expect(parseBackup(file.content).sessions).toEqual([two, one]);
    expect(file.content).not.toContain(TEST_TOKEN);
    expect(file.content).not.toMatch(/github_pat_|Authorization|Bearer/);
    // Nothing was sent anywhere while exporting.
    expect(device.gitHub.requests.filter((r) => r.method !== 'GET')).toEqual([]);
  });

  it('reports synchronized workouts as such', async () => {
    const device = await openDevice();
    await addSessions(device, [one]);
    expect(await device.services.sync.connect(TEST_TOKEN)).toBeNull();
    await idle(device);
    const file = await device.services.backup.createExport();
    expect(file.notSynchronized).toBe(0);
    expect(JSON.parse(file.content)).toMatchObject({ notSynchronized: [] });
  });
});

describe('restore', () => {
  it('brings back every workout after the browser storage was cleared', async () => {
    const before = await openDevice();
    await addSessions(before, [one, two]);
    const { content } = await before.services.backup.createExport();

    const after = await openDevice(); // A new, empty database.
    const preview = await after.services.backup.preview(content);
    expect(preview).toMatchObject({ added: 2, identical: 0, conflicts: 0, invalid: 0 });
    const outcome = await after.services.backup.restore(preview);
    expect(outcome).toMatchObject({ identical: 0, conflicts: 0 });
    expect([...outcome.added].sort()).toEqual([one.id, two.id]);
    expect(after.services.history.sessions).toEqual([two, one]);
    await vi.waitFor(() => expect(after.services.sync.state.get().outbox.size).toBe(2));
  });

  it('never duplicates a workout when the same file is restored again', async () => {
    const device = await openDevice();
    await addSessions(device, [one]);
    const { content } = await device.services.backup.createExport();
    const preview = await device.services.backup.preview(content);
    expect(preview).toMatchObject({ added: 0, identical: 1 });
    expect(await device.services.backup.restore(preview)).toEqual({
      added: [],
      identical: 1,
      conflicts: 0,
      programs: { added: 0, identical: 0, conflicts: 0, unlinked: 0 },
    });
    expect(device.services.history.sessions).toEqual([one]);
  });

  it('keeps the local version when the file has different content for the same id', async () => {
    const device = await openDevice();
    await addSessions(device, [one]);
    const changed = { ...two, id: one.id, localDate: one.localDate };
    const other = await openDevice();
    await addSessions(other, [changed]);
    const { content } = await other.services.backup.createExport();

    const preview = await device.services.backup.preview(content);
    expect(preview).toMatchObject({ added: 0, conflicts: 1 });
    expect(await device.services.backup.restore(preview)).toMatchObject({ conflicts: 1 });
    expect(device.services.history.sessions).toEqual([one]);
  });

  it('uploads restored workouts once, and recognizes ones the repository already has', async () => {
    const gitHub = new FakeGitHub();
    gitHub.files.set(sessionPath(one), serializeSession(one));
    const source = await openDevice();
    await addSessions(source, [one, two]);
    const { content } = await source.services.backup.createExport();

    const device = await openDevice({ gitHub });
    expect(await device.services.sync.connect(TEST_TOKEN)).toBeNull();
    await idle(device); // Downloads `one` from the repository.
    const preview = await device.services.backup.preview(content);
    expect(preview).toMatchObject({ added: 1, identical: 1 });
    await device.services.backup.restore(preview);
    await vi.waitFor(() => expect(gitHub.files.has(sessionPath(two))).toBe(true));
    await idle(device);

    // Restoring and synchronizing again changes nothing.
    await device.services.backup.restore(await device.services.backup.preview(content));
    await device.services.sync.sync();
    expect(
      gitHub
        .sessions()
        .map(([path]) => path)
        .sort(),
    ).toEqual([sessionPath(one), sessionPath(two)].sort());
    expect(gitHub.requests.filter((r) => r.method === 'PUT')).toHaveLength(1);
    expect(device.services.sync.state.get().outbox.size).toBe(0);
  });
});
