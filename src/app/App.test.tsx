import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LocalDatabase } from '../data/local/database.ts';
import { IndexedDbWorkoutStore } from '../data/local/indexedDbWorkoutStore.ts';
import { createTestServices, uniqueDatabaseName } from '../test/services.ts';
import { buildDraft, buildSession, START, testId } from '../test/workouts.ts';
import { App } from './App.tsx';

const DAY = 86_400_000;

async function open(options: Parameters<typeof createTestServices>[0] = {}, hash = '#/') {
  location.hash = hash;
  const context = createTestServices(options);
  render(<App services={context.services} />);
  await act(() =>
    Promise.all([context.services.history.reload(), context.services.workout.load()]),
  );
  return context;
}

/** Puts completed workouts into a fresh database before the app opens it. */
async function withHistory(...sessions: ReturnType<typeof buildSession>[]) {
  const databaseName = uniqueDatabaseName();
  const store = new IndexedDbWorkoutStore(new LocalDatabase(databaseName));
  for (const session of sessions) {
    await store.createDraft(buildDraft({ id: session.id }));
    await store.completeDraft(session);
  }
  return databaseName;
}

/** Waits for the control, because storage and fragment navigation finish asynchronously. */
const click = async (name: string | RegExp, role: 'button' | 'link' = 'button') =>
  fireEvent.click(await screen.findByRole(role, { name }));

async function startWorkout(label: 'A' | 'B' | 'C') {
  await click(new RegExp(`אימון ${label}`), 'link');
  await click('התחל אימון');
  await screen.findByRole('button', { name: 'סיום אימון' });
}

const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });
const card = (name: string) => {
  const element = screen.getByRole('heading', { level: 3, name }).closest('article');
  if (!element) throw new Error(`No card for ${name}`);
  return within(element);
};

describe('navigation', () => {
  it('starts with a manual choice between A, B and C', async () => {
    await open();
    expect(await heading('מעקב אימונים')).toBeTruthy();
    for (const label of ['A', 'B', 'C']) {
      expect(screen.getByRole('link', { name: new RegExp(`אימון ${label}`) })).toBeTruthy();
    }
  });

  it('reaches every main screen and shows honest empty states', async () => {
    await open();
    await click('היסטוריה', 'link');
    expect(await heading('היסטוריה')).toBeTruthy();
    expect(screen.getByText('עוד אין אימונים')).toBeTruthy();
    await click('התקדמות', 'link');
    expect(await screen.findByText('עוד אין מה להשוות')).toBeTruthy();
    await click('הגדרות', 'link');
    expect(await heading('הגדרות')).toBeTruthy();
  });

  it('falls back to the home screen for unknown addresses', async () => {
    await open({}, '#/day/unknown');
    expect(await heading('מעקב אימונים')).toBeTruthy();
  });

  it('provides a skip link that focuses the content without leaving the screen', async () => {
    await open({}, '#/history');
    await click('דלג לתוכן הראשי', 'link');
    expect(document.activeElement).toBe(screen.getByRole('main'));
    expect(location.hash).toBe('#/history');
  });
});

describe('workout flow', () => {
  it('records a workout from selection to the history detail', async () => {
    await open();
    await startWorkout('A');
    expect(screen.getByText('0 מתוך 15 סטים')).toBeTruthy();

    const press = card('לחיצת חזה בישיבה במכונה');
    fireEvent.change(press.getByRole('textbox', { name: 'משקל' }), { target: { value: '42,5' } });
    fireEvent.click(press.getByRole('button', { name: /^סט 1:/ }));
    fireEvent.click(press.getByRole('button', { name: /^סט 2:/ }));
    expect(screen.getByText('2 מתוך 15 סטים')).toBeTruthy();

    fireEvent.click(press.getByRole('button', { name: 'פירוט סטים' }));
    const second = within(press.getByRole('group', { name: 'סט 2' }));
    fireEvent.change(second.getByRole('textbox', { name: 'משקל (ק״ג)' }), {
      target: { value: '40' },
    });
    fireEvent.change(second.getByRole('textbox', { name: 'חזרות בפועל' }), {
      target: { value: '9' },
    });

    await click('סיום אימון');
    expect(await screen.findByRole('dialog', { name: 'לסיים לפני שהכול הושלם?' })).toBeTruthy();
    expect(screen.getByText(/13 סטים עדיין לא סומנו/)).toBeTruthy();
    await click('סיים בכל זאת');

    expect(await heading('סיכום אימון')).toBeTruthy();
    // Planned repetitions are never presented as performed ones.
    expect(screen.getByText('42.5 ק״ג · חזרות לא נרשמו')).toBeTruthy();
    expect(screen.getByText('40 ק״ג · 9 חזרות')).toBeTruthy();
  });

  it('does not count optional sets as required', async () => {
    await open();
    await startWorkout('A');
    const press = card('לחיצת חזה בישיבה במכונה');
    fireEvent.click(press.getByRole('button', { name: /^סט 4:.*רשות/ }));
    expect(screen.getByText(/0 מתוך 15 סטים · ועוד 1 רשות/)).toBeTruthy();
  });

  it('flags invalid weights and keeps the last valid one', async () => {
    await open();
    await startWorkout('A');
    const field = card('לחיצת חזה בישיבה במכונה').getByRole<HTMLInputElement>('textbox', {
      name: 'משקל',
    });
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: '40' } });
    fireEvent.change(field, { target: { value: '40kg' } });
    expect(field.getAttribute('aria-invalid')).toBe('true');
    fireEvent.blur(field);
    expect(field.value).toBe('40');
  });

  it('deletes the active workout only after confirmation', async () => {
    const { services } = await open();
    await startWorkout('C');
    await click('מחיקת האימון');
    await click('המשך להתאמן');
    expect(services.workout.state.get().status).toBe('active');

    await click('מחיקת האימון');
    await click('מחק אימון');
    expect(await heading('מעקב אימונים')).toBeTruthy();
    expect(services.workout.state.get().status).toBe('none');
    expect(services.history.sessions).toEqual([]);
  });

  it('leads back to a workout in progress instead of starting a second one', async () => {
    const { databaseName } = await open();
    await startWorkout('A');
    cleanup();
    await open({ databaseName }, '#/day/b');
    expect(screen.queryByRole('button', { name: 'התחל אימון' })).toBeNull();
    await click('המשך אימון A', 'link');
    expect(await screen.findByRole('button', { name: 'סיום אימון' })).toBeTruthy();
  });

  it('blocks starting when local storage is unavailable', async () => {
    const database = new LocalDatabase(uniqueDatabaseName());
    vi.spyOn(database, 'transaction').mockRejectedValue(new Error('blocked'));
    await open({ database }, '#/day/a');
    expect(screen.getByRole('alert').textContent).toContain('אין גישה לאחסון המקומי');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'התחל אימון' }).disabled).toBe(
      true,
    );
  });
});

describe('history and progress', () => {
  it('lists completed workouts newest first', async () => {
    const databaseName = await withHistory(
      buildSession({ id: testId(1), day: 'a' }),
      buildSession({ id: testId(2), day: 'b', now: START + DAY, minutes: 75 }),
    );
    await open({ databaseName }, '#/history');
    const cards = screen.getAllByRole('link', { name: /אימון [ABC] ·/ });
    expect(cards.map((item) => item.getAttribute('href'))).toEqual([
      `#/history/${testId(2)}`,
      `#/history/${testId(1)}`,
    ]);
    expect(cards[0]?.textContent).toContain('1:15');
  });

  it('compares the two latest performances of an exercise', async () => {
    const slots = (kg: number) => ({ 'machine-chest-press': { kg, reps: [12, 12, 12] } });
    const databaseName = await withHistory(
      buildSession({ id: testId(1), slots: slots(40) }),
      buildSession({ id: testId(2), now: START + 7 * DAY, slots: slots(42.5) }),
    );
    await open({ databaseName }, '#/progress');
    expect(screen.getByText('42.5 ק״ג')).toBeTruthy();
    expect(screen.getByText(/\+2\.5.*לעומת/)).toBeTruthy();
  });

  it('explains a missing workout instead of failing', async () => {
    const databaseName = await withHistory(buildSession({ id: testId(1) }));
    await open({ databaseName }, `#/history/${testId(9)}`);
    expect(screen.getByText('האימון לא נמצא')).toBeTruthy();
  });
});
