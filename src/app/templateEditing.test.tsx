import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { removeExercise } from '../domain/programEditing.ts';
import { templateDerivativeId } from '../domain/programRevision.ts';
import { createTestServices } from '../test/services.ts';
import { App } from './App.tsx';

afterEach(cleanup);

const AB_PERSONAL = templateDerivativeId('ab');
const CHEST = 'לחיצת חזה בישיבה במכונה';

async function open(hash: string, options: Parameters<typeof createTestServices>[0] = {}) {
  location.hash = hash;
  const context = createTestServices(options);
  render(<App services={context.services} />);
  await act(() =>
    Promise.all([
      context.services.history.reload(),
      context.services.workout.load(),
      context.services.programs.load(),
    ]),
  );
  return context;
}

const click = async (name: string | RegExp, role: 'button' | 'link' = 'button') =>
  fireEvent.click(await screen.findByRole(role, { name }));
const heading = (name: string | RegExp, level = 1) => screen.findByRole('heading', { level, name });
const saveButton = () => screen.getByRole('button', { name: 'שמור תוכנית' }) as HTMLButtonElement;

/** Removes the first exercise in the open editor and saves. */
async function removeChestAndSave() {
  await click(`הסר תרגיל: ${CHEST}`);
  fireEvent.click(saveButton());
  await screen.findByText('נשמר במכשיר');
}

const templateCard = (name: RegExp) =>
  (screen.getByRole('link', { name }).closest('.card') as HTMLElement | null)!;

describe('editing a built-in template directly', () => {
  it('opens the editor from the template without copying it first', async () => {
    const { services } = await open('#/programs/ab');
    expect(await heading('אימון AB')).toBeTruthy();
    await click(/עריכת תוכנית/, 'link');
    expect(await heading('עריכת תוכנית')).toBeTruthy();
    expect(location.hash).toBe(`#/programs/${AB_PERSONAL}/edit`);
    expect(await screen.findByText('אין שינויים')).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
    // Nothing exists until the first save.
    expect(services.programs.state.get().personal).toEqual([]);
  });

  it('leaves an editor in which nothing changed without asking or creating anything', async () => {
    const { services } = await open(`#/programs/ab/edit`);
    await screen.findByRole('heading', { level: 1, name: 'עריכת תוכנית' });
    await click(/חזרה לתוכנית/, 'link');
    expect(await heading('אימון AB')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(services.programs.state.get().personal).toEqual([]);
  });

  it('creates the personal version on the first save and reuses it on every later one', async () => {
    const { services } = await open('#/programs/ab/edit');
    await screen.findByRole('heading', { level: 1, name: 'עריכת תוכנית' });
    await removeChestAndSave();
    expect(services.programs.state.get().personal.map((item) => item.programId)).toEqual([
      AB_PERSONAL,
    ]);

    // Leave and edit again through the library: the same program, the next revision.
    await click(/חזרה לתוכנית/, 'link');
    await click('תוכניות', 'link');
    await heading('תוכניות');
    fireEvent.click(
      within(templateCard(/אימון AB(?!C)/)).getByRole('link', { name: /ערוך תוכנית/ }),
    );
    await screen.findByRole('heading', { level: 1, name: 'עריכת תוכנית' });
    expect(location.hash).toBe(`#/programs/${AB_PERSONAL}/edit`);
    expect(screen.queryByRole('button', { name: `הסר תרגיל: ${CHEST}` })).toBeNull(); // kept
    await click('הסר תרגיל: מתח / פולי עליון');
    fireEvent.click(saveButton());
    await screen.findByText('נשמר במכשיר');

    const { personal } = services.programs.state.get();
    expect(personal).toHaveLength(1);
    expect(personal[0]!.head.revision).toBe(2);
  });

  it('shows the edited template as edited, in the library and nowhere else as a second program', async () => {
    await open('#/programs/ab/edit');
    await screen.findByRole('heading', { level: 1, name: 'עריכת תוכנית' });
    await removeChestAndSave();
    await click(/חזרה לתוכנית/, 'link');
    await click('תוכניות', 'link');
    await heading('תוכניות');

    const card = within(templateCard(/אימון AB(?!C)/));
    expect(card.getByText('ערוכה')).toBeTruthy();
    expect(card.getByText('תבנית מובנית')).toBeTruthy();
    // It is not listed a second time among the user's programs.
    expect(screen.getByText(/עוד אין תוכניות אישיות/)).toBeTruthy();
  });

  it('keeps the template active, as the edited version, when it was the active program', async () => {
    const { services } = await open('#/programs/ab');
    await services.programs.activate('ab');
    expect(services.programs.state.get().active.source).toBe('template');
    await click(/עריכת תוכנית/, 'link');
    await screen.findByRole('heading', { level: 1, name: 'עריכת תוכנית' });
    await removeChestAndSave();
    await click(/חזרה לתוכנית/, 'link');
    expect(await screen.findByText('זאת התוכנית הפעילה')).toBeTruthy();
    expect(services.programs.state.get().active.program.id).toBe(AB_PERSONAL);
    // The home screen shows the edited days.
    await click('אימונים', 'link');
    await screen.findByRole('heading', { level: 1, name: 'מעקב אימונים' });
    expect(screen.getAllByRole('link', { name: /אימון A/ }).length).toBeGreaterThan(0);
  });

  it('restores the original only after a confirmation, and keeps the program', async () => {
    const { services } = await open('#/programs/ab/edit');
    await screen.findByRole('heading', { level: 1, name: 'עריכת תוכנית' });
    await removeChestAndSave();
    await click(/חזרה לתוכנית/, 'link');
    expect(await screen.findByText(/מבוססת על התבנית אימון AB · ערוכה/)).toBeTruthy();

    await click('שחזר את התבנית המקורית');
    let dialog = await screen.findByRole('dialog', { name: 'לשחזר את התבנית המקורית?' });
    expect(within(dialog).getByText(/אימונים שכבר בוצעו נשארים בהיסטוריה/)).toBeTruthy();
    // Cancelling changes nothing.
    fireEvent.click(within(dialog).getByRole('button', { name: 'ביטול' }));
    expect(services.programs.personal(AB_PERSONAL)!.head.revision).toBe(1);

    await click('שחזר את התבנית המקורית');
    dialog = await screen.findByRole('dialog', { name: 'לשחזר את התבנית המקורית?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'שחזר את התבנית' }));
    expect(await screen.findByText(/התוכנית חזרה לתבנית המקורית/)).toBeTruthy();
    expect(services.programs.personal(AB_PERSONAL)!.head.revision).toBe(2);
    expect(services.programs.personal(AB_PERSONAL)!.template?.customized).toBe(false);
    // Nothing is left to restore.
    expect(screen.queryByRole('button', { name: 'שחזר את התבנית המקורית' })).toBeNull();
  });

  it('keeps an unfinished edit of a template as a draft and offers it again', async () => {
    const first = await open('#/programs/ab/edit');
    await screen.findByRole('heading', { level: 1, name: 'עריכת תוכנית' });
    await click(`הסר תרגיל: ${CHEST}`);
    await screen.findByText('יש שינויים שלא נשמרו');
    await act(() => new Promise((resolve) => setTimeout(resolve, 800)));
    cleanup();

    await open('#/programs/ab/edit', { databaseName: first.databaseName });
    expect(await screen.findByText(/שוחזרה עריכה שלא נשמרה/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: `הסר תרגיל: ${CHEST}` })).toBeNull();
    expect(first.services.programs.state.get().personal).toEqual([]);
  });

  it('does not offer to archive the personalized version, which restoring replaces', async () => {
    const { services } = await open('#/programs/ab/edit');
    await screen.findByRole('heading', { level: 1, name: 'עריכת תוכנית' });
    await removeChestAndSave();
    await click(/חזרה לתוכנית/, 'link');
    await screen.findByText(/מבוססת על התבנית/);
    expect(screen.queryByRole('button', { name: /העבר לארכיון/ })).toBeNull();
    expect(services.programs.personal(AB_PERSONAL)).not.toBeNull();
  });

  it('still shows when a day was last done, with the template or with its edited version', async () => {
    const context = createTestServices();
    const { programs, workout, history } = context.services;
    await Promise.all([programs.load(), workout.load()]);
    await programs.activate('ab');
    await workout.start(programs.state.get().active, 'a');
    await workout.finish();
    await history.reload();
    const start = programs.templateStart(AB_PERSONAL)!;
    await programs.save(AB_PERSONAL, removeExercise(start, 'a', 'seated-cable-row'), null);

    location.hash = '#/';
    render(<App services={context.services} />);
    await act(() => Promise.all([history.reload(), programs.load()]));
    const day = (await screen.findByRole('link', { name: /אימון A/ })) as HTMLElement;
    expect(within(day).getByText(/היום/)).toBeTruthy();
    expect(programs.state.get().active.program.id).toBe(AB_PERSONAL);
  });
});
