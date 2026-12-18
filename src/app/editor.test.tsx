import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setProgramName } from '../domain/programEditing.ts';
import { createTestServices } from '../test/services.ts';
import { App } from './App.tsx';

type Context = ReturnType<typeof createTestServices>;

/** Renders the app on a screen of a program that was duplicated from AB, as the user would. */
async function openEditor(options: Parameters<typeof createTestServices>[0] = {}) {
  const context = createTestServices(options);
  await context.services.programs.load();
  const programId =
    context.services.programs.state.get().personal[0]?.programId ??
    (await context.services.programs.duplicate('ab', 'התוכנית שלי'));
  return { ...context, programId, ...(await show(context, `#/programs/${programId}/edit`)) };
}

async function show(context: Context, hash: string) {
  location.hash = hash;
  render(<App services={context.services} />);
  await act(() =>
    Promise.all([
      context.services.history.reload(),
      context.services.workout.load(),
      context.services.programs.load(),
    ]),
  );
  return {};
}

const click = async (name: string | RegExp, role: 'button' | 'link' = 'button') =>
  fireEvent.click(await screen.findByRole(role, { name }));

/** Names of the exercises of the open day, in the order shown. */
const exerciseNames = async () =>
  (await screen.findAllByRole('heading', { level: 3 })).map((heading) => heading.textContent ?? '');

/** The prescription line of an exercise, without the invisible marks that keep numbers in order. */
const planOf = (row: HTMLElement) =>
  (row.querySelector('.exercise__plan')?.textContent ?? '').replace(/[\u2066-\u2069]/g, '');

const saveButton = () => screen.getByRole('button', { name: 'שמור תוכנית' }) as HTMLButtonElement;

async function pick(search: string, name: string) {
  const dialog = await screen.findByRole('dialog');
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'חיפוש תרגיל' }), {
    target: { value: search },
  });
  fireEvent.click(within(dialog).getByRole('button', { name: new RegExp(name) }));
}

describe('dragging in the program editor', () => {
  afterEach(() => vi.restoreAllMocks());

  /** Lays the cards of the open day out as 200 px boxes one below the other. */
  const layOut = () =>
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const index = this.parentElement ? [...this.parentElement.children].indexOf(this) : 0;
      return { top: index * 200, height: 200, bottom: index * 200 + 200 } as DOMRect;
    });

  it('moves a group by its handle, then saves the new order', async () => {
    const { services, programId } = await openEditor();
    layOut();
    const before = await exerciseNames();
    const handle = await screen.findByRole('button', {
      name: 'גרור כדי לשנות את סדר התרגילים: לחיצת חזה בישיבה במכונה',
    });
    fireEvent.pointerDown(handle, { pointerId: 1, pointerType: 'mouse', button: 0, clientY: 100 });
    fireEvent.pointerMove(handle, { pointerId: 1, pointerType: 'mouse', clientY: 1000 });
    fireEvent.pointerUp(handle, { pointerId: 1, pointerType: 'mouse', clientY: 1000 });

    const after = await exerciseNames();
    expect(after.at(-1)).toBe(before[0]);
    expect(after.slice(0, -1)).toEqual(before.slice(1));
    fireEvent.click(saveButton());
    await screen.findByText('נשמר במכשיר');
    const groups = services.programs.personal(programId)!.head.program.days[0]!.groups;
    expect(groups.at(-1)?.exercises[0]?.exerciseId).toBe('machine-chest-press');
  });

  it('moves a superset as one piece, and an exercise within it by its own handle', async () => {
    await openEditor();
    layOut();
    const superset = await screen.findByRole('button', {
      name: /גרור כדי לשנות את סדר התרגילים: לחיצת כתפיים עם משקולות \+ חתירה בישיבה/,
    });
    fireEvent.pointerDown(superset, { pointerId: 1, pointerType: 'touch', clientY: 450 });
    fireEvent.pointerMove(superset, { pointerId: 1, pointerType: 'touch', clientY: 10 });
    fireEvent.pointerUp(superset, { pointerId: 1, pointerType: 'touch', clientY: 10 });
    expect((await exerciseNames()).slice(0, 2)).toEqual([
      'לחיצת כתפיים עם משקולות',
      'חתירה בישיבה',
    ]);

    const inner = screen.getByRole('button', {
      name: 'גרור כדי לשנות את הסדר בסופר־סט: לחיצת כתפיים עם משקולות',
    });
    fireEvent.pointerDown(inner, { pointerId: 1, pointerType: 'mouse', button: 0, clientY: 50 });
    fireEvent.pointerMove(inner, { pointerId: 1, pointerType: 'mouse', clientY: 450 });
    fireEvent.pointerUp(inner, { pointerId: 1, pointerType: 'mouse', clientY: 450 });
    expect((await exerciseNames()).slice(0, 2)).toEqual([
      'חתירה בישיבה',
      'לחיצת כתפיים עם משקולות',
    ]);
  });
});

describe('the program editor', () => {
  it('shows the days and groups of the program and offers no save until something changes', async () => {
    await openEditor();
    expect(await screen.findByRole('heading', { level: 1, name: 'עריכת תוכנית' })).toBeTruthy();
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Aפלג גוף עליון', 'Bפלג גוף תחתון ובטן']);
    expect(await exerciseNames()).toContain('לחיצת חזה בישיבה במכונה');
    expect(screen.getByText('אין שינויים')).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
    expect(screen.getAllByText('סופר־סט').length).toBeGreaterThan(0);
  });

  it('adds an exercise from the searchable picker and saves it as a new revision', async () => {
    const { services, programId, databaseName } = await openEditor();
    await click('הוסף תרגיל');
    await pick('push', 'שכיבות סמיכה');
    await screen.findByText('יש שינויים שלא נשמרו');
    expect((await exerciseNames()).at(-1)).toBe('שכיבות סמיכה');

    fireEvent.click(saveButton());
    await screen.findByText('נשמר במכשיר');
    const head = services.programs.personal(programId)!.head;
    expect(head.revision).toBe(2);
    const added = head.program.days[0]!.groups.at(-1)!.exercises[0]!;
    expect(added.exerciseId).toBe('push-up');
    expect(added.sets).toHaveLength(3);

    // After a reload the saved result is there, and there is no draft left.
    document.body.innerHTML = '';
    await show(createTestServices({ databaseName }), `#/programs/${programId}/edit`);
    await screen.findByRole('heading', { level: 1, name: 'עריכת תוכנית' });
    expect((await exerciseNames()).at(-1)).toBe('שכיבות סמיכה');
    expect(screen.queryByText(/שוחזרה עריכה/)).toBeNull();
  });

  it('replaces an exercise inside a superset, offering the same body area first', async () => {
    const { services, programId } = await openEditor();
    await click('החלף תרגיל: חתירה בישיבה');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/מחליפים את/)).toBeTruthy();
    // Back is preselected, but the user can still choose any exercise.
    expect(within(dialog).getByRole('button', { name: 'גב', pressed: true })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /לחיצת חזה עם מוט/ })).toBeNull();
    // The status line only counts; the button that clears the filter is not part of it.
    for (const status of within(dialog).getAllByRole('status')) {
      expect(status.textContent).not.toContain('נקה סינון');
    }
    fireEvent.click(within(dialog).getByRole('button', { name: 'נקה סינון' }));
    expect(await within(dialog).findByRole('button', { name: /לחיצת חזה עם מוט/ })).toBeTruthy();
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'חיפוש תרגיל' }), {
      target: { value: 'חתירה במוט' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /חתירה במוט T/ }));

    expect(await exerciseNames()).toContain('חתירה במוט T');
    expect(await exerciseNames()).not.toContain('חתירה בישיבה');
    fireEvent.click(saveButton());
    await screen.findByText('נשמר במכשיר');
    const group = services.programs.personal(programId)!.head.program.days[0]!.groups[2]!;
    expect(group.kind).toBe('superset');
    expect(group.exercises.map((item) => item.exerciseId)).toEqual([
      'dumbbell-shoulder-press',
      't-bar-row',
    ]);
  });

  it('changes sets and repetitions, which show in the summary and are saved', async () => {
    const { services, programId } = await openEditor();
    const row = (
      await screen.findByRole('heading', { level: 3, name: /לחיצת חזה בישיבה במכונה/ })
    ).closest('li') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'הגדרות' }));
    fireEvent.click(within(row).getByRole('button', { name: 'הוסף: סטים' }));
    fireEvent.change(within(row).getByRole('textbox', { name: 'חזרות מ־' }), {
      target: { value: '5' },
    });
    fireEvent.change(within(row).getByRole('textbox', { name: 'עד' }), { target: { value: '8' } });
    expect(planOf(row)).toBe('4–5 סטים × 5–8 חזרות');

    fireEvent.click(saveButton());
    await screen.findByText('נשמר במכשיר');
    const planned =
      services.programs.personal(programId)!.head.program.days[0]!.groups[0]!.exercises[0]!;
    expect(planned.sets.filter((set) => !set.optional)).toHaveLength(4);
    expect(planned.sets[0]?.target).toEqual({ kind: 'reps', min: 5, max: 8 });
  });

  it('does not accept a repetition range that is the wrong way round', async () => {
    await openEditor();
    const row = (
      await screen.findByRole('heading', { level: 3, name: /לחיצת חזה בישיבה במכונה/ })
    ).closest('li') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'הגדרות' }));
    fireEvent.change(within(row).getByRole('textbox', { name: 'חזרות מ־' }), {
      target: { value: '20' },
    });
    expect(planOf(row)).toBe('3–4 סטים × 8–12 חזרות');
    expect(
      within(row).getByRole('textbox', { name: 'חזרות מ־' }).getAttribute('aria-invalid'),
    ).toBe('true');
  });

  it('keeps a held exercise in seconds, and offers drop sets only where they fit', async () => {
    await openEditor();
    fireEvent.click(await screen.findByRole('tab', { name: /פלג גוף תחתון/ }));
    const plank = (await screen.findByRole('heading', { level: 3, name: /פלאנק/ })).closest(
      'li',
    ) as HTMLElement;
    fireEvent.click(within(plank).getByRole('button', { name: 'הגדרות' }));
    expect(within(plank).getByRole('textbox', { name: 'זמן החזקה (שניות)' })).toBeTruthy();
    expect(within(plank).queryByRole('textbox', { name: 'חזרות מ־' })).toBeNull();
    expect(
      (within(plank).getByRole('checkbox', { name: /דרופ־סט/ }) as HTMLInputElement).disabled,
    ).toBe(true);
  });

  it('turns two single exercises into a superset and back', async () => {
    const { services, programId } = await openEditor();
    // Chest press and pull-up are two singles one after the other; any muscles may be joined.
    const press = (
      await screen.findByRole('heading', { level: 3, name: /לחיצת חזה בישיבה/ })
    ).closest('li.eg') as HTMLElement;
    fireEvent.click(within(press).getByRole('button', { name: /קבץ עם התרגיל הבא לסופר־סט/ }));
    const joined = screen
      .getAllByRole('heading', { level: 3, name: /לחיצת חזה בישיבה|מתח/ })[0]!
      .closest('li.eg') as HTMLElement;
    expect(joined.dataset['kind']).toBe('superset');
    expect(within(joined).getAllByRole('heading', { level: 3 })).toHaveLength(2);

    fireEvent.click(within(joined).getByRole('button', { name: 'פרק סופר־סט' }));
    const split = (
      await screen.findByRole('heading', { level: 3, name: /לחיצת חזה בישיבה/ })
    ).closest('li.eg') as HTMLElement;
    expect(split.dataset['kind']).toBe('single');

    // Grouping again and saving stores the superset with its rest advice.
    fireEvent.click(within(split).getByRole('button', { name: /קבץ עם התרגיל הבא/ }));
    fireEvent.click(saveButton());
    await screen.findByText('נשמר במכשיר');
    const group = services.programs.personal(programId)!.head.program.days[0]!.groups[0]!;
    expect(group.kind).toBe('superset');
    expect(group.rest).toEqual({ minSeconds: 60, maxSeconds: 90 });
  });

  it('reorders with the arrow buttons, for groups and inside a superset', async () => {
    await openEditor();
    const before = await exerciseNames();
    fireEvent.click(await screen.findByRole('button', { name: /הזז למטה: לחיצת חזה בישיבה/ }));
    const after = await exerciseNames();
    expect(after[0]).toBe(before[1]);
    expect(after[1]).toBe(before[0]);

    fireEvent.click(
      screen.getByRole('button', { name: /הזז למטה בסופר־סט: לחיצת כתפיים עם משקולות/ }),
    );
    const swapped = await exerciseNames();
    expect(swapped.indexOf('חתירה בישיבה')).toBeLessThan(
      swapped.indexOf('לחיצת כתפיים עם משקולות'),
    );
    expect(
      (screen.getByRole('button', { name: /הזז למעלה: לחיצת חזה בישיבה/ }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it('undoes the last change', async () => {
    await openEditor();
    const before = await exerciseNames();
    fireEvent.click(await screen.findByRole('button', { name: /הסר תרגיל: לחיצת חזה בישיבה/ }));
    expect(await exerciseNames()).not.toContain('לחיצת חזה בישיבה במכונה');
    fireEvent.click(screen.getByRole('button', { name: 'בטל שינוי' }));
    expect(await exerciseNames()).toEqual(before);
    expect(screen.getByText('אין שינויים')).toBeTruthy();
  });

  describe('days', () => {
    it('adds a day, which cannot be saved until it has an exercise, and renames days', async () => {
      const { services, programId } = await openEditor();
      await click('הוסף אימון');
      expect(screen.getAllByRole('tab')).toHaveLength(3);
      expect(await screen.findByText('עוד אין תרגילים באימון הזה')).toBeTruthy();
      expect(saveButton().disabled).toBe(true);
      expect(screen.getByRole('alert').textContent).toMatch(/באימון C אין תרגילים/);

      fireEvent.change(screen.getByRole('textbox', { name: 'שם האימון' }), {
        target: { value: 'כתפיים וידיים ' },
      });
      // A space typed at the end is kept while typing, and trimmed in the program.
      expect((screen.getByRole('textbox', { name: 'שם האימון' }) as HTMLInputElement).value).toBe(
        'כתפיים וידיים ',
      );
      await click('הוסף תרגיל');
      await pick('כפיפת מרפקים עם משקולות', 'כפיפת מרפקים עם משקולות');
      expect(saveButton().disabled).toBe(false);
      fireEvent.click(saveButton());
      await screen.findByText('נשמר במכשיר');
      const program = services.programs.personal(programId)!.head.program;
      expect(program.days.map((day) => day.label)).toEqual(['A', 'B', 'C']);
      expect(program.days[2]?.title).toBe('כתפיים וידיים');
    });

    it('removes a day after confirmation, and keeps at least one', async () => {
      await openEditor();
      await click('מחק את האימון הזה');
      const dialog = await screen.findByRole('dialog');
      fireEvent.click(within(dialog).getByRole('button', { name: 'מחק אימון' }));
      expect(screen.getAllByRole('tab')).toHaveLength(1);
      expect(
        (screen.getByRole('button', { name: 'מחק את האימון הזה' }) as HTMLButtonElement).disabled,
      ).toBe(true);
    });
  });

  describe('leaving and drafts', () => {
    it('asks before leaving with unsaved changes, and offers to keep working', async () => {
      const { programId } = await openEditor();
      fireEvent.click(await screen.findByRole('button', { name: /הסר תרגיל: לחיצת חזה בישיבה/ }));
      fireEvent.click(screen.getByRole('link', { name: 'חזרה לתוכנית' }));
      const dialog = await screen.findByRole('dialog', { name: 'יש שינויים שלא נשמרו' });
      expect(location.hash).toBe(`#/programs/${programId}/edit`);
      fireEvent.click(within(dialog).getByRole('button', { name: 'המשך לערוך' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(location.hash).toBe(`#/programs/${programId}/edit`);
    });

    it('saves and leaves, or leaves with a draft that is resumed next time', async () => {
      const { programId, databaseName } = await openEditor();
      fireEvent.click(await screen.findByRole('button', { name: /הסר תרגיל: לחיצת חזה בישיבה/ }));
      fireEvent.click(screen.getByRole('link', { name: 'חזרה לתוכנית' }));
      const dialog = await screen.findByRole('dialog', { name: 'יש שינויים שלא נשמרו' });
      fireEvent.click(within(dialog).getByRole('button', { name: 'צא והשאר טיוטה במכשיר' }));
      await screen.findByRole('heading', { level: 1, name: 'התוכנית שלי' });
      expect(location.hash).toBe(`#/programs/${programId}`);

      document.body.innerHTML = '';
      const next = createTestServices({ databaseName });
      await show(next, `#/programs/${programId}/edit`);
      expect(await screen.findByText(/שוחזרה עריכה שלא נשמרה/)).toBeTruthy();
      expect(await exerciseNames()).not.toContain('לחיצת חזה בישיבה במכונה');
      expect(saveButton().disabled).toBe(false);

      // Throwing the edit away asks first, and "cancel" keeps it.
      fireEvent.click(screen.getByRole('button', { name: /זרוק את העריכה/ }));
      const ask = await screen.findByRole('dialog', { name: 'לזרוק את העריכה?' });
      fireEvent.click(within(ask).getByRole('button', { name: 'ביטול' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(await exerciseNames()).not.toContain('לחיצת חזה בישיבה במכונה');

      fireEvent.click(screen.getByRole('button', { name: /זרוק את העריכה/ }));
      fireEvent.click(
        within(await screen.findByRole('dialog', { name: 'לזרוק את העריכה?' })).getByRole(
          'button',
          {
            name: 'זרוק את העריכה',
          },
        ),
      );
      await vi.waitFor(() => expect(screen.queryByText(/שוחזרה עריכה/)).toBeNull());
      expect(await exerciseNames()).toContain('לחיצת חזה בישיבה במכונה');
      expect(saveButton().disabled).toBe(true);
      expect(await next.services.programs.loadEditorDraft(programId)).toBeNull();
    });

    it('writes the last edits at once when the address changes, without waiting for the delay', async () => {
      const { services, programId } = await openEditor();
      fireEvent.click(await screen.findByRole('button', { name: /הסר תרגיל: לחיצת חזה בישיבה/ }));
      expect(await services.programs.loadEditorDraft(programId)).toBeNull();
      window.dispatchEvent(new Event('hashchange'));
      await vi.waitFor(
        async () => expect(await services.programs.loadEditorDraft(programId)).not.toBeNull(),
        { timeout: 400 },
      );
    });

    it('keeps what was typed while a save is running, and still counts it as unsaved', async () => {
      const { services, programId } = await openEditor();
      const save = services.programs.save.bind(services.programs);
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => (release = resolve));
      vi.spyOn(services.programs, 'save').mockImplementation(async (...args) => {
        await gate;
        return save(...args);
      });
      fireEvent.click(await screen.findByRole('button', { name: /הסר תרגיל: לחיצת חזה בישיבה/ }));
      fireEvent.click(saveButton());
      // While the first save waits, another exercise is removed.
      fireEvent.click(await screen.findByRole('button', { name: /הסר תרגיל: חתירה בישיבה/ }));
      release();
      await vi.waitFor(() => expect(services.programs.personal(programId)!.head.revision).toBe(2));
      expect(await exerciseNames()).not.toContain('חתירה בישיבה');
      expect(screen.getByText('יש שינויים שלא נשמרו')).toBeTruthy();
      expect(saveButton().disabled).toBe(false);
    });

    it('keeps the edit when the program changed elsewhere, offering to save it as a new program', async () => {
      const { services, programId, databaseName } = await openEditor();
      fireEvent.click(await screen.findByRole('button', { name: /הסר תרגיל: לחיצת חזה בישיבה/ }));

      const otherTab = createTestServices({ databaseName });
      await otherTab.services.programs.load();
      await otherTab.services.programs.rename(programId, 'שם מלשונית אחרת');

      fireEvent.click(saveButton());
      const dialog = await screen.findByRole('dialog', { name: 'התוכנית השתנתה בזמן העריכה' });
      expect(services.programs.personal(programId)!.head.revision).toBe(1);
      fireEvent.click(within(dialog).getByRole('button', { name: 'שמור את העריכה כתוכנית חדשה' }));
      await screen.findByRole('heading', { level: 1, name: /\(עריכה\)/ });
      const names = services.programs.state.get().personal.map((item) => item.head.program.name.he);
      expect(names).toHaveLength(2);
      expect(names.some((name) => name.endsWith('(עריכה)'))).toBe(true);
    });
  });

  describe('a draft of an older revision', () => {
    /** A draft made from revision 1, after which the program moved on to revision 2. */
    async function staleDraft() {
      const context = createTestServices();
      const { programs } = context.services;
      await programs.load();
      const programId = await programs.duplicate('ab', 'התוכנית שלי');
      const base = programs.personal(programId)!.head;
      await programs.saveEditorDraft(programId, {
        baseRevisionId: base.revisionId,
        program: setProgramName(base.program, 'עריכה שלא נשמרה'),
      });
      await programs.rename(programId, 'שם חדש');
      await show(context, `#/programs/${programId}/edit`);
      await screen.findByText(/נמצאה עריכה שלא נשמרה, אבל התוכנית השתנתה/);
      return { ...context, programId };
    }

    it('is not loaded and not overwritten, and is offered as a new program', async () => {
      const { services, programId } = await staleDraft();
      // The editor shows the current head, not the old edit.
      expect(screen.getByDisplayValue('שם חדש')).toBeTruthy();
      expect(saveButton().disabled).toBe(true);
      expect(await services.programs.loadEditorDraft(programId)).toBeNull();
      expect((await services.programs.loadStaleDraft(programId))?.program.name.he).toBe(
        'עריכה שלא נשמרה',
      );

      fireEvent.click(screen.getByRole('button', { name: 'שמור אותה כתוכנית חדשה' }));
      await vi.waitFor(() => expect(services.programs.state.get().personal).toHaveLength(2));
      const names = services.programs.state.get().personal.map((item) => item.head.program.name.he);
      expect(names).toContain('עריכה שלא נשמרה (עריכה)');
      expect(await services.programs.loadStaleDraft(programId)).toBeNull();
      // The program itself was not touched.
      expect(services.programs.personal(programId)!.head.program.name.he).toBe('שם חדש');
    });

    it('is deleted only after a confirmation', async () => {
      const { services, programId } = await staleDraft();
      fireEvent.click(screen.getByRole('button', { name: 'מחק אותה' }));
      const dialog = await screen.findByRole('dialog', { name: 'למחוק את העריכה שלא נשמרה?' });
      fireEvent.click(within(dialog).getByRole('button', { name: 'ביטול' }));
      expect(await services.programs.loadStaleDraft(programId)).not.toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'מחק אותה' }));
      fireEvent.click(
        within(await screen.findByRole('dialog', { name: 'למחוק את העריכה שלא נשמרה?' })).getByRole(
          'button',
          { name: 'מחק' },
        ),
      );
      await vi.waitFor(() => expect(screen.queryByText(/נמצאה עריכה שלא נשמרה/)).toBeNull());
      expect(await services.programs.loadStaleDraft(programId)).toBeNull();
    });
  });

  describe('programs that are not edited', () => {
    it('shows a template read-only and says why', async () => {
      const context = createTestServices();
      await show(context, '#/programs/ab/edit');
      expect(await screen.findByText(/תבנית מובנית אי אפשר לערוך/)).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'שמור תוכנית' })).toBeNull();
    });

    it('does not open an archived program or an unknown one', async () => {
      const context = createTestServices();
      await context.services.programs.load();
      const id = await context.services.programs.duplicate('ab', 'ישן');
      await context.services.programs.setArchived(id, true);
      await show(context, `#/programs/${id}/edit`);
      expect(await screen.findByText(/תוכנית בארכיון לא נערכת/)).toBeTruthy();

      document.body.innerHTML = '';
      await show(createTestServices(), '#/programs/p-0123456789ab/edit');
      expect(
        await screen.findByRole('heading', { level: 1, name: 'תוכנית לא נמצאה' }),
      ).toBeTruthy();
    });
  });

  describe('a program from scratch', () => {
    it('is started from the library, edited as a draft and created by its first save', async () => {
      const context = createTestServices();
      await show(context, '#/programs');
      await click('תוכנית חדשה');
      const dialog = await screen.findByRole('dialog');
      fireEvent.change(within(dialog).getByRole('textbox', { name: 'שם התוכנית' }), {
        target: { value: 'מאפס' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: 'התחל לערוך' }));

      expect(await screen.findByRole('heading', { level: 1, name: 'תוכנית חדשה' })).toBeTruthy();
      expect(context.services.programs.state.get().personal).toHaveLength(0);
      expect(saveButton().disabled).toBe(true);
      await click('הוסף תרגיל');
      await pick('סקוואט עם מוט', 'סקוואט עם מוט');
      fireEvent.click(saveButton());
      await screen.findByText('נשמר במכשיר');

      const [created] = context.services.programs.state.get().personal;
      expect(created?.head.program.name.he).toBe('מאפס');
      expect(created?.head.revision).toBe(1);
      expect(created?.head.origin).toBeNull();
      expect(await context.services.programs.listNewDrafts()).toEqual([]);
    });

    it('can be found again from the library while it is only a draft', async () => {
      const context = createTestServices();
      await context.services.programs.load();
      const id = await context.services.programs.startNew('עוד לא נשמרה');
      await show(context, '#/programs');
      const link = await screen.findByRole('link', { name: /עוד לא נשמרה/ });
      expect(link.getAttribute('href')).toBe(`#/programs/${id}/edit`);
    });

    it('can be deleted from the library, after a confirmation', async () => {
      const context = createTestServices();
      await context.services.programs.load();
      await context.services.programs.startNew('למחיקה');
      await show(context, '#/programs');
      await screen.findByRole('link', { name: /למחיקה/ });

      fireEvent.click(screen.getByRole('button', { name: 'מחק טיוטה' }));
      const dialog = await screen.findByRole('dialog', { name: 'למחוק את הטיוטה?' });
      fireEvent.click(within(dialog).getByRole('button', { name: 'ביטול' }));
      expect(screen.getByRole('link', { name: /למחיקה/ })).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'מחק טיוטה' }));
      fireEvent.click(
        within(await screen.findByRole('dialog', { name: 'למחוק את הטיוטה?' })).getByRole(
          'button',
          {
            name: 'מחק טיוטה',
          },
        ),
      );
      await vi.waitFor(() => expect(screen.queryByRole('link', { name: /למחיקה/ })).toBeNull());
      expect(await context.services.programs.listNewDrafts()).toEqual([]);
    });
  });
});
