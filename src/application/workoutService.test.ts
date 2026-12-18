import { describe, expect, it, vi } from 'vitest';
import { setExerciseWeight, toggleSet, workingWeight } from '../domain/activeWorkout.ts';
import { StaleDraftError } from '../domain/ports.ts';
import { LocalDatabase } from '../data/local/database.ts';
import { holdWrites } from '../test/heldWrites.ts';
import { createTestServices } from '../test/services.ts';
import { ABC_ACTIVE } from '../test/workouts.ts';

async function ready(options: Parameters<typeof createTestServices>[0] = {}) {
  const context = createTestServices(options);
  await Promise.all([context.services.history.reload(), context.services.workout.load()]);
  return context;
}

const activeWorkout = ({ services }: Awaited<ReturnType<typeof ready>>) => {
  const state = services.workout.state.get();
  if (state.status !== 'active') throw new Error(`Expected an active workout: ${state.status}`);
  return state.workout;
};

/** Waits for background saves: a fresh page must then see the expected number of sets. */
const expectStored = (databaseName: string, completed: number) =>
  vi.waitFor(async () => {
    const page = await ready({ databaseName });
    const sets = activeWorkout(page).groups.flatMap((g) => g.exercises.flatMap((e) => e.sets));
    expect(sets.filter((set) => set.completed)).toHaveLength(completed);
  });

describe('WorkoutService', () => {
  it('resumes the same workout with all changes after a reload', async () => {
    const page = await ready();
    const { workout } = page.services;
    await workout.start(ABC_ACTIVE, 'a');
    const { id } = activeWorkout(page);
    workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-2'));
    await expectStored(page.databaseName, 2);

    expect(activeWorkout(await ready({ databaseName: page.databaseName })).id).toBe(id);
  });

  it('keeps the running workout when another one is started', async () => {
    const page = await ready();
    await page.services.workout.start(ABC_ACTIVE, 'a');
    const { id } = activeWorkout(page);
    await page.services.workout.start(ABC_ACTIVE, 'b');
    expect(activeWorkout(page).id).toBe(id);
  });

  it('shows the stored workout when another tab started one first', async () => {
    const first = await ready();
    const second = await ready({ databaseName: first.databaseName });
    await first.services.workout.start(ABC_ACTIVE, 'a');
    await second.services.workout.start(ABC_ACTIVE, 'b');
    expect(activeWorkout(second)).toEqual(activeWorkout(first));
  });

  it('creates exactly one session when finishing is triggered repeatedly', async () => {
    const page = await ready();
    const { workout, history } = page.services;
    await workout.start(ABC_ACTIVE, 'a');
    const [first, second] = await Promise.all([workout.finish(), workout.finish()]);
    expect(second).toEqual(first);
    await expect(workout.finish()).rejects.toThrow();

    await history.reload();
    expect(history.sessions).toEqual([first]);
    expect(workout.state.get()).toEqual({ status: 'none' });
  });

  it('includes changes made immediately before finishing', async () => {
    const page = await ready();
    const { workout } = page.services;
    await workout.start(ABC_ACTIVE, 'a');
    workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    const session = await workout.finish();
    expect(session.groups[0]?.exercises[0]?.sets[0]?.completed).toBe(true);
  });

  it('does not create a second record when two tabs finish the same workout', async () => {
    const first = await ready();
    await first.services.workout.start(ABC_ACTIVE, 'a');
    const second = await ready({ databaseName: first.databaseName });
    first.clock.now += 60_000;
    second.clock.now += 120_000;

    const session = await first.services.workout.finish();
    expect(await second.services.workout.finish()).toEqual(session);
    expect(second.services.history.sessions).toEqual([session]);
  });

  it('never finishes from a window that has not seen the latest sets', async () => {
    const first = await ready();
    await first.services.workout.start(ABC_ACTIVE, 'a');
    const second = await ready({ databaseName: first.databaseName });
    second.services.workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    await expectStored(first.databaseName, 1);

    await expect(first.services.workout.finish()).rejects.toThrow(StaleDraftError);
    expect(activeWorkout(first)).toEqual(activeWorkout(second));
    expect(first.services.history.sessions).toEqual([]);

    const session = await first.services.workout.finish();
    expect(session.groups[0]?.exercises[0]?.sets[0]?.completed).toBe(true);
  });

  it('never discards a workout that another window started meanwhile', async () => {
    const first = await ready();
    await first.services.workout.start(ABC_ACTIVE, 'a');
    const second = await ready({ databaseName: first.databaseName });
    await second.services.workout.finish();
    await second.services.workout.start(ABC_ACTIVE, 'b');

    await expect(first.services.workout.discard()).rejects.toThrow(StaleDraftError);
    expect(activeWorkout(first)).toEqual(activeWorkout(second));
    expect(first.services.history.sessions).toHaveLength(1);
  });

  it('keeps a set that is tapped while the app is still re-reading the stored workout', async () => {
    const page = await ready();
    const { workout } = page.services;
    await workout.start(ABC_ACTIVE, 'a');

    const refreshing = workout.refresh();
    workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    await refreshing;
    expect(activeWorkout(page).groups[0]?.exercises[0]?.sets[0]?.completed).toBe(true);
    await expectStored(page.databaseName, 1);
  });

  it('keeps a workout that is started while the app is still re-reading storage', async () => {
    const page = await ready();
    const { workout } = page.services;
    await Promise.all([workout.refresh(), workout.start(ABC_ACTIVE, 'a')]);
    expect(activeWorkout(page).day.id).toBe('a');
  });

  it('shows changes from another window when the app is opened again', async () => {
    const first = await ready();
    await first.services.workout.start(ABC_ACTIVE, 'a');
    const second = await ready({ databaseName: first.databaseName });
    second.services.workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    await expectStored(first.databaseName, 1);
    await first.services.workout.refresh();
    expect(activeWorkout(first)).toEqual(activeWorkout(second));
  });

  it('keeps showing the workout when re-reading it fails once', async () => {
    const database = new LocalDatabase('test-failing-refresh');
    const page = await ready({ database });
    await page.services.workout.start(ABC_ACTIVE, 'a');
    const before = activeWorkout(page);
    vi.spyOn(database, 'transaction').mockRejectedValueOnce(new Error('busy'));
    await page.services.workout.refresh();
    expect(activeWorkout(page)).toEqual(before);
  });

  it('shows the complete history after finishing although it could not be read before', async () => {
    const first = await ready();
    await first.services.workout.start(ABC_ACTIVE, 'a');
    await first.services.workout.finish();

    const database = new LocalDatabase(first.databaseName);
    const { services } = createTestServices({ database });
    const failure = vi.spyOn(database, 'transaction').mockRejectedValue(new Error('busy'));
    await services.history.reload();
    expect(services.history.state.get()).toEqual({ status: 'failed' });
    failure.mockRestore();

    await services.workout.load();
    await services.workout.start(ABC_ACTIVE, 'b');
    await services.workout.finish();
    await vi.waitFor(() => expect(services.history.sessions).toHaveLength(2));
  });

  it('adopts the stored state instead of overwriting changes from another tab', async () => {
    const first = await ready();
    await first.services.workout.start(ABC_ACTIVE, 'a');
    const second = await ready({ databaseName: first.databaseName });
    first.services.workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    await expectStored(first.databaseName, 1);

    second.services.workout.update((current) => toggleSet(current, 'pec-deck-fly', 'set-1'));
    await vi.waitFor(() => expect(activeWorkout(second)).toEqual(activeWorkout(first)));
  });

  it('suggests the last recorded weight without recording it', async () => {
    const page = await ready();
    const { workout } = page.services;
    await workout.start(ABC_ACTIVE, 'a');
    workout.update((current) =>
      toggleSet(
        setExerciseWeight(current, 'machine-chest-press', { kind: 'external', kg: 42.5 }),
        'machine-chest-press',
        'set-1',
      ),
    );
    await workout.finish();

    page.clock.now += 86_400_000;
    await workout.start(ABC_ACTIVE, 'a');
    const exercise = activeWorkout(page).groups[0]?.exercises[0];
    expect(exercise?.weight).toBeNull();
    expect(exercise && workingWeight(exercise)).toEqual({
      weight: { kind: 'external', kg: 42.5 },
      source: 'suggested',
    });
  });

  it('leaves no trace of a discarded workout', async () => {
    const page = await ready();
    await page.services.workout.start(ABC_ACTIVE, 'a');
    page.services.workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    await page.services.workout.discard();

    const reloaded = await ready({ databaseName: page.databaseName });
    expect(reloaded.services.workout.state.get()).toEqual({ status: 'none' });
    expect(reloaded.services.history.sessions).toEqual([]);
  });

  it('keeps unsaved changes on screen, reports the failure and saves them with the next change', async () => {
    const database = new LocalDatabase('test-failing-save');
    const page = await ready({ database });
    const { workout } = page.services;
    await workout.start(ABC_ACTIVE, 'a');

    const failure = vi.spyOn(database, 'transaction').mockRejectedValueOnce(new Error('full'));
    workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    await vi.waitFor(() => expect(workout.state.get()).toMatchObject({ save: 'failed' }));
    failure.mockRestore();

    workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-2'));
    await vi.waitFor(() => expect(workout.state.get()).toMatchObject({ save: 'saved' }));
    await expectStored('test-failing-save', 2);
  });

  it('keeps the workout active when completing it fails', async () => {
    const database = new LocalDatabase('test-failing-finish');
    const page = await ready({ database });
    const { workout } = page.services;
    await workout.start(ABC_ACTIVE, 'a');
    vi.spyOn(database, 'transaction').mockRejectedValueOnce(new Error('full'));

    await expect(workout.finish()).rejects.toThrow('full');
    const { id } = activeWorkout(page);
    expect((await workout.finish()).id).toBe(id);
  });

  it('reports unavailable storage instead of starting an unsafe workout', async () => {
    const database = new LocalDatabase('test-unavailable');
    vi.spyOn(database, 'transaction').mockRejectedValue(new Error('blocked'));
    const { services } = await ready({ database });
    expect(services.workout.state.get()).toEqual({ status: 'unavailable' });
    expect(services.history.state.get()).toEqual({ status: 'failed' });
  });

  describe('with slow storage', () => {
    const slowPage = async () => {
      const databaseName = `test-slow-${crypto.randomUUID()}`;
      const database = new LocalDatabase(databaseName);
      const page = await ready({ database });
      await page.services.workout.start(ABC_ACTIVE, 'a');
      return { ...page, database, databaseName, held: holdWrites(database) };
    };
    const savedSets = async (databaseName: string) => {
      const page = await ready({ databaseName });
      const sets = activeWorkout(page).groups.flatMap((g) => g.exercises.flatMap((e) => e.sets));
      return sets.filter((set) => set.completed).length;
    };

    it('says "saved" only after the storage transaction has committed', async () => {
      const page = await slowPage();
      const { workout } = page.services;
      workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));

      expect(workout.state.get()).toMatchObject({ save: 'saving' });
      expect(workout.hasUnsavedChanges()).toBe(true);
      expect(await savedSets(page.databaseName)).toBe(0);

      page.held.release();
      await vi.waitFor(() => expect(workout.state.get()).toMatchObject({ save: 'saved' }));
      expect(workout.hasUnsavedChanges()).toBe(false);
      expect(await savedSets(page.databaseName)).toBe(1);
    });

    it('stores every value of edits made while an earlier save is still running', async () => {
      const page = await slowPage();
      const { workout } = page.services;
      workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
      workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-2'));
      workout.update((current) =>
        setExerciseWeight(current, 'machine-chest-press', { kind: 'external', kg: 30 }),
      );
      workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-3'));
      // One save is waiting; the others are merged into the next one instead of racing it.
      expect(page.held.writes).toHaveLength(1);

      page.held.release();
      await vi.waitFor(() => expect(workout.state.get()).toMatchObject({ save: 'saved' }));
      expect(page.held.writes).toHaveLength(2);
      const stored = activeWorkout(await ready({ databaseName: page.databaseName }));
      expect(stored).toEqual(activeWorkout(page));
      expect(await savedSets(page.databaseName)).toBe(3);
    });

    it('finishes only after a slow save, with every edit in the record', async () => {
      const page = await slowPage();
      const { workout } = page.services;
      workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
      workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-2'));
      let finished = false;
      const finishing = workout.finish().then((session) => {
        finished = true;
        return session;
      });
      await Promise.resolve();
      expect(finished).toBe(false);

      page.held.release();
      const session = await finishing;
      const sets = session.groups[0]?.exercises[0]?.sets ?? [];
      expect(sets.filter((set) => set.completed)).toHaveLength(2);
    });

    it('lets leaving wait for a pending save', async () => {
      const page = await slowPage();
      const { workout } = page.services;
      workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
      let saved: boolean | null = null;
      const flushing = workout.flush().then((result) => (saved = result));
      await Promise.resolve();
      expect(saved).toBeNull();

      page.held.release();
      expect(await flushing).toBe(true);
      expect(await savedSets(page.databaseName)).toBe(1);
    });

    it('retries a failed save when leaving, and reports one that still fails', async () => {
      const page = await slowPage();
      const { workout } = page.services;
      page.held.release();
      page.held.restore();
      const failure = vi.spyOn(page.database, 'transaction').mockRejectedValue(new Error('full'));
      workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
      await vi.waitFor(() => expect(workout.state.get()).toMatchObject({ save: 'failed' }));

      expect(await workout.flush()).toBe(false);
      expect(workout.hasUnsavedChanges()).toBe(true);

      failure.mockRestore();
      expect(await workout.flush()).toBe(true);
      expect(await savedSets(page.databaseName)).toBe(1);
    });
  });
});
