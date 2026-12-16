import { describe, expect, it, vi } from 'vitest';
import { setExerciseWeight, toggleSet, workingWeight } from '../domain/activeWorkout.ts';
import { LocalDatabase } from '../data/local/database.ts';
import { createTestServices } from '../test/services.ts';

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
    await workout.start('a');
    const { id } = activeWorkout(page);
    workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-2'));
    await expectStored(page.databaseName, 2);

    expect(activeWorkout(await ready({ databaseName: page.databaseName })).id).toBe(id);
  });

  it('keeps the running workout when another one is started', async () => {
    const page = await ready();
    await page.services.workout.start('a');
    const { id } = activeWorkout(page);
    await page.services.workout.start('b');
    expect(activeWorkout(page).id).toBe(id);
  });

  it('shows the stored workout when another tab started one first', async () => {
    const first = await ready();
    const second = await ready({ databaseName: first.databaseName });
    await first.services.workout.start('a');
    await second.services.workout.start('b');
    expect(activeWorkout(second)).toEqual(activeWorkout(first));
  });

  it('creates exactly one session when finishing is triggered repeatedly', async () => {
    const page = await ready();
    const { workout, history } = page.services;
    await workout.start('a');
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
    await workout.start('a');
    workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    const session = await workout.finish();
    expect(session.groups[0]?.exercises[0]?.sets[0]?.completed).toBe(true);
  });

  it('does not create a second record when two tabs finish the same workout', async () => {
    const first = await ready();
    await first.services.workout.start('a');
    const second = await ready({ databaseName: first.databaseName });
    first.clock.now += 60_000;
    second.clock.now += 120_000;

    const session = await first.services.workout.finish();
    expect(await second.services.workout.finish()).toEqual(session);
    expect(second.services.history.sessions).toEqual([session]);
  });

  it('adopts the stored state instead of overwriting changes from another tab', async () => {
    const first = await ready();
    await first.services.workout.start('a');
    const second = await ready({ databaseName: first.databaseName });
    first.services.workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    await expectStored(first.databaseName, 1);

    second.services.workout.update((current) => toggleSet(current, 'pec-deck-fly', 'set-1'));
    await vi.waitFor(() => expect(activeWorkout(second)).toEqual(activeWorkout(first)));
  });

  it('suggests the last recorded weight without recording it', async () => {
    const page = await ready();
    const { workout } = page.services;
    await workout.start('a');
    workout.update((current) =>
      toggleSet(
        setExerciseWeight(current, 'machine-chest-press', { kind: 'external', kg: 42.5 }),
        'machine-chest-press',
        'set-1',
      ),
    );
    await workout.finish();

    page.clock.now += 86_400_000;
    await workout.start('a');
    const exercise = activeWorkout(page).groups[0]?.exercises[0];
    expect(exercise?.weight).toBeNull();
    expect(exercise && workingWeight(exercise)).toEqual({
      weight: { kind: 'external', kg: 42.5 },
      source: 'suggested',
    });
  });

  it('leaves no trace of a discarded workout', async () => {
    const page = await ready();
    await page.services.workout.start('a');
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
    await workout.start('a');

    const failure = vi.spyOn(database, 'transaction').mockRejectedValueOnce(new Error('full'));
    workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    await vi.waitFor(() => expect(workout.state.get()).toMatchObject({ saveFailed: true }));
    failure.mockRestore();

    workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-2'));
    await vi.waitFor(() => expect(workout.state.get()).toMatchObject({ saveFailed: false }));
    await expectStored('test-failing-save', 2);
  });

  it('keeps the workout active when completing it fails', async () => {
    const database = new LocalDatabase('test-failing-finish');
    const page = await ready({ database });
    const { workout } = page.services;
    await workout.start('a');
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
});
