import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestServices } from '../test/services.ts';
import { App } from './App.tsx';

afterEach(cleanup);

/**
 * The editor of a copy of AB. Its first day has: a1 chest press, a2 pull-up, a3 superset (shoulder
 * press + seated row), a4 lateral raise, a5 superset (pushdown + hammer curl).
 */
async function openEditor(options: Parameters<typeof createTestServices>[0] = {}) {
  const context = createTestServices(options);
  await context.services.programs.load();
  const programId =
    context.services.programs.state.get().personal[0]?.programId ??
    (await context.services.programs.duplicate('ab', 'התוכנית שלי'));
  location.hash = `#/programs/${programId}/edit`;
  render(<App services={context.services} />);
  await act(() =>
    Promise.all([
      context.services.history.reload(),
      context.services.workout.load(),
      context.services.programs.load(),
    ]),
  );
  await screen.findByRole('tab', { name: /פלג גוף עליון/ });
  return { ...context, programId };
}

/** The card of the group that holds the exercise. */
const groupOf = async (exercise: string): Promise<HTMLElement> => {
  const row = (await screen.findByRole('heading', { level: 3, name: exercise })).closest('li.eg');
  if (!row) throw new Error(`No group card for ${exercise}`);
  return row as HTMLElement;
};

const groupNames = (): string[] =>
  [...document.querySelectorAll('li.eg')].map((group) =>
    [...group.querySelectorAll('h3')].map((heading) => heading.textContent ?? '').join(' + '),
  );

const saveButton = () => screen.getByRole('button', { name: 'שמור תוכנית' }) as HTMLButtonElement;

const PULL_UP = 'מתח / פולי עליון';
const PRESS = 'לחיצת כתפיים עם משקולות';
const ROW = 'חתירה בישיבה';
const RAISE = 'הרחקת כתפיים לצדדים';
const HAMMER = 'כפיפת מרפקים באחיזת פטיש';

describe('supersets of two or three exercises in the editor', () => {
  it('adds a third exercise to a superset from the catalog, and offers no fourth', async () => {
    const { services, programId } = await openEditor();
    const group = await groupOf(PRESS);
    fireEvent.click(within(group).getByRole('button', { name: 'צרף תרגיל לסופר־סט' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'חיפוש תרגיל' }), {
      target: { value: 'שכיבות סמיכה' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /שכיבות סמיכה/ }));

    expect(groupNames()[2]).toBe(`${PRESS} + ${ROW} + שכיבות סמיכה`);
    expect(within(await groupOf(PRESS)).queryByRole('button', { name: /צרף תרגיל/ })).toBeNull();
    fireEvent.click(saveButton());
    await screen.findByText('נשמר במכשיר');
    const saved = services.programs.personal(programId)!.head.program.days[0]!.groups[2]!;
    expect(saved.exercises).toHaveLength(3);
    expect(saved.kind).toBe('superset');
  });

  it('turns a single exercise into a superset by adding one to it', async () => {
    await openEditor();
    const group = await groupOf(RAISE);
    fireEvent.click(within(group).getByRole('button', { name: 'צרף תרגיל וצור סופר־סט' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'חיפוש תרגיל' }), {
      target: { value: 'שכיבות סמיכה' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /שכיבות סמיכה/ }));
    expect(groupNames()[3]).toBe(`${RAISE} + שכיבות סמיכה`);
    expect(within(await groupOf(RAISE)).getByRole('button', { name: 'פרק סופר־סט' })).toBeTruthy();
  });

  it('joins a single exercise with the superset after it, into one of three', async () => {
    await openEditor();
    fireEvent.click(
      within(await groupOf(PULL_UP)).getByRole('button', { name: 'קבץ עם הסופר־סט הבא' }),
    );
    expect(groupNames().slice(0, 3)).toEqual([
      'לחיצת חזה בישיבה במכונה',
      `${PULL_UP} + ${PRESS} + ${ROW}`,
      RAISE,
    ]);
    // A superset of three cannot be joined with the one after it, or take another exercise.
    const three = await groupOf(PULL_UP);
    expect(within(three).queryByRole('button', { name: /קבץ עם/ })).toBeNull();
    expect(within(three).queryByRole('button', { name: /צרף תרגיל/ })).toBeNull();
  });

  it('takes an exercise out of a superset and keeps it in the workout', async () => {
    const { services, programId } = await openEditor();
    fireEvent.click(screen.getByRole('button', { name: `הוצא מהסופר־סט: ${ROW}` }));
    expect(groupNames().slice(1, 5)).toEqual([PULL_UP, PRESS, ROW, RAISE]);
    // The group it left is a single exercise now: it cannot be taken out of anything.
    expect(screen.queryByRole('button', { name: `הוצא מהסופר־סט: ${PRESS}` })).toBeNull();
    fireEvent.click(saveButton());
    await screen.findByText('נשמר במכשיר');
    const day = services.programs.personal(programId)!.head.program.days[0]!;
    expect(day.groups.flatMap((group) => group.exercises)).toHaveLength(7);
    expect(day.groups[2]!.kind).toBe('single');
  });

  it('moves an exercise into another group through a list of the groups that can take it', async () => {
    await openEditor();
    fireEvent.click(screen.getByRole('button', { name: `העבר לסופר־סט אחר: ${HAMMER}` }));
    const dialog = await screen.findByRole('dialog', { name: 'העברה לסופר־סט' });
    // Only other groups with room: the superset it comes from is not offered.
    const choices = within(dialog)
      .getAllByRole('button', { name: /^\d/ })
      .map((choice) => choice.textContent);
    expect(choices).toEqual([
      '1 תרגיל יחיד לחיצת חזה בישיבה במכונה',
      `2 תרגיל יחיד ${PULL_UP}`,
      `3 סופר־סט ${PRESS} + ${ROW}`,
      `4 תרגיל יחיד ${RAISE}`,
    ]);
    fireEvent.click(within(dialog).getByRole('button', { name: new RegExp(RAISE) }));
    // The group it left has one exercise now, and the group it joined has two.
    expect(groupNames().slice(3)).toEqual([`${RAISE} + ${HAMMER}`, 'פשיטת מרפקים בחבל']);
    expect(saveButton().disabled).toBe(false);
  });

  it('reorders and replaces exercises within a superset of three', async () => {
    await openEditor();
    fireEvent.click(
      within(await groupOf(PULL_UP)).getByRole('button', { name: 'קבץ עם הסופר־סט הבא' }),
    );
    fireEvent.click(screen.getByRole('button', { name: `הזז למטה בסופר־סט: ${PULL_UP}` }));
    expect(groupNames()[1]).toBe(`${PRESS} + ${PULL_UP} + ${ROW}`);
    fireEvent.click(screen.getByRole('button', { name: `החלף תרגיל: ${PULL_UP}` }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'חיפוש תרגיל' }), {
      target: { value: 'פולי עליון באחיזה צרה' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /פולי עליון באחיזה צרה/ }));
    expect(groupNames()[1]).toBe(`${PRESS} + פולי עליון באחיזה צרה + ${ROW}`);
  });

  it('dissolves a superset of three into three single exercises', async () => {
    await openEditor();
    fireEvent.click(
      within(await groupOf(PULL_UP)).getByRole('button', { name: 'קבץ עם הסופר־סט הבא' }),
    );
    fireEvent.click(within(await groupOf(PULL_UP)).getByRole('button', { name: 'פרק סופר־סט' }));
    expect(groupNames().slice(1, 5)).toEqual([PULL_UP, PRESS, ROW, RAISE]);
    expect(saveButton().disabled).toBe(false);
  });

  it('keeps a saved superset of three through a reload', async () => {
    const first = await openEditor();
    fireEvent.click(
      within(await groupOf(PULL_UP)).getByRole('button', { name: 'קבץ עם הסופר־סט הבא' }),
    );
    fireEvent.click(saveButton());
    await screen.findByText('נשמר במכשיר');
    cleanup();

    const again = await openEditor({ databaseName: first.databaseName });
    expect(again.programId).toBe(first.programId);
    expect(groupNames()[1]).toBe(`${PULL_UP} + ${PRESS} + ${ROW}`);
  });
});
