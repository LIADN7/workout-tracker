import { describe, expect, it } from 'vitest';
import { builtInPrograms, exerciseCatalog } from '../content/library.ts';
import { LocalDatabase, requestResult } from '../data/local/database.ts';
import { IndexedDbProgramStore } from '../data/local/indexedDbProgramStore.ts';
import { DecodeError } from '../domain/decode.ts';
import { addExercise, setProgramName } from '../domain/programEditing.ts';
import { createTestServices } from '../test/services.ts';
import { PROGRAM_ID, revisionOf } from '../test/programs.ts';
import { testId } from '../test/workouts.ts';
import { ProgramChangedError, ProgramUnavailableError } from './programService.ts';

async function ready(options: Parameters<typeof createTestServices>[0] = {}) {
  const context = createTestServices(options);
  await context.services.programs.load();
  return context;
}

const AB = builtInPrograms[1]!;

/** A personal program made by duplicating AB, as the user does. */
async function withCopy(options: Parameters<typeof createTestServices>[0] = {}) {
  const context = await ready(options);
  const programId = await context.services.programs.duplicate('ab', 'התוכנית שלי');
  return { ...context, programId };
}

const raw = (databaseName: string, store: 'programRevisions' | 'programSync') =>
  new LocalDatabase(databaseName).transaction([store], 'readonly', (open) =>
    requestResult<unknown[]>(open(store).getAll()),
  );

describe('ProgramService', () => {
  describe('the active program', () => {
    it('is ABC until the user chooses another one', async () => {
      const { services } = await ready();
      const state = services.programs.state.get();
      expect(state.status).toBe('ready');
      expect(state.active).toMatchObject({ source: 'template', revisionId: null });
      expect(state.active.program.id).toBe('abc');
      expect(state.selectionIssue).toBeNull();
    });

    it('is chosen per device: another device, or a fresh profile, still uses ABC', async () => {
      const first = await ready();
      await first.services.programs.activate('ab');
      expect(first.services.programs.state.get().active.program.id).toBe('ab');

      const reloaded = await ready({ databaseName: first.databaseName });
      expect(reloaded.services.programs.state.get().active.program.id).toBe('ab');

      const otherDevice = await ready();
      expect(otherDevice.services.programs.state.get().active.program.id).toBe('abc');
      // The choice is a local preference; nothing about it can reach the repository.
      expect(first.gitHub.requests).toEqual([]);
    });

    it('can be a personal program, pinned to its exact revision', async () => {
      const { services, programId } = await withCopy();
      await services.programs.activate(programId);
      const { active } = services.programs.state.get();
      expect(active.source).toBe('personal');
      expect(active.program.id).toBe(programId);
      expect(active.revisionId).toBe(services.programs.personal(programId)?.head.revisionId);
    });

    it('falls back to ABC, without forgetting the choice, while the program is archived', async () => {
      const { services, programId, databaseName } = await withCopy();
      await services.programs.activate(programId);
      await services.programs.setArchived(programId, true);
      let state = services.programs.state.get();
      expect(state.active.program.id).toBe('abc');
      expect(state.selectionIssue).toBe('archived');

      await services.programs.setArchived(programId, false);
      state = services.programs.state.get();
      expect(state.active.program.id).toBe(programId);
      expect(state.selectionIssue).toBeNull();
      expect(databaseName).toBeTruthy();
    });

    it('falls back to ABC when the chosen program does not exist on this device', async () => {
      const { services } = await ready();
      await expect(services.programs.activate('p-0123456789ab')).rejects.toThrow(
        ProgramUnavailableError,
      );
      // A stale preference, for example after the site data was cleared on another profile.
      const { services: stale, databaseName } = await withCopy();
      const programId = stale.programs.state.get().personal[0]!.programId;
      await stale.programs.activate(programId);
      await new LocalDatabase(databaseName).transaction(
        ['programRevisions', 'programSync'],
        'readwrite',
        async (store) => {
          await requestResult(store('programRevisions').clear());
          await requestResult(store('programSync').clear());
        },
      );
      await stale.programs.load();
      expect(stale.programs.state.get().active.program.id).toBe('abc');
      expect(stale.programs.state.get().selectionIssue).toBe('missing');
    });

    it('refuses to activate an archived program', async () => {
      const { services, programId } = await withCopy();
      await services.programs.setArchived(programId, true);
      await expect(services.programs.activate(programId)).rejects.toThrow(ProgramUnavailableError);
    });
  });

  describe('personal programs', () => {
    it('duplicates a template into revision 1 with a new stable id and the template as origin', async () => {
      const { services, programId } = await withCopy();
      const copy = services.programs.personal(programId)!;
      expect(programId).toMatch(/^p-[0-9a-f]{12}$/);
      expect(copy.head.revision).toBe(1);
      expect(copy.head.parentRevisionId).toBeNull();
      expect(copy.head.origin).toEqual({ templateId: 'ab', templateVersion: 1 });
      expect(copy.head.archived).toBe(false);
      expect(copy.head.program.name).toEqual({ he: 'התוכנית שלי', en: 'התוכנית שלי' });
      expect(copy.head.program.days).toEqual(AB.days);
      expect(copy.head.program.id).toBe(programId);
      // The template itself is untouched and still listed.
      expect(services.programs.template('ab')?.program).toEqual(AB);
    });

    it('duplicates the four templates, and a personal program keeps the origin of its source', async () => {
      const { services } = await ready();
      for (const template of builtInPrograms) {
        const id = await services.programs.duplicate(template.id, `${template.name.he} שלי`);
        expect(services.programs.personal(id)?.head.origin?.templateId).toBe(template.id);
      }
      const [first, second] = services.programs.state.get().personal;
      const again = await services.programs.duplicate(first!.programId, 'עותק של עותק');
      expect(services.programs.personal(again)?.head.origin).toEqual(first!.head.origin);
      expect(services.programs.personal(again)?.programId).not.toBe(second?.programId);
      expect(services.programs.state.get().personal).toHaveLength(5);
    });

    it('survives a reload with everything it was saved with', async () => {
      const { services, programId, databaseName } = await withCopy();
      await services.programs.rename(programId, 'שם חדש');
      const before = services.programs.personal(programId)!;
      const reloaded = await ready({ databaseName });
      const after = reloaded.services.programs.personal(programId)!;
      expect(after.head).toEqual(before.head);
      expect(after.head.revision).toBe(2);
    });

    it('renames by saving a new revision that continues the old one', async () => {
      const { services, programId } = await withCopy();
      const first = services.programs.personal(programId)!.head;
      await services.programs.rename(programId, '  שם אחר  ');
      const head = services.programs.personal(programId)!.head;
      expect(head.revision).toBe(2);
      expect(head.parentRevisionId).toBe(first.revisionId);
      expect(head.program.name.he).toBe('שם אחר');
      expect(head.program.version).toBe(2);
      expect(head.program.days).toEqual(first.program.days);
      // The same name again changes nothing and creates no revision.
      await services.programs.rename(programId, 'שם אחר');
      expect(services.programs.personal(programId)!.head.revision).toBe(2);
    });

    it('archives and restores with new revisions and never deletes one', async () => {
      const { services, programId, databaseName } = await withCopy();
      await services.programs.setArchived(programId, true);
      expect(services.programs.personal(programId)!.head).toMatchObject({
        archived: true,
        revision: 2,
      });
      await services.programs.setArchived(programId, true);
      expect(services.programs.personal(programId)!.head.revision).toBe(2);
      await services.programs.setArchived(programId, false);
      expect(services.programs.personal(programId)!.head).toMatchObject({
        archived: false,
        revision: 3,
      });
      expect(await raw(databaseName, 'programRevisions')).toHaveLength(3);
    });

    it('gives each save its own revision id, so offline edits on two devices can be told apart', async () => {
      const a = await withCopy();
      const b = await ready();
      // Device B holds the same revision 1 (as after a download).
      const first = a.services.programs.personal(a.programId)!.head;
      await new IndexedDbProgramStore(new LocalDatabase(b.databaseName)).append(first);
      await b.services.programs.load();

      await a.services.programs.rename(a.programId, 'מכשיר א');
      await b.services.programs.rename(a.programId, 'מכשיר ב');
      const headA = a.services.programs.personal(a.programId)!.head;
      const headB = b.services.programs.personal(a.programId)!.head;
      expect(headA.revision).toBe(2);
      expect(headB.revision).toBe(2);
      expect(headA.revisionId).not.toBe(headB.revisionId);
      expect(headA.parentRevisionId).toBe(headB.parentRevisionId);
    });
  });

  describe('saving an edit', () => {
    it('saves the next revision and clears the editor draft', async () => {
      const { services, programId } = await withCopy();
      const base = services.programs.personal(programId)!.head;
      const edited = addExercise(base.program, 'a', exerciseCatalog.get('push-up')!);
      await services.programs.saveEditorDraft(programId, {
        baseRevisionId: base.revisionId,
        program: edited,
      });
      const saved = await services.programs.save(programId, edited, base.revisionId);
      expect(saved).toMatchObject({ revision: 2, parentRevisionId: base.revisionId });
      expect(services.programs.personal(programId)!.head.revisionId).toBe(saved.revisionId);
      expect(await services.programs.loadEditorDraft(programId)).toBeNull();
    });

    it('does not save over a program that changed meanwhile, and keeps the draft', async () => {
      const first = await withCopy();
      const { services, programId, databaseName } = first;
      const base = services.programs.personal(programId)!.head;
      const edited = setProgramName(base.program, 'שינוי בעורך');
      await services.programs.saveEditorDraft(programId, {
        baseRevisionId: base.revisionId,
        program: edited,
      });

      // Another tab renames the program first.
      const otherTab = await ready({ databaseName });
      await otherTab.services.programs.rename(programId, 'שינוי בלשונית אחרת');

      await expect(services.programs.save(programId, edited, base.revisionId)).rejects.toThrow(
        ProgramChangedError,
      );
      expect(await raw(databaseName, 'programRevisions')).toHaveLength(2);
      expect((await services.programs.loadEditorDraft(programId))?.program.name.he).toBe(
        'שינוי בעורך',
      );
    });

    it('does not save a program that is not valid, such as a day without exercises', async () => {
      const { services, programId, databaseName } = await withCopy();
      const base = services.programs.personal(programId)!.head;
      const empty = { ...base.program, days: [{ ...base.program.days[0]!, groups: [] }] };
      await expect(services.programs.save(programId, empty, base.revisionId)).rejects.toThrow(
        DecodeError,
      );
      expect(await raw(databaseName, 'programRevisions')).toHaveLength(1);
    });

    it('starts a program from scratch as a draft and creates revision 1 on its first save', async () => {
      const { services, databaseName } = await ready();
      const programId = await services.programs.startNew('תוכנית חדשה');
      expect(services.programs.personal(programId)).toBeNull();
      expect(await raw(databaseName, 'programRevisions')).toHaveLength(0);

      const draft = (await services.programs.loadEditorDraft(programId))!;
      expect(draft.baseRevisionId).toBeNull();
      expect(draft.program.days).toHaveLength(1);
      expect(draft.program.days[0]!.groups).toEqual([]);

      const filled = addExercise(
        draft.program,
        draft.program.days[0]!.id,
        exerciseCatalog.get('push-up')!,
      );
      const saved = await services.programs.save(programId, filled, null);
      expect(saved).toMatchObject({ revision: 1, parentRevisionId: null, origin: null });
      expect(services.programs.personal(programId)?.head.program.name.he).toBe('תוכנית חדשה');
    });
  });

  describe('editor drafts', () => {
    it('are kept on the device and read back validated', async () => {
      const { services, programId, databaseName } = await withCopy();
      const base = services.programs.personal(programId)!.head;
      await services.programs.saveEditorDraft(programId, {
        baseRevisionId: base.revisionId,
        program: base.program,
      });
      const reloaded = await ready({ databaseName });
      expect((await reloaded.services.programs.loadEditorDraft(programId))?.baseRevisionId).toBe(
        base.revisionId,
      );
      await reloaded.services.programs.clearEditorDraft(programId);
      expect(await reloaded.services.programs.loadEditorDraft(programId)).toBeNull();
    });

    it('that started from an older revision are parked, so that the autosave cannot replace them', async () => {
      const { services, programId } = await withCopy();
      const base = services.programs.personal(programId)!.head;
      await services.programs.saveEditorDraft(programId, {
        baseRevisionId: base.revisionId,
        program: setProgramName(base.program, 'עריכה ישנה'),
      });
      expect(await services.programs.loadStaleDraft(programId)).toBeNull();

      const parked = await services.programs.parkEditorDraft(programId);
      expect(parked?.program.name.he).toBe('עריכה ישנה');
      expect(await services.programs.loadEditorDraft(programId)).toBeNull();
      expect((await services.programs.loadStaleDraft(programId))?.program.name.he).toBe(
        'עריכה ישנה',
      );

      // A new autosave of the same program leaves the parked edit alone.
      await services.programs.saveEditorDraft(programId, {
        baseRevisionId: base.revisionId,
        program: base.program,
      });
      expect((await services.programs.loadStaleDraft(programId))?.program.name.he).toBe(
        'עריכה ישנה',
      );
      await services.programs.clearStaleDraft(programId);
      expect(await services.programs.loadStaleDraft(programId)).toBeNull();
    });

    it('parking when there is no draft does nothing', async () => {
      const { services, programId } = await withCopy();
      expect(await services.programs.parkEditorDraft(programId)).toBeNull();
      expect(await services.programs.loadStaleDraft(programId)).toBeNull();
    });

    it('that cannot be read are ignored instead of breaking the editor', async () => {
      const { services, programId, databaseName } = await withCopy();
      await new LocalDatabase(databaseName).transaction(['preferences'], 'readwrite', (store) =>
        requestResult(
          store('preferences').put({ key: `editorDraft:${programId}`, value: { x: 1 } }),
        ),
      );
      expect(await services.programs.loadEditorDraft(programId)).toBeNull();
    });
  });

  describe('programs from a newer app version', () => {
    async function withFutureProgram() {
      const context = await ready();
      const base = revisionOf({ id: 1, revision: 1, parent: null });
      const day = base.program.days[0]!;
      const group = day.groups[0]!;
      const future = {
        ...base,
        program: {
          ...base.program,
          days: [
            {
              ...day,
              groups: [
                {
                  ...group,
                  exercises: [{ ...group.exercises[0]!, exerciseId: 'future-exercise' }],
                },
                ...day.groups.slice(1),
              ],
            },
            ...base.program.days.slice(1),
          ],
        },
      };
      await new LocalDatabase(context.databaseName).transaction(
        ['programRevisions'],
        'readwrite',
        (store) =>
          requestResult(
            store('programRevisions').add({
              revisionId: base.revisionId,
              programId: PROGRAM_ID,
              revision: 1,
              envelope: future,
            }),
          ),
      );
      await context.services.programs.load();
      return context;
    }

    it('are kept and listed, but cannot be activated, copied or edited', async () => {
      const { services } = await withFutureProgram();
      const program = services.programs.personal(PROGRAM_ID)!;
      expect(program.unknownExercises).toEqual(['future-exercise']);
      await expect(services.programs.activate(PROGRAM_ID)).rejects.toThrow(ProgramUnavailableError);
      expect(services.programs.contentOf(PROGRAM_ID)).toBeNull();
      await expect(services.programs.duplicate(PROGRAM_ID, 'x')).rejects.toThrow(
        ProgramUnavailableError,
      );
    });

    it('are not used when chosen, and the reason is reported', async () => {
      const { services, databaseName } = await withFutureProgram();
      await new LocalDatabase(databaseName).transaction(['preferences'], 'readwrite', (store) =>
        requestResult(
          store('preferences').put({ key: 'activeProgram', value: { programId: PROGRAM_ID } }),
        ),
      );
      await services.programs.load();
      const state = services.programs.state.get();
      expect(state.active.program.id).toBe('abc');
      expect(state.selectionIssue).toBe('needs-newer-app');
    });
  });

  it('lists personal programs by name', async () => {
    const { services } = await ready();
    await services.programs.duplicate('abc', 'ב');
    await services.programs.duplicate('abc', 'א');
    expect(services.programs.state.get().personal.map((item) => item.head.program.name.he)).toEqual(
      ['א', 'ב'],
    );
  });

  it('knows its revision numbers apart from schema versions', async () => {
    const { services, programId } = await withCopy();
    await services.programs.rename(programId, 'x');
    const { head } = services.programs.personal(programId)!;
    expect(head.schemaVersion).toBe(1);
    expect(head.program.schemaVersion).toBe(1);
    expect(head.revision).toBe(2);
    expect(testId(1)).toBeTruthy();
  });
});
