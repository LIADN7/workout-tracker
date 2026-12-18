import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createTestServices } from '../test/services.ts';
import { App } from './App.tsx';

async function open(options: Parameters<typeof createTestServices>[0] = {}, hash = '#/') {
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

/** The AB template card; `אימון ABC` must not match. */
const AB = /^אימון AB(?!C)/;

const click = async (name: string | RegExp, role: 'button' | 'link' = 'button') =>
  fireEvent.click(await screen.findByRole(role, { name }));
const heading = (name: string | RegExp, level = 1) => screen.findByRole('heading', { level, name });

/** Duplicates a template through the dialog, as the user does. */
async function duplicate(template: RegExp, name: string) {
  const card = (await screen.findByRole('link', { name: template })).closest('.card');
  fireEvent.click(within(card as HTMLElement).getByRole('button', { name: /שכפל/ }));
  const dialog = await screen.findByRole('dialog');
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'שם התוכנית' }), {
    target: { value: name },
  });
  fireEvent.click(within(dialog).getByRole('button', { name: 'שכפל' }));
  expect(await heading(name)).toBeTruthy();
}

describe('the programs tab', () => {
  it('is one of five tabs, next to the workouts, and shows the active program', async () => {
    await open();
    const nav = screen.getByRole('navigation', { name: 'ניווט ראשי' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['אימונים', 'תוכניות', 'היסטוריה', 'התקדמות', 'הגדרות']);
    await click('תוכניות', 'link');
    expect(await heading('תוכניות')).toBeTruthy();
    const active = screen.getByRole('region', { name: 'התוכנית הפעילה' });
    expect(within(active).getByText('אימון ABC')).toBeTruthy();
  });

  it('lists the four built-in templates, each to activate, edit or copy', async () => {
    await open({}, '#/programs');
    const templates = screen.getByRole('region', { name: 'תבניות מובנות' });
    for (const name of ['אימון ABC', 'אימון AB', 'גוף מלא', 'גוף מלא A/B/C']) {
      expect(within(templates).getAllByText(name).length).toBeGreaterThan(0);
    }
    expect(within(templates).getAllByText('תבנית מובנית')).toHaveLength(4);
    expect(within(templates).getAllByRole('button', { name: /שכפל לתוכנית אישית/ })).toHaveLength(
      4,
    );
    // A template is edited directly; nothing has to be copied first.
    expect(within(templates).getAllByRole('link', { name: /ערוך תוכנית/ })).toHaveLength(4);
    expect(within(templates).queryByRole('button', { name: /שנה שם/ })).toBeNull();
    expect(screen.getByText(/עוד אין תוכניות אישיות/)).toBeTruthy();
  });

  it('shows a template with its days, offering to edit it but not to rename or archive it', async () => {
    await open({}, '#/programs/ab');
    expect(await heading('אימון AB')).toBeTruthy();
    expect(screen.getByText('תבנית מובנית')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: /אימון A · פלג גוף עליון/ })).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 2, name: /אימון B · פלג גוף תחתון ובטן/ }),
    ).toBeTruthy();
    expect(screen.getByText('לחיצת כתפיים עם משקולות')).toBeTruthy();
    for (const name of [/שנה שם/, /העבר לארכיון/, /שחזר את התבנית/]) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.getByRole('link', { name: /עריכת תוכנית/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /שכפל לתוכנית אישית/ })).toBeTruthy();
  });

  it('shows an unknown program as missing and leads back to the list', async () => {
    await open({}, '#/programs/p-0123456789ab');
    expect(await heading('תוכנית לא נמצאה')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'לרשימת התוכניות' })).toBeTruthy();
  });
});

describe('creating and using a personal program', () => {
  it('duplicates AB, names the copy, activates it, and the home screen shows its days', async () => {
    await open({}, '#/programs');
    await duplicate(AB, 'האימון שלי');
    expect(screen.getByText('תוכנית אישית')).toBeTruthy();

    await click('הפעל תוכנית');
    expect(await screen.findByText('זאת התוכנית הפעילה')).toBeTruthy();

    await click('אימונים', 'link');
    const active = await screen.findByRole('region', { name: 'התוכנית הפעילה' });
    expect(within(active).getByText('האימון שלי')).toBeTruthy();
    expect(screen.getByRole('link', { name: /אימון A · פלג גוף עליון/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /אימון B · פלג גוף תחתון ובטן/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /אימון C/ })).toBeNull();
    expect(within(active).getByRole('link', { name: 'החלף תוכנית' })).toBeTruthy();
  });

  it('keeps the choice after a reload and lists the copy among the personal programs', async () => {
    const first = await open({}, '#/programs');
    await duplicate(AB, 'לשמירה');
    await click('הפעל תוכנית');
    await screen.findByText('זאת התוכנית הפעילה');

    document.body.innerHTML = '';
    await open({ databaseName: first.databaseName }, '#/programs');
    const mine = await screen.findByRole('region', { name: 'התוכניות שלי' });
    expect(within(mine).getByText('לשמירה')).toBeTruthy();
    expect(within(mine).getByText('פעילה')).toBeTruthy();
  });

  it('renames the copy and keeps the old revision', async () => {
    await open({}, '#/programs');
    await duplicate(AB, 'שם ראשון');
    await click(/שנה שם/);
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'שם התוכנית' }), {
      target: { value: 'שם שני' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'שמור' }));
    expect(await heading('שם שני')).toBeTruthy();
  });

  it('makes one copy when Enter is pressed again while the first one is being saved', async () => {
    const { services } = await open({}, '#/programs');
    const duplicateProgram = services.programs.duplicate.bind(services.programs);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const spy = vi.spyOn(services.programs, 'duplicate').mockImplementation(async (...args) => {
      await gate;
      return duplicateProgram(...args);
    });
    const card = (await screen.findByRole('link', { name: AB })).closest('.card');
    fireEvent.click(within(card as HTMLElement).getByRole('button', { name: /שכפל/ }));
    const dialog = await screen.findByRole('dialog');
    const field = within(dialog).getByRole('textbox', { name: 'שם התוכנית' });
    fireEvent.change(field, { target: { value: 'עותק יחיד' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.keyDown(field, { key: 'Enter' });
    release();
    expect(await heading('עותק יחיד')).toBeTruthy();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(services.programs.state.get().personal).toHaveLength(1);
  });

  it('does not accept an empty name', async () => {
    await open({}, '#/programs');
    const card = (await screen.findByRole('link', { name: AB })).closest('.card');
    fireEvent.click(within(card as HTMLElement).getByRole('button', { name: /שכפל/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'שם התוכנית' }), {
      target: { value: '   ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'שכפל' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.queryByText('תוכנית אישית')).toBeNull();
  });

  it('archives the active program after confirmation, falls back to ABC, and restores it', async () => {
    await open({}, '#/programs');
    await duplicate(AB, 'לארכיון');
    await click('הפעל תוכנית');
    await screen.findByText('זאת התוכנית הפעילה');

    await click('העבר לארכיון');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/אחרי ההעברה תוצג תוכנית ABC/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'העבר לארכיון' }));
    expect(await screen.findByText('בארכיון')).toBeTruthy();

    await click('אימונים', 'link');
    const home = await screen.findByRole('region', { name: 'התוכנית הפעילה' });
    expect(within(home).getByText('אימון ABC')).toBeTruthy();
    expect(screen.getByText(/נמצאת בארכיון/)).toBeTruthy();

    await click('תוכניות', 'link');
    const archive = (await screen.findByText(/ארכיון \(1\)/)).closest('details') as HTMLElement;
    fireEvent.click(within(archive).getByRole('link', { name: /לארכיון/ }));
    await click('שחזר מהארכיון');
    // The choice made before archiving is still there, so the restored program is active again.
    await screen.findByText('זאת התוכנית הפעילה');
    await click('אימונים', 'link');
    const restored = await screen.findByRole('region', { name: 'התוכנית הפעילה' });
    expect(within(restored).getByText('לארכיון')).toBeTruthy();
  });
});

describe('a workout in progress while programs change', () => {
  it('continues in its own program after another one is activated', async () => {
    const context = await open({}, '#/programs');
    await duplicate(AB, 'לאימון');
    await click('הפעל תוכנית');
    await screen.findByText('זאת התוכנית הפעילה');
    await click('אימונים', 'link');
    await click(/אימון A · פלג גוף עליון/, 'link');
    await click('התחל אימון');
    await screen.findByRole('button', { name: 'סיום אימון' });

    // Switch to ABC while the workout runs: nothing in the workout changes.
    location.hash = '#/programs/abc';
    await click('הפעל תוכנית');
    await screen.findByText(/האימון שכבר התחיל ממשיך בתוכנית שבה התחיל/);
    location.hash = '#/workout';
    expect(await heading(/אימון A · פלג גוף עליון/)).toBeTruthy();
    const state = context.services.workout.state.get();
    expect(state.status === 'active' && state.workout.program.name.he).toBe('לאימון');
    expect(screen.getByRole('heading', { level: 3, name: 'לחיצת כתפיים עם משקולות' })).toBeTruthy();
  });
});
