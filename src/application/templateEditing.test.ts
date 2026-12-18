import { describe, expect, it, vi } from 'vitest';
import { builtInPrograms, exerciseCatalog } from '../content/library.ts';
import { toggleSet } from '../domain/activeWorkout.ts';
import { addExercise, removeExercise } from '../domain/programEditing.ts';
import { templateDerivativeId } from '../domain/programRevision.ts';
import { TEST_TOKEN } from '../test/fakeGitHub.ts';
import { createTestServices } from '../test/services.ts';
import { ProgramChangedError } from './programService.ts';

async function ready(options: Parameters<typeof createTestServices>[0] = {}) {
  const context = createTestServices(options);
  await Promise.all([context.services.programs.load(), context.services.workout.load()]);
  return context;
}

const AB = builtInPrograms[1]!;
const AB_PERSONAL = templateDerivativeId('ab');

/** What the editor does on the first save of a template: the template's content, one change. */
const firstEdit = (context: Awaited<ReturnType<typeof ready>>) => {
  const start = context.services.programs.templateStart(AB_PERSONAL)!;
  return context.services.programs.save(
    AB_PERSONAL,
    addExercise(start, 'a', exerciseCatalog.get('push-up')!),
    null,
  );
};

describe('editing a built-in template', () => {
  it('has the same personalized version on every device, for every template, forever', () => {
    // Stored and synchronized programs carry these ids: they must never change.
    expect(builtInPrograms.map(({ id }) => [id, templateDerivativeId(id)])).toEqual([
      ['abc', 'p-1a47e90bacf4'],
      ['ab', 'p-4d2505ca2987'],
      ['full-body', 'p-4c108e8bffd6'],
      ['full-body-abc', 'p-93827896d678'],
    ]);
    expect(new Set(builtInPrograms.map(({ id }) => templateDerivativeId(id))).size).toBe(4);
  });

  it('starts from the content of the template without creating anything', async () => {
    const { services } = await ready();
    const start = services.programs.templateStart(AB_PERSONAL)!;
    expect(start).toMatchObject({ id: AB_PERSONAL, version: 1, name: AB.name });
    expect(start.days).toEqual(AB.days);
    expect(services.programs.state.get().personal).toEqual([]);
    expect(services.programs.templateStart('p-0123456789ab')).toBeNull();
  });

  it('creates the personalized version on the first save, with the template as its origin', async () => {
    const context = await ready();
    const revision = await firstEdit(context);
    expect(revision).toMatchObject({
      programId: AB_PERSONAL,
      revision: 1,
      parentRevisionId: null,
      origin: { templateId: 'ab', templateVersion: AB.version },
    });
    const { personal } = context.services.programs.state.get();
    expect(personal).toHaveLength(1);
    expect(personal[0]!.template).toEqual({ id: 'ab', customized: true });
  });

  it('reuses it on every later save instead of creating another program', async () => {
    const context = await ready();
    const first = await firstEdit(context);
    const { programs } = context.services;
    const head = programs.personal(AB_PERSONAL)!.head;
    const second = await programs.save(
      AB_PERSONAL,
      removeExercise(head.program, 'a', 'seated-cable-row'),
      head.revisionId,
    );
    const third = await programs.save(AB_PERSONAL, second.program, second.revisionId);
    expect([first.revision, second.revision, third.revision]).toEqual([1, 2, 3]);
    expect(second.parentRevisionId).toBe(first.revisionId);
    expect(programs.state.get().personal.map((item) => item.programId)).toEqual([AB_PERSONAL]);
  });

  it('never changes the template itself', async () => {
    const before = structuredClone(builtInPrograms);
    const context = await ready();
    await firstEdit(context);
    await context.services.programs.restoreTemplate(AB_PERSONAL);
    expect(builtInPrograms).toEqual(before);
    expect(context.services.programs.template('ab')!.program).toEqual(AB);
  });

  it('keeps the program active on this device after the first save, and only here', async () => {
    const context = await ready();
    await context.services.programs.activate('ab');
    expect(context.services.programs.state.get().active).toMatchObject({
      source: 'template',
      revisionId: null,
    });
    const revision = await firstEdit(context);
    const { active } = context.services.programs.state.get();
    expect(active).toMatchObject({ source: 'personal', revisionId: revision.revisionId });
    expect(active.program.id).toBe(AB_PERSONAL);
    expect(active.program.days[0]!.groups.at(-1)!.exercises[0]!.exerciseId).toBe('push-up');

    // Another device that never chose it does not change what it uses.
    const other = await ready();
    expect(other.services.programs.state.get().active.program.id).toBe('abc');
  });

  it('keeps the default program active as well when it is the one that is edited', async () => {
    const context = await ready();
    const abcPersonal = templateDerivativeId('abc');
    const abc = context.services.programs.templateStart(abcPersonal)!;
    await context.services.programs.save(
      abcPersonal,
      addExercise(abc, 'a', exerciseCatalog.get('push-up')!),
      null,
    );
    const { active } = context.services.programs.state.get();
    expect(active.program.id).toBe(abcPersonal);
    expect(active.source).toBe('personal');
  });

  it('does not touch the active program when another one is edited', async () => {
    const context = await ready();
    await context.services.programs.activate('abc');
    await firstEdit(context);
    expect(context.services.programs.state.get().active.program.id).toBe('abc');
    expect(context.services.programs.state.get().active.source).toBe('template');
  });

  it('shows the original again when the personalized version is archived', async () => {
    const context = await ready();
    await context.services.programs.activate('ab');
    await firstEdit(context);
    await context.services.programs.setArchived(AB_PERSONAL, true);
    expect(context.services.programs.state.get().active).toMatchObject({
      source: 'template',
      revisionId: null,
    });
    expect(context.services.programs.customization('ab')).toBeNull();
    await context.services.programs.setArchived(AB_PERSONAL, false);
    expect(context.services.programs.state.get().active.source).toBe('personal');
  });

  it('copies what the user sees when a customized template is duplicated', async () => {
    const context = await ready();
    await firstEdit(context);
    const copyId = await context.services.programs.duplicate('ab', 'עותק');
    const copy = context.services.programs.personal(copyId)!;
    expect(copy.head.program.days[0]!.groups.at(-1)!.exercises[0]!.exerciseId).toBe('push-up');
    expect(copy.head.origin).toEqual({ templateId: 'ab', templateVersion: AB.version });
    expect(copy.template).toBeNull();
  });

  describe('restoring the original', () => {
    it('puts the template content back as a new revision and keeps the program active', async () => {
      const context = await ready();
      await context.services.programs.activate('ab');
      const first = await firstEdit(context);
      await context.services.programs.restoreTemplate(AB_PERSONAL);

      const personal = context.services.programs.personal(AB_PERSONAL)!;
      expect(personal.head.revision).toBe(2);
      expect(personal.head.parentRevisionId).toBe(first.revisionId);
      expect(personal.head.program.days).toEqual(AB.days);
      expect(personal.head.program.name).toEqual(AB.name);
      expect(personal.template).toEqual({ id: 'ab', customized: false });
      // Nothing is deleted: the edited revision is still stored.
      expect(personal.lineage.chain.map((item) => item.revision)).toEqual([1, 2]);
      expect(context.services.programs.state.get().active.revisionId).toBe(
        personal.head.revisionId,
      );
    });

    it('does nothing when the program already equals the template, and for other programs', async () => {
      const context = await ready();
      await firstEdit(context);
      await context.services.programs.restoreTemplate(AB_PERSONAL);
      const head = context.services.programs.personal(AB_PERSONAL)!.head;
      await context.services.programs.restoreTemplate(AB_PERSONAL);
      expect(context.services.programs.personal(AB_PERSONAL)!.head.revisionId).toBe(
        head.revisionId,
      );
      const copyId = await context.services.programs.duplicate('ab', 'עותק');
      await expect(context.services.programs.restoreTemplate(copyId)).rejects.toThrow();
    });

    it('can be edited again afterwards, still as the same program', async () => {
      const context = await ready();
      await firstEdit(context);
      await context.services.programs.restoreTemplate(AB_PERSONAL);
      const head = context.services.programs.personal(AB_PERSONAL)!.head;
      await context.services.programs.save(
        AB_PERSONAL,
        removeExercise(head.program, 'a', 'seated-cable-row'),
        head.revisionId,
      );
      expect(context.services.programs.state.get().personal).toHaveLength(1);
      expect(context.services.programs.personal(AB_PERSONAL)!.head.revision).toBe(3);
    });
  });

  describe('history and running workouts', () => {
    it('leave completed workouts and a running workout exactly as they were', async () => {
      const context = await ready();
      const { programs, workout, history } = context.services;
      await programs.activate('ab');
      await workout.start(programs.state.get().active, 'a');
      workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
      const done = await workout.finish();
      await history.reload();

      await workout.start(programs.state.get().active, 'b');
      await workout.flush();
      const running = structuredClone(workout.state.get());

      // Every kind of structural change, including restoring the original.
      const revision = await firstEdit(context);
      const head = programs.personal(AB_PERSONAL)!.head;
      await programs.save(
        AB_PERSONAL,
        removeExercise(head.program, 'a', 'machine-chest-press'),
        head.revisionId,
      );
      await programs.restoreTemplate(AB_PERSONAL);

      expect(revision.revision).toBe(1);
      await history.reload();
      const state = history.state.get();
      expect(state.status === 'ready' && state.sessions).toEqual([done]);
      expect(workout.state.get()).toEqual(running);
      await workout.refresh();
      expect(workout.state.get()).toEqual(running);
    });
  });

  describe('synchronization', () => {
    it('uploads the personalized version like any other program, once', async () => {
      const context = await ready();
      expect(await context.services.sync.connect(TEST_TOKEN)).toBeNull();
      await vi.waitFor(() => expect(context.services.sync.state.get().syncing).toBe(false));
      await firstEdit(context);
      const programUploads = () =>
        context.gitHub.requests
          .filter(({ method, url }) => method === 'PUT' && url.includes('/programs/'))
          .map(({ url }) => url);
      await vi.waitFor(() => expect(programUploads()).toHaveLength(1));
      await vi.waitFor(() => expect(context.services.sync.state.get().syncing).toBe(false));
      expect(programUploads()).toEqual([
        expect.stringContaining(`/programs/${AB_PERSONAL}/000001.json`),
      ]);
      context.services.sync.disconnect();
    });

    it('does not overwrite another device that customized the same template first', async () => {
      const a = await ready();
      const b = await ready({ gitHub: a.gitHub });
      for (const device of [a, b]) {
        expect(await device.services.sync.connect(TEST_TOKEN)).toBeNull();
        await vi.waitFor(() => expect(device.services.sync.state.get().syncing).toBe(false));
        device.services.sync.disconnect();
      }
      // Both edit the same template while offline; each creates its own first revision.
      const first = await firstEdit(a);
      const second = await b.services.programs.save(
        AB_PERSONAL,
        removeExercise(b.services.programs.templateStart(AB_PERSONAL)!, 'a', 'seated-cable-row'),
        null,
      );
      expect(first.revisionId).not.toBe(second.revisionId);

      expect(await a.services.sync.connect(TEST_TOKEN)).toBeNull();
      await vi.waitFor(() => expect(a.services.sync.state.get().syncing).toBe(false));
      expect(await b.services.sync.connect(TEST_TOKEN)).toBeNull();
      await vi.waitFor(() => expect(b.services.sync.state.get().syncing).toBe(false));
      await b.services.programs.load();

      // The first upload won. The second device keeps its own version, flagged as a conflict,
      // and the repository still holds the first device's version.
      const conflicted = b.services.programs.personal(AB_PERSONAL)!;
      expect(conflicted.conflict).not.toBeNull();
      expect(conflicted.head.revisionId).toBe(first.revisionId);
      const [copyId] = await b.services.programs.keepLocalVersion(AB_PERSONAL);
      const count = (program: typeof AB) =>
        program.days[0]!.groups.flatMap((group) => group.exercises).length;
      expect(count(b.services.programs.personal(copyId!)!.head.program)).toBe(count(AB) - 1);
      a.services.sync.disconnect();
      b.services.sync.disconnect();
    });

    it('refuses to save over a version that appeared meanwhile', async () => {
      const context = await ready();
      await firstEdit(context);
      await expect(
        context.services.programs.save(
          AB_PERSONAL,
          context.services.programs.templateStart(AB_PERSONAL)!,
          null,
        ),
      ).rejects.toBeInstanceOf(ProgramChangedError);
    });
  });
});
