import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalDatabase, requestResult } from '../data/local/database.ts';
import { parseSession, serializeSession, sessionPath } from '../domain/session.ts';
import type { WorkoutSession } from '../domain/session.ts';
import { FakeGitHub, TEST_TOKEN } from '../test/fakeGitHub.ts';
import { createTestServices } from '../test/services.ts';
import { ABC_ACTIVE, buildSession, START, testId } from '../test/workouts.ts';
import { backoffMs } from './backoff.ts';

// Integration tests with real services and IndexedDB (in memory) against a MOCK of GitHub.
// They prove the synchronization rules, not that the live API behaves the same way.

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  vi.useRealTimers();
});

type Device = Awaited<ReturnType<typeof openDevice>>;

/** A device (or a reloaded page, if the database name is reused) with loaded state. */
async function openDevice(options: Parameters<typeof createTestServices>[0] = {}) {
  const context = createTestServices(options);
  const { history, workout, sync } = context.services;
  await Promise.all([history.reload(), workout.load(), sync.load()]);
  return { ...context, history, workout, sync };
}

/** Settles everything that runs without timers. */
const idle = (device: Device) =>
  vi.waitFor(() => {
    const { connection, syncing } = device.sync.state.get();
    expect(connection).not.toBe('connecting');
    expect(syncing).toBe(false);
  });

async function connect(device: Device, token = TEST_TOKEN) {
  expect(await device.sync.connect(token)).toBeNull();
  await idle(device);
}

async function completeWorkout(device: Device, day = 'a'): Promise<WorkoutSession> {
  device.clock.now += 60_000;
  await device.workout.start(ABC_ACTIVE, day);
  device.clock.now += 45 * 60_000;
  const session = await device.workout.finish();
  // The sync service learns about it in the background: it is queued, or uploaded already.
  await vi.waitFor(() =>
    expect(
      device.sync.state.get().outbox.has(session.id) ||
        device.gitHub.files.has(sessionPath(session)),
    ).toBe(true),
  );
  return session;
}

const outbox = (device: Device) => Object.fromEntries(device.sync.state.get().outbox);
const pending = (session: WorkoutSession) => ({ sessionId: session.id, issue: null });

describe('without a connection', () => {
  it('keeps completed workouts locally as pending and sends nothing', async () => {
    const device = await openDevice();
    const session = await completeWorkout(device);
    expect(outbox(device)).toEqual({ [session.id]: pending(session) });
    await device.sync.online();
    await device.sync.sync();
    expect(device.gitHub.requests).toEqual([]);
  });

  it('shows a completed workout as pending before the bookkeeping is read again', async () => {
    const device = await openDevice();
    const session = buildSession();
    void device.sync.workoutCompleted(session.id);
    expect(outbox(device)).toEqual({ [session.id]: pending(session) });
  });

  it('remembers pending workouts after a reload', async () => {
    const before = await openDevice();
    const session = await completeWorkout(before);
    const after = await openDevice({ databaseName: before.databaseName });
    expect(outbox(after)).toEqual({ [session.id]: pending(session) });
    expect(after.history.sessions).toEqual([session]);
  });

  it('treats a workout without any bookkeeping as pending, never as synchronized', async () => {
    const device = await openDevice();
    const session = buildSession();
    await new LocalDatabase(device.databaseName).transaction(['sessions'], 'readwrite', (store) =>
      requestResult(store('sessions').add(session)),
    );
    await device.sync.load();
    expect(outbox(device)).toEqual({ [session.id]: pending(session) });
  });
});

describe('uploading', () => {
  it('stores each workout at its own path with exact content, oldest first', async () => {
    const device = await openDevice();
    const first = await completeWorkout(device, 'a');
    const second = await completeWorkout(device, 'b');
    await connect(device);

    expect([...device.gitHub.files.keys()]).toEqual([sessionPath(first), sessionPath(second)]);
    expect(device.gitHub.files.get(sessionPath(first))).toBe(serializeSession(first));
    expect(parseSession(device.gitHub.files.get(sessionPath(second)) ?? '')).toEqual(second);
    expect(outbox(device)).toEqual({});
    expect(device.sync.state.get()).toMatchObject({ connection: 'connected', problem: null });
    expect([...device.sync.state.get().confirmed].sort()).toEqual([first.id, second.id].sort());
  });

  it('confirms a write whose response was lost only after reading it back', async () => {
    const device = await openDevice();
    const session = await completeWorkout(device);
    expect(device.sync.state.get().confirmed.has(session.id)).toBe(false);
    device.gitHub.faults.push({ method: 'PUT', fault: 'lost-response' });
    await connect(device);
    // The file exists in the repository, but the app has no proof of it yet.
    expect(device.gitHub.files.has(sessionPath(session))).toBe(true);
    expect(device.sync.state.get().confirmed.has(session.id)).toBe(false);
    expect(outbox(device)).toEqual({ [session.id]: pending(session) });

    await vi.runOnlyPendingTimersAsync();
    await idle(device);
    expect(device.sync.state.get().confirmed.has(session.id)).toBe(true);
    expect(outbox(device)).toEqual({});
    expect(device.gitHub.sessions()).toHaveLength(1);
  });

  it('uploads a workout that is completed while connected', async () => {
    const device = await openDevice();
    await connect(device);
    const session = await completeWorkout(device);
    await vi.waitFor(() => expect(device.gitHub.files.has(sessionPath(session))).toBe(true));
    await idle(device);
    expect(outbox(device)).toEqual({});
  });

  it('writes strictly one at a time with a pause in between', async () => {
    const gitHub = new FakeGitHub();
    let active = 0;
    let peak = 0;
    const sleep = vi.fn(() => Promise.resolve());
    const device = await openDevice({
      gitHub,
      sleep,
      fetch: async (input, init) => {
        active += init?.method === 'PUT' ? 1 : 0;
        peak = Math.max(peak, active);
        try {
          return await gitHub.fetch(input, init);
        } finally {
          active -= init?.method === 'PUT' ? 1 : 0;
        }
      },
    });
    for (const day of ['a', 'b', 'c']) await completeWorkout(device, day);
    await connect(device);
    expect(gitHub.writes()).toHaveLength(3);
    expect(peak).toBe(1);
    expect(sleep.mock.calls).toEqual([[1000], [1000]]);
  });

  it('uploads one file when finishing is triggered twice', async () => {
    const device = await openDevice();
    await connect(device);
    await device.workout.start(ABC_ACTIVE, 'a');
    await Promise.all([device.workout.finish(), device.workout.finish()]);
    await vi.waitFor(() => expect(device.gitHub.files.size).toBe(1));
    await idle(device);
    expect(device.gitHub.writes()).toHaveLength(1);
  });
});

describe('interruptions', () => {
  it('recognizes its own file after the response to a successful write was lost', async () => {
    const device = await openDevice();
    const session = await completeWorkout(device);
    device.gitHub.faults.push({ method: 'PUT', fault: 'lost-response' });
    await connect(device);
    expect(device.gitHub.files.size).toBe(1);
    expect(outbox(device)).toEqual({ [session.id]: pending(session) });
    expect(device.sync.state.get().problem).toEqual({ kind: 'network', during: 'write' });

    await device.sync.sync();
    expect(outbox(device)).toEqual({});
    expect(device.sync.state.get().problem).toBeNull();
    expect(device.gitHub.files.size).toBe(1);
    expect(device.gitHub.writes()).toHaveLength(2);
  });

  it('retries by itself with growing waiting times until the network works', async () => {
    const device = await openDevice();
    const session = await completeWorkout(device);
    for (let n = 0; n < 2; n += 1) device.gitHub.faults.push({ method: 'PUT', fault: 'network' });
    await connect(device);
    const firstWait = (device.sync.state.get().retryAt ?? 0) - device.clock.now;
    expect(firstWait).toBeGreaterThanOrEqual(4000);

    device.clock.now += firstWait;
    vi.advanceTimersByTime(firstWait);
    await vi.waitFor(() => expect(device.gitHub.writes()).toHaveLength(2));
    await idle(device);
    const secondWait = (device.sync.state.get().retryAt ?? 0) - device.clock.now;
    expect(secondWait).toBeGreaterThan(firstWait);

    vi.advanceTimersByTime(secondWait);
    await vi.waitFor(() => expect(device.gitHub.files.has(sessionPath(session))).toBe(true));
    await idle(device);
    expect(outbox(device)).toEqual({});
  });

  it('synchronizes immediately when the network returns', async () => {
    const device = await openDevice();
    await completeWorkout(device);
    device.gitHub.faults.push({ method: 'PUT', fault: 'network' });
    await connect(device);
    await device.sync.online();
    expect(outbox(device)).toEqual({});
  });

  it('continues with the remaining workouts after a reload in the middle', async () => {
    const before = await openDevice();
    const sessions = [];
    for (const day of ['a', 'b', 'c']) sessions.push(await completeWorkout(before, day));
    before.gitHub.faults.push(
      { method: 'PUT', fault: { status: 200 } },
      { method: 'PUT', fault: 'lost-response' },
    );
    // The first write gets a useless answer, so nothing may be assumed about it.
    await connect(before);
    expect(Object.keys(outbox(before))).toHaveLength(3);
    before.sync.disconnect();

    const after = await openDevice({ databaseName: before.databaseName, gitHub: before.gitHub });
    await connect(after);
    after.sync.disconnect();
    const last = await openDevice({ databaseName: before.databaseName, gitHub: before.gitHub });
    await connect(last);
    expect(outbox(last)).toEqual({});
    expect([...last.gitHub.files.keys()].sort()).toEqual(sessions.map(sessionPath).sort());
  });

  it('stops all activity on disconnect and forgets the token', async () => {
    const device = await openDevice();
    const session = await completeWorkout(device);
    device.gitHub.faults.push({ method: 'PUT', fault: 'network' });
    await connect(device);
    device.sync.disconnect();
    const count = device.gitHub.requests.length;

    vi.advanceTimersByTime(60 * 60_000);
    await device.sync.sync();
    await device.sync.online();
    expect(device.gitHub.requests).toHaveLength(count);
    expect(device.sync.state.get()).toMatchObject({ connection: 'disconnected', retryAt: null });
    expect(outbox(device)).toEqual({ [session.id]: pending(session) });
  });

  it('works after disconnecting and reconnecting during a running sync', async () => {
    const device = await openDevice();
    await completeWorkout(device);
    await device.sync.connect(TEST_TOKEN);
    device.sync.disconnect();
    await connect(device);
    await vi.waitFor(() => expect(device.gitHub.files.size).toBe(1));
    await vi.waitFor(() => expect(outbox(device)).toEqual({}));
  });
});

describe('conflicts', () => {
  it('keeps both versions when the repository has different content for the same id', async () => {
    const device = await openDevice();
    const session = await completeWorkout(device);
    const other = serializeSession({ ...session, completedAt: session.startedAt });
    device.gitHub.files.set(sessionPath(session), other);
    await connect(device);

    expect(outbox(device)).toEqual({ [session.id]: { sessionId: session.id, issue: 'conflict' } });
    expect(device.gitHub.files.get(sessionPath(session))).toBe(other);
    expect(device.history.sessions).toEqual([session]);
    expect(device.sync.state.get().problem).toBeNull();
  });

  it('never sends a conflicting workout again on its own and resolves once contents match', async () => {
    const device = await openDevice();
    const session = await completeWorkout(device);
    device.gitHub.files.set(sessionPath(session), '{"not":"a workout"}');
    await connect(device);
    const writes = device.gitHub.writes().length;
    await device.sync.sync();
    expect(device.gitHub.writes()).toHaveLength(writes);

    device.gitHub.files.set(sessionPath(session), serializeSession(session));
    await device.sync.retry(session.id);
    expect(outbox(device)).toEqual({});
  });

  it('reports an unreadable file in its place and still uploads the others', async () => {
    const gitHub = new FakeGitHub();
    const device = await openDevice({
      gitHub,
      fetch: async (input, init) => {
        const response = await gitHub.fetch(input, init);
        const isBlocked = String(input).includes(blockedPath) && init?.method !== 'PUT';
        if (!isBlocked || !response.ok) return response;
        const body = { ...((await response.json()) as object), content: '/w==' };
        return Response.json(body);
      },
    });
    const blocked = await completeWorkout(device, 'a');
    const blockedPath = `/contents/${sessionPath(blocked)}`;
    const other = await completeWorkout(device, 'b');
    gitHub.files.set(sessionPath(blocked), 'not text');
    await connect(device);
    expect(outbox(device)).toEqual({
      [blocked.id]: { sessionId: blocked.id, issue: 'conflict' },
    });
    expect(gitHub.files.get(sessionPath(other))).toBe(serializeSession(other));
    expect(device.sync.state.get().problem).toBeNull();
  });

  it('accepts the same workout regardless of JSON formatting', async () => {
    const device = await openDevice();
    const session = await completeWorkout(device);
    const entries = Object.entries(JSON.parse(serializeSession(session)) as object).reverse();
    device.gitHub.files.set(sessionPath(session), JSON.stringify(Object.fromEntries(entries)));
    await connect(device);
    expect(outbox(device)).toEqual({});
  });

  it('detects that a synchronized file was changed in the repository', async () => {
    const device = await openDevice();
    const session = await completeWorkout(device);
    await connect(device);
    device.gitHub.files.set(
      sessionPath(session),
      serializeSession({ ...session, completedAt: session.startedAt }),
    );
    await device.sync.sync();
    expect(outbox(device)[session.id]?.issue).toBe('conflict');
    expect(device.history.sessions).toEqual([session]);
  });

  it('reports a file removed from the repository and uploads it only on request', async () => {
    const device = await openDevice();
    device.gitHub.files.set('README.md', '# data');
    const session = await completeWorkout(device);
    await connect(device);
    device.gitHub.files.delete(sessionPath(session));

    // Listings may lag behind writes, so a very recent file is not reported yet.
    await device.sync.sync();
    expect(outbox(device)).toEqual({});

    device.clock.now += 11 * 60_000;
    await device.sync.sync();
    await device.sync.sync();
    expect(outbox(device)[session.id]?.issue).toBe('removed');
    expect([...device.gitHub.files.keys()]).toEqual(['README.md']);
    expect(device.history.sessions).toEqual([session]);

    await device.sync.retry(session.id);
    expect(device.gitHub.files.has(sessionPath(session))).toBe(true);
    expect(outbox(device)).toEqual({});
  });

  it('treats 409 without a file as temporary and 422 without a file as rejected', async () => {
    const device = await openDevice();
    const session = await completeWorkout(device);
    device.gitHub.faults.push(
      { method: 'PUT', fault: { status: 409 } },
      { method: 'PUT', fault: { status: 422 } },
    );
    await connect(device);
    expect(outbox(device)).toEqual({ [session.id]: pending(session) });
    expect(device.sync.state.get().retryAt).not.toBeNull();

    await device.sync.sync();
    expect(outbox(device)[session.id]?.issue).toBe('rejected');
    await device.sync.retry(session.id);
    expect(outbox(device)).toEqual({});
  });
});

describe('access problems', () => {
  it('drops a rejected token and keeps the data pending', async () => {
    const device = await openDevice();
    await connect(device);
    device.gitHub.validToken = 'revoked';
    const session = await completeWorkout(device);
    await vi.waitFor(() =>
      expect(device.sync.state.get()).toMatchObject({
        connection: 'disconnected',
        problem: { kind: 'unauthorized', during: 'write' },
        retryAt: null,
      }),
    );
    const count = device.gitHub.requests.length;
    vi.advanceTimersByTime(60 * 60_000);
    await device.sync.resumed();
    expect(device.gitHub.requests).toHaveLength(count);
    expect(outbox(device)).toEqual({ [session.id]: pending(session) });
  });

  it('does not retry a missing write permission until the user asks', async () => {
    const device = await openDevice();
    const session = await completeWorkout(device);
    device.gitHub.faults.push({ method: 'PUT', fault: { status: 403 } });
    await connect(device);
    expect(device.sync.state.get()).toMatchObject({
      connection: 'connected',
      problem: { kind: 'forbidden', during: 'write' },
      retryAt: null,
    });
    const count = device.gitHub.requests.length;
    await device.sync.online();
    await device.sync.resumed();
    vi.advanceTimersByTime(60 * 60_000);
    expect(device.gitHub.requests).toHaveLength(count);

    await device.sync.sync();
    expect(device.gitHub.files.has(sessionPath(session))).toBe(true);
  });

  it('waits exactly as long as a rate limit demands', async () => {
    const device = await openDevice();
    await completeWorkout(device);
    device.gitHub.faults.push({
      method: 'PUT',
      fault: { status: 403, headers: { 'Retry-After': '900' } },
    });
    await connect(device);
    const count = device.gitHub.requests.length;
    expect(device.sync.state.get()).toMatchObject({
      problem: { kind: 'rate-limited' },
      retryAt: device.clock.now + 900_000,
    });
    await device.sync.online();
    vi.advanceTimersByTime(899_000);
    expect(device.gitHub.requests).toHaveLength(count);

    device.clock.now += 900_000;
    vi.advanceTimersByTime(1000);
    await vi.waitFor(() => expect(outbox(device)).toEqual({}));
  });

  it.each([
    ['an invalid token', (gitHub: FakeGitHub) => (gitHub.validToken = 'other'), 'unauthorized'],
    ['a public repository', (gitHub: FakeGitHub) => (gitHub.isPrivate = false), 'not-private'],
    [
      'an invisible repository',
      (gitHub: FakeGitHub) => gitHub.faults.push({ method: 'GET', fault: { status: 404 } }),
      'not-found',
    ],
    [
      'a broken connection',
      (gitHub: FakeGitHub) => gitHub.faults.push({ method: 'GET', fault: 'network' }),
      'network',
    ],
  ])('refuses to connect with %s', async (_case, prepare, kind) => {
    const device = await openDevice();
    await completeWorkout(device);
    prepare(device.gitHub);
    await connect(device);
    expect(device.sync.state.get()).toMatchObject({
      connection: 'disconnected',
      problem: { kind, during: 'connect' },
    });
    expect(device.gitHub.writes()).toEqual([]);
  });

  it('reports unusable token text without any request', async () => {
    const device = await openDevice();
    expect(await device.sync.connect('ghp_classic')).toBe('classic');
    expect(device.gitHub.requests).toEqual([]);
  });
});

describe('local storage problems', () => {
  it('continues by itself once the storage can be read again', async () => {
    const database = new LocalDatabase('test-sync-storage');
    const device = await openDevice({ database });
    await connect(device);
    vi.spyOn(database, 'transaction').mockRejectedValueOnce(new Error('busy'));
    await device.sync.load();
    expect(device.sync.state.get()).toMatchObject({
      loaded: false,
      problem: { kind: 'local-storage' },
    });

    const session = await completeWorkout(device);
    await vi.waitFor(() => expect(device.gitHub.files.has(sessionPath(session))).toBe(true));
    await idle(device);
    expect(device.sync.state.get()).toMatchObject({ loaded: true, problem: null });
  });
});

describe('downloading', () => {
  it('brings workouts from one device to another', async () => {
    const phone = await openDevice();
    const session = await completeWorkout(phone);
    await connect(phone);

    const tablet = await openDevice({ gitHub: phone.gitHub });
    await connect(tablet);
    expect(tablet.history.sessions).toEqual([session]);
    expect(outbox(tablet)).toEqual({});

    const reloaded = await openDevice({ databaseName: tablet.databaseName });
    expect(reloaded.history.sessions).toEqual([session]);
  });

  it('downloads every file exactly once and uses conditional requests afterwards', async () => {
    const gitHub = new FakeGitHub();
    for (let n = 1; n <= 12; n += 1) {
      const session = buildSession({ id: testId(n), now: START + n * 86_400_000 });
      gitHub.files.set(sessionPath(session), serializeSession(session));
    }
    const device = await openDevice({ gitHub });
    await connect(device);
    expect(device.history.sessions).toHaveLength(12);
    const blobs = () => gitHub.requests.filter(({ url }) => url.includes('/git/blobs/')).length;
    expect(blobs()).toBe(12);

    await device.sync.sync();
    expect(blobs()).toBe(12);
    expect(gitHub.requests.at(-1)?.headers['if-none-match']).toBeTruthy();
  });

  it('keeps what was downloaded before an interruption and fetches only the rest', async () => {
    const gitHub = new FakeGitHub();
    for (let n = 1; n <= 8; n += 1) {
      const session = buildSession({ id: testId(n), now: START + n * 86_400_000 });
      gitHub.files.set(sessionPath(session), serializeSession(session));
    }
    let blobs = 0;
    const device = await openDevice({
      gitHub,
      fetch: (input, init) => {
        if (String(input).includes('/git/blobs/') && (blobs += 1) === 7) {
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        return gitHub.fetch(input, init);
      },
    });
    await connect(device);
    expect(device.sync.state.get().problem).toEqual({ kind: 'network', during: 'read' });
    expect(device.history.sessions).toHaveLength(5);

    await device.sync.sync();
    expect(device.history.sessions).toHaveLength(8);
    expect(blobs).toBe(5 + 3 + 3);
  });

  it('reports malformed and newer files without importing, changing or refetching them', async () => {
    const good = buildSession({ id: testId(1) });
    const moved = buildSession({ id: testId(2) });
    const gitHub = new FakeGitHub();
    gitHub.files.set(sessionPath(good), serializeSession(good));
    gitHub.files.set('sessions/2020/01/wrong-place.json', serializeSession(moved));
    gitHub.files.set('sessions/2026/03/broken.json', '{ "schemaVersion": 1, ');
    gitHub.files.set(
      'sessions/2026/03/script.json',
      serializeSession(good).replace('"schemaVersion": 1', '"schemaVersion": 1, "html": "<img>"'),
    );
    gitHub.files.set('sessions/2026/03/newer.json', '{ "schemaVersion": 2, "new": true }');
    const before = new Map(gitHub.files);

    const device = await openDevice({ gitHub });
    await connect(device);
    expect(device.history.sessions).toEqual([good]);
    expect(device.sync.state.get().unusableFiles.map(({ path, status }) => [path, status])).toEqual(
      [
        ['sessions/2020/01/wrong-place.json', 'malformed'],
        ['sessions/2026/03/broken.json', 'malformed'],
        ['sessions/2026/03/newer.json', 'unsupported'],
        ['sessions/2026/03/script.json', 'malformed'],
      ],
    );
    expect(gitHub.files).toEqual(before);
    expect(device.sync.state.get().problem).toBeNull();

    const count = gitHub.requests.length;
    await device.sync.sync();
    expect(gitHub.requests).toHaveLength(count + 1);
  });
});

describe('when the app becomes visible again', () => {
  it('synchronizes at most once a minute unless something is pending', async () => {
    const device = await openDevice();
    await connect(device);
    const count = device.gitHub.requests.length;
    await device.sync.resumed();
    expect(device.gitHub.requests).toHaveLength(count);
    device.clock.now += 61_000;
    await device.sync.resumed();
    expect(device.gitHub.requests.length).toBeGreaterThan(count);
  });

  it('uploads a workout that another tab completed', async () => {
    const connected = await openDevice();
    await connect(connected);
    const other = await openDevice({ databaseName: connected.databaseName });
    const session = await completeWorkout(other);
    await connected.sync.resumed();
    expect(connected.gitHub.files.has(sessionPath(session))).toBe(true);
  });
});

describe('backoff', () => {
  it('grows to five minutes and varies by at most 20%', () => {
    const middle = (n: number) => backoffMs(n, () => 0.5);
    expect([1, 2, 3, 4, 5, 50].map(middle)).toEqual([5000, 15000, 45000, 120000, 300000, 300000]);
    expect(backoffMs(1, () => 0)).toBe(4000);
    expect(backoffMs(1, () => 1)).toBe(6000);
  });
});
