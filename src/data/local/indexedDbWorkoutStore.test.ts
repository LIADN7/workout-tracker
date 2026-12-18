import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { toggleSet } from '../../domain/activeWorkout.ts';
import { StaleDraftError, UnreadableDraftError } from '../../domain/ports.ts';
import { uniqueDatabaseName } from '../../test/services.ts';
import { buildDraft, buildPlan, buildSession, START, testId } from '../../test/workouts.ts';
import { LocalDatabase, migrations, requestResult, type StoreName } from './database.ts';
import { IndexedDbPreferenceStore } from './indexedDbPreferenceStore.ts';
import { IndexedDbSyncStore } from './indexedDbSyncStore.ts';
import { IndexedDbWorkoutStore } from './indexedDbWorkoutStore.ts';

let name: string;
/** Every call opens its own connection, like a reloaded page or a second tab. */
const openStore = () => new IndexedDbWorkoutStore(new LocalDatabase(name));

const putRaw = (store: StoreName, record: unknown) =>
  new LocalDatabase(name).transaction([store], 'readwrite', (open) =>
    requestResult(open(store).put(record)),
  );

const outboxRecords = () =>
  new LocalDatabase(name).transaction(['outbox'], 'readonly', (open) =>
    requestResult<unknown[]>(open('outbox').getAll()),
  );

beforeEach(() => {
  name = uniqueDatabaseName();
});

describe('draft persistence', () => {
  it('has no draft in a new database', async () => {
    expect(await openStore().loadDraft()).toBeNull();
  });

  it('recovers the exact draft through a new connection', async () => {
    const store = openStore();
    await store.createDraft(buildDraft(), buildPlan());
    const changed = toggleSet(buildDraft(), 'machine-chest-press', 'set-1');
    expect(await store.saveDraft(changed, 1)).toBe(2);

    expect(await openStore().loadDraft()).toEqual({
      workout: changed,
      revision: 2,
      plan: buildPlan(),
    });
  });

  it('never replaces an existing draft with a new workout', async () => {
    await openStore().createDraft(buildDraft(), buildPlan());
    await expect(
      openStore().createDraft(buildDraft({ id: testId(2) }), buildPlan()),
    ).rejects.toThrow(StaleDraftError);
    expect((await openStore().loadDraft())?.workout.id).toBe(testId(1));
  });

  it('rejects a save based on an outdated revision and keeps the newer content', async () => {
    const store = openStore();
    await store.createDraft(buildDraft(), buildPlan());
    const newer = toggleSet(buildDraft(), 'machine-chest-press', 'set-1');
    await store.saveDraft(newer, 1);

    const outdated = toggleSet(buildDraft(), 'machine-chest-press', 'set-2');
    await expect(openStore().saveDraft(outdated, 1)).rejects.toThrow(StaleDraftError);
    expect((await store.loadDraft())?.workout).toEqual(newer);
  });

  it('reports an unreadable draft and keeps it until it is discarded', async () => {
    await putRaw('drafts', { slot: 'active', revision: 4, workout: { id: 'broken' } });
    const store = openStore();
    await expect(store.loadDraft()).rejects.toThrow(UnreadableDraftError);
    await expect(store.createDraft(buildDraft(), buildPlan())).rejects.toThrow(StaleDraftError);

    await store.discardDraft(null);
    expect(await store.loadDraft()).toBeNull();
  });

  it('discards only the workout that the user meant', async () => {
    const store = openStore();
    await store.createDraft(buildDraft({ id: testId(2) }), buildPlan());
    await expect(store.discardDraft(testId(1))).rejects.toThrow(StaleDraftError);
    await expect(store.discardDraft(null)).rejects.toThrow(StaleDraftError);
    expect((await store.loadDraft())?.workout.id).toBe(testId(2));

    await store.discardDraft(testId(2));
    expect(await store.loadDraft()).toBeNull();
    await expect(store.discardDraft(null)).rejects.toThrow(StaleDraftError);
  });
});

describe('completed sessions', () => {
  it('moves the draft to the sessions in one step', async () => {
    const store = openStore();
    await store.createDraft(buildDraft(), buildPlan());
    const session = buildSession({
      slots: { 'machine-chest-press': { kg: 40, reps: [12, 11, 10] } },
    });
    await store.completeDraft(session, 1);

    const reopened = openStore();
    expect(await reopened.loadDraft()).toBeNull();
    expect(await reopened.listSessions()).toEqual({ sessions: [session], unreadable: 0 });
    expect(await outboxRecords()).toEqual([{ sessionId: session.id, issue: null }]);
  });

  it('keeps the draft when the session cannot be stored', async () => {
    const store = openStore();
    await store.createDraft(buildDraft(), buildPlan());
    const invalid = { ...buildSession(), completedAt: 'never' };

    await expect(store.completeDraft(invalid, 1)).rejects.toThrow();
    expect((await store.loadDraft())?.workout.id).toBe(testId(1));
    expect((await store.listSessions()).sessions).toEqual([]);
    expect(await outboxRecords()).toEqual([]);
  });

  it('returns the first record when the same workout is completed again', async () => {
    const store = openStore();
    await store.createDraft(buildDraft(), buildPlan());
    const first = await store.completeDraft(buildSession({ minutes: 50 }), 1);

    expect(await store.completeDraft(buildSession({ minutes: 70 }), 1)).toEqual(first);
    expect((await store.listSessions()).sessions).toEqual([first]);
  });

  it('does not complete a workout that was discarded elsewhere', async () => {
    const store = openStore();
    await store.createDraft(buildDraft(), buildPlan());
    await openStore().discardDraft(testId(1));

    await expect(store.completeDraft(buildSession(), 1)).rejects.toThrow(StaleDraftError);
    expect((await store.listSessions()).sessions).toEqual([]);
  });

  it('does not complete a workout from outdated content', async () => {
    const store = openStore();
    await store.createDraft(buildDraft(), buildPlan());
    const newer = toggleSet(buildDraft(), 'machine-chest-press', 'set-1');
    await openStore().saveDraft(newer, 1);

    await expect(store.completeDraft(buildSession(), 1)).rejects.toThrow(StaleDraftError);
    expect((await store.loadDraft())?.workout).toEqual(newer);
    expect((await store.listSessions()).sessions).toEqual([]);
    expect(await outboxRecords()).toEqual([]);
  });

  it('lists newest first and counts unreadable records without deleting them', async () => {
    const older = buildSession({ id: testId(1) });
    const newer = buildSession({ id: testId(2), day: 'b', now: START + 86_400_000 });
    await putRaw('sessions', older);
    await putRaw('sessions', newer);
    await putRaw('sessions', { id: testId(3), schemaVersion: 99 });

    for (let pass = 0; pass < 2; pass += 1) {
      expect(await openStore().listSessions()).toEqual({
        sessions: [newer, older],
        unreadable: 1,
      });
    }
  });
});

describe('preferences', () => {
  it('round-trips values and returns undefined for unknown keys', async () => {
    const preferences = new IndexedDbPreferenceStore(new LocalDatabase(name));
    await preferences.write('timerMuted', true);
    expect(await preferences.read('timerMuted')).toBe(true);
    expect(await preferences.read('other')).toBeUndefined();
  });
});

describe('schema upgrades', () => {
  it('keeps every record when a database of an earlier version is upgraded', async () => {
    const session = buildSession({ id: testId(7) });
    const draft = buildDraft({ id: testId(8) });
    for (let version = 1; version <= migrations.length; version += 1) {
      const database = new LocalDatabase(`${name}-v${version}`, migrations.slice(0, version));
      await database.transaction(['sessions', 'drafts'], 'readwrite', async (store) => {
        await requestResult(store('sessions').add(session));
        await requestResult(store('drafts').add({ slot: 'active', revision: 3, workout: draft }));
      });
      await database.close();

      const upgraded = new IndexedDbWorkoutStore(new LocalDatabase(`${name}-v${version}`));
      expect((await upgraded.listSessions()).sessions).toEqual([session]);
      // A draft of the released app has no plan yet; it is recognised separately.
      expect(await upgraded.loadDraft()).toEqual({ workout: draft, revision: 3, plan: null });
      // Workouts from before synchronization existed are queued, not taken for synchronized.
      const sync = new IndexedDbSyncStore(new LocalDatabase(`${name}-v${version}`));
      expect((await sync.load()).outbox).toEqual([{ sessionId: session.id, issue: null }]);
    }
  });

  it('lets a newer version upgrade while an older connection is still open', async () => {
    const old = new LocalDatabase(name, migrations);
    await old.transaction(['sessions'], 'readwrite', (store) =>
      requestResult(store('sessions').add(buildSession())),
    );
    const next = new LocalDatabase(name, [...migrations, () => undefined]);
    const count = await next.transaction(['sessions'], 'readonly', (store) =>
      requestResult(store('sessions').count()),
    );
    expect(count).toBe(1);
  });
});
