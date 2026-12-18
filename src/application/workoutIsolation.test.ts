import { describe, expect, it } from 'vitest';
import { LocalDatabase, requestResult } from '../data/local/database.ts';
import { IndexedDbProgramStore } from '../data/local/indexedDbProgramStore.ts';
import { toggleSet } from '../domain/activeWorkout.ts';
import { findDay } from '../domain/program.ts';
import { revisionOf } from '../test/programs.ts';
import { createTestServices } from '../test/services.ts';
import { ABC_ACTIVE, buildDraft } from '../test/workouts.ts';
import { exerciseCatalog } from '../content/library.ts';
import { addExercise, setDayDetails } from '../domain/programEditing.ts';
import { testId } from '../test/workouts.ts';

/**
 * A running workout copies everything it needs from its program when it starts. These tests change
 * the program in every way the user can, in between, and check that the workout does not notice.
 */
async function ready(options: Parameters<typeof createTestServices>[0] = {}) {
  const context = createTestServices(options);
  await Promise.all([context.services.programs.load(), context.services.workout.load()]);
  return context;
}

const active = ({ services }: Awaited<ReturnType<typeof ready>>) => {
  const state = services.workout.state.get();
  if (state.status !== 'active') throw new Error(`Expected an active workout: ${state.status}`);
  return state;
};

/** A personal copy of AB with a rest hint and a note that the workout can be compared against. */
async function startPersonalWorkout() {
  const context = await ready();
  const { programs, workout } = context.services;
  const programId = await programs.duplicate('ab', 'התוכנית שלי');
  await programs.activate(programId);
  const selection = programs.state.get().active;
  await workout.start(selection, 'a');
  return { ...context, programId, selection };
}

const restOf = (state: ReturnType<typeof active>, groupId: string) =>
  state.plan?.groups.find((group) => group.id === groupId)?.rest;

describe('a running workout', () => {
  it('belongs to the exact revision it started from, and stores what it needs from it', async () => {
    const context = await startPersonalWorkout();
    const state = active(context);
    expect(state.workout.program).toMatchObject({ id: context.programId, version: 1 });
    expect(state.plan?.revisionId).toBe(context.selection.revisionId);
    expect(restOf(state, 'a3')).toEqual({ minSeconds: 60, maxSeconds: 90 });
  });

  it('is not changed when the program is saved again, renamed or archived', async () => {
    const context = await startPersonalWorkout();
    const { programs, workout } = context.services;
    const before = structuredClone(active(context));
    const head = programs.personal(context.programId)!.head;

    const edited = setDayDetails(
      addExercise(head.program, 'a', exerciseCatalog.get('push-up')!),
      'a',
      { title: 'כותרת חדשה' },
    );
    await programs.save(context.programId, edited, head.revisionId);
    await programs.rename(context.programId, 'שם אחר לגמרי');
    await programs.setArchived(context.programId, true);

    expect(programs.personal(context.programId)!.head.revision).toBe(4);
    expect(active(context)).toEqual(before);
    await workout.refresh();
    expect(active(context)).toEqual(before);
  });

  it('is not changed when the user switches to another program', async () => {
    const context = await startPersonalWorkout();
    const before = structuredClone(active(context));
    await context.services.programs.activate('abc');
    expect(context.services.programs.state.get().active.program.id).toBe('abc');
    expect(active(context)).toEqual(before);
  });

  it('is kept, with its plan, through a reload while the program has changed meanwhile', async () => {
    const context = await startPersonalWorkout();
    const { services, programId, databaseName } = context;
    services.workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    await services.workout.flush();
    const before = active(context);
    await services.programs.rename(programId, 'שם חדש');
    await services.programs.setArchived(programId, true);

    const reloaded = await ready({ databaseName });
    const after = active(reloaded);
    expect(after.workout).toEqual(before.workout);
    expect(after.plan).toEqual(before.plan);
  });

  it('does not resolve to the content of a conflicting revision with the same number', async () => {
    const context = await startPersonalWorkout();
    const { services, programId, databaseName } = context;
    const own = services.programs.personal(programId)!.head;
    const before = structuredClone(active(context));

    // Another device's revision 1 of the same program (different id and content) reaches this one.
    const foreign = revisionOf({
      programId,
      id: 77,
      revision: 1,
      parent: null,
      name: 'גרסה אחרת',
      program: { ...own.program, days: own.program.days.map((day) => ({ ...day, title: 'אחר' })) },
    });
    await new LocalDatabase(databaseName).transaction(
      ['programRevisions', 'remoteFiles'],
      'readwrite',
      async (store) => {
        await requestResult(
          store('programRevisions').add({
            revisionId: foreign.revisionId,
            programId,
            revision: 1,
            envelope: foreign,
          }),
        );
        await requestResult(
          store('remoteFiles').add({
            path: `programs/${programId}/000001.json`,
            sha: 'f00',
            status: 'imported',
            sessionId: null,
            revisionId: foreign.revisionId,
            confirmedAt: '2026-03-10T09:00:00.000Z',
          }),
        );
      },
    );
    await services.programs.load();
    // The program now shows the repository's revision, but the workout keeps its own.
    expect(services.programs.personal(programId)!.head.revisionId).toBe(foreign.revisionId);
    expect(active(context)).toEqual(before);
    expect(active(context).plan?.revisionId).toBe(own.revisionId);
    expect(active(context).workout.day.title).toBe(own.program.days[0]!.title);
  });

  it('is recorded in history with the program, version and day names it started with', async () => {
    const context = await startPersonalWorkout();
    const { services, programId } = context;
    const started = active(context).workout;
    await services.programs.rename(programId, 'שם אחרי ההתחלה');
    const session = await services.workout.finish();
    expect(session.program).toEqual(started.program);
    expect(session.program.name.he).toBe('התוכנית שלי');
    expect(session.day).toEqual(started.day);
  });

  it('starts from the program that was on screen, even if the choice changed meanwhile', async () => {
    const { services } = await ready();
    await services.programs.activate('ab');
    const shown = services.programs.state.get().active;
    await services.programs.activate('abc');
    await services.workout.start(shown, 'b');
    const state = active({ services } as Awaited<ReturnType<typeof ready>>);
    expect(state.workout.program.id).toBe('ab');
    expect(state.workout.day.title).toBe(findDay(shown.program, 'b')!.title);
  });

  describe('stored before plans existed', () => {
    it('still shows the rest advice and notes of the released ABC program', async () => {
      const first = createTestServices();
      // Written exactly as the released app did: no plan next to the workout.
      await new LocalDatabase(first.databaseName).transaction(['drafts'], 'readwrite', (store) =>
        requestResult(
          store('drafts').add({ slot: 'active', revision: 3, workout: buildDraft({ day: 'a' }) }),
        ),
      );
      const context = await ready({ databaseName: first.databaseName });
      const state = active(context);
      expect(restOf(state, 'a2')).toEqual({ minSeconds: 60, maxSeconds: 90 });
      expect(state.plan?.groups.find((group) => group.id === 'a4')?.exercises[0]?.notes).toEqual([
        'בסט האחרון הפחת משקל מיד והמשך בשליטה.',
      ]);
    });

    it('can be finished like any other, and a draft of an unknown program simply has no hints', async () => {
      const first = createTestServices();
      const foreign = buildDraft({ day: 'a' });
      await new LocalDatabase(first.databaseName).transaction(['drafts'], 'readwrite', (store) =>
        requestResult(
          store('drafts').add({
            slot: 'active',
            revision: 1,
            workout: { ...foreign, program: { ...foreign.program, id: 'p-0123456789ab' } },
          }),
        ),
      );
      const context = await ready({ databaseName: first.databaseName });
      expect(active(context).plan).toBeNull();
      expect((await context.services.workout.finish()).program.id).toBe('p-0123456789ab');
    });
  });

  it('keeps working when only the program store is unavailable', async () => {
    const context = await startPersonalWorkout();
    const store = IndexedDbProgramStore.prototype.load;
    IndexedDbProgramStore.prototype.load = () => Promise.reject(new Error('unavailable'));
    try {
      await context.services.programs.load();
      expect(context.services.programs.state.get().status).toBe('ready');
      expect(active(context).workout.id).toBeTruthy();
      expect(testId(1)).toBeTruthy();
    } finally {
      IndexedDbProgramStore.prototype.load = store;
    }
    expect(ABC_ACTIVE.program.id).toBe('abc');
  });
});
