import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { toggleSet } from '../domain/activeWorkout.ts';
import { LocalDatabase } from '../data/local/database.ts';
import { IndexedDbWorkoutStore } from '../data/local/indexedDbWorkoutStore.ts';
import { FakeGitHub, TEST_TOKEN } from '../test/fakeGitHub.ts';
import { holdWrites } from '../test/heldWrites.ts';
import { createTestServices, uniqueDatabaseName } from '../test/services.ts';
import { buildDraft, buildPlan, buildSession, START, testId } from '../test/workouts.ts';
import { serializeSession, sessionPath } from '../domain/session.ts';
import { App } from './App.tsx';

const DAY = 86_400_000;

async function open(options: Parameters<typeof createTestServices>[0] = {}, hash = '#/') {
  location.hash = hash;
  const context = createTestServices(options);
  render(<App services={context.services} />);
  await act(() =>
    Promise.all([
      context.services.history.reload(),
      context.services.workout.load(),
      context.services.sync.load(),
    ]),
  );
  return context;
}

/** Puts completed workouts into a fresh database before the app opens it. */
async function withHistory(...sessions: ReturnType<typeof buildSession>[]) {
  const databaseName = uniqueDatabaseName();
  const store = new IndexedDbWorkoutStore(new LocalDatabase(databaseName));
  for (const session of sessions) {
    await store.createDraft(buildDraft({ id: session.id }), buildPlan());
    await store.completeDraft(session, 1);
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

  it('says "saved" only once storage confirms it, and leaves only after the save', async () => {
    const database = new LocalDatabase(uniqueDatabaseName());
    await open({ database });
    await startWorkout('A');
    expect(screen.getByText('נשמר במכשיר')).toBeTruthy();

    const held = holdWrites(database);
    fireEvent.click(card('לחיצת חזה בישיבה במכונה').getByRole('button', { name: /^סט 1:/ }));
    expect(screen.queryByText('נשמר במכשיר')).toBeNull();
    expect(screen.getByText('שומר…')).toBeTruthy();

    fireEvent.click(screen.getByRole('link', { name: 'חזרה למסך הראשי' }));
    await act(() => Promise.resolve());
    expect(screen.getByRole('button', { name: 'סיום אימון' })).toBeTruthy();

    held.release();
    expect(await heading('מעקב אימונים')).toBeTruthy();
    held.restore();
  });

  it('stays on the workout with an error when the last change cannot be stored', async () => {
    const database = new LocalDatabase(uniqueDatabaseName());
    await open({ database });
    await startWorkout('A');
    const failure = vi.spyOn(database, 'transaction').mockRejectedValue(new Error('full'));
    fireEvent.click(card('לחיצת חזה בישיבה במכונה').getByRole('button', { name: /^סט 1:/ }));
    expect(await screen.findByRole('alert')).toBeTruthy();

    const attempts = failure.mock.calls.length;
    fireEvent.click(screen.getByRole('link', { name: 'חזרה למסך הראשי' }));
    // Leaving retried the save, which failed again: the workout stays on screen.
    await vi.waitFor(() => expect(failure.mock.calls.length).toBe(attempts + 1));
    await act(() => failure.mock.results.at(-1)?.value.catch(() => undefined));
    expect(screen.getByRole('button', { name: 'סיום אימון' })).toBeTruthy();
    expect(location.hash).not.toBe('#/');
    expect(screen.getByText('לא נשמר')).toBeTruthy();

    failure.mockRestore();
    fireEvent.click(screen.getByRole('link', { name: 'חזרה למסך הראשי' }));
    expect(await heading('מעקב אימונים')).toBeTruthy();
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

describe('damaged data', () => {
  it('shows a session from an unknown time zone instead of failing', async () => {
    const session = { ...buildSession({ id: testId(1) }), timeZone: 'Israel Time' };
    await open({ databaseName: await withHistory(session) }, `#/history/${session.id}`);
    expect(await screen.findByText(/\(UTC\)/)).toBeTruthy();
  });

  it('replaces a screen that cannot be rendered and lets the user continue', async () => {
    const reportError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { services } = await open();
    act(() => {
      vi.spyOn(services.history, 'state', 'get').mockImplementation(() => {
        throw new Error('broken');
      });
      location.hash = '#/history';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByText('אי אפשר להציג את המסך הזה')).toBeTruthy();
    vi.restoreAllMocks();
    reportError.mockRestore();
    await click('למסך הראשי', 'link');
    expect(await heading('מעקב אימונים')).toBeTruthy();
  });
});

describe('two open windows', () => {
  it('asks to check the workout when another window changed it before finishing', async () => {
    const page = await open();
    await startWorkout('A');
    const other = createTestServices({ databaseName: page.databaseName }).services;
    await other.workout.load();
    other.workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    await vi.waitFor(async () => {
      const third = createTestServices({ databaseName: page.databaseName }).services.workout;
      await third.load();
      expect(third.state.get()).toEqual(other.workout.state.get());
    });

    await click('סיום אימון');
    await click('סיים בכל זאת');
    expect(await screen.findByText(/האימון השתנה בחלון אחר/)).toBeTruthy();
    expect(screen.getByText('1 מתוך 15 סטים')).toBeTruthy();
    expect(page.services.history.sessions).toEqual([]);

    await click('סיים בכל זאת');
    expect(await heading('סיכום אימון')).toBeTruthy();
    expect(page.services.history.sessions[0]?.groups[0]?.exercises[0]?.sets[0]?.completed).toBe(
      true,
    );
  });
});

describe('synchronization (mocked GitHub)', () => {
  const tokenField = () => screen.getByLabelText<HTMLInputElement>(/אסימון גישה/);
  const submitToken = async (token: string) => {
    fireEvent.change(tokenField(), { target: { value: token } });
    await click('התחבר');
  };

  it('shows that workouts are only on this device until they are synchronized', async () => {
    const session = buildSession({ id: testId(1) });
    const databaseName = await withHistory(session);
    await open({ databaseName });
    expect(await screen.findByText('אימון אחד שמור רק במכשיר הזה')).toBeTruthy();
    await click('היסטוריה', 'link');
    expect(await screen.findByText('רק במכשיר הזה')).toBeTruthy();

    await click('הגדרות', 'link');
    expect(await screen.findByText('לא מחובר')).toBeTruthy();
    await submitToken(TEST_TOKEN);
    expect(await screen.findByText('מחובר')).toBeTruthy();
    expect(await screen.findByText(/אין אימונים שממתינים לסנכרון/)).toBeTruthy();
    await click('היסטוריה', 'link');
    expect(await screen.findByText('מסונכרן')).toBeTruthy();
  });

  it('offers the token to password managers as a sign-in form and connects only on request', async () => {
    const { gitHub } = await open({}, '#/settings');
    const account = screen.getByLabelText<HTMLInputElement>('מאגר הנתונים');
    expect(account.getAttribute('autocomplete')).toBe('username');
    expect(account.value).toBe('workout-tracker-data');
    expect(account.readOnly).toBe(true);
    expect(tokenField().getAttribute('autocomplete')).toBe('current-password');
    expect(tokenField().form).not.toBeNull();
    expect(tokenField().form).toBe(account.form);

    // A filled-in token, as a password manager would leave it, is not sent until the user asks.
    fireEvent.change(tokenField(), { target: { value: TEST_TOKEN } });
    await act(() => Promise.resolve());
    expect(gitHub.requests).toHaveLength(0);
    expect(screen.getByText('לא מחובר')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'התחבר' }));
    expect(await screen.findByText('מחובר')).toBeTruthy();
    // The form is gone after success, which password managers read as a completed sign-in.
    expect(screen.queryByLabelText(/אסימון גישה/)).toBeNull();
  });

  it('links to a pre-filled token page and insists on the data repository only', async () => {
    await open({}, '#/settings');
    const link = screen.getByRole('link', { name: 'יצירת אסימון fine-grained ב־GitHub' });
    const url = new URL(link.getAttribute('href') ?? '');
    expect(url.searchParams.get('contents')).toBe('write');
    expect(url.searchParams.get('target_name')).toBe('LIADN7');
    expect(link.getAttribute('rel')).toBe('noreferrer');
    expect(
      screen.getByText((_, element) =>
        element?.tagName === 'STRONG'
          ? /Only select repositories.*workout-tracker-data בלבד/.test(element.textContent ?? '')
          : false,
      ),
    ).toBeTruthy();
  });

  it('masks the token and removes it from the page as soon as it is submitted', async () => {
    await open({}, '#/settings');
    expect(tokenField().type).toBe('password');
    expect(tokenField().name).toBe('');
    const field = tokenField();
    await submitToken(TEST_TOKEN);
    expect(field.value).toBe('');
    await screen.findByText('מחובר');
    expect(document.documentElement.outerHTML).not.toContain(TEST_TOKEN);
    expect(location.href).not.toContain(TEST_TOKEN);
  });

  it('explains unusable and rejected tokens', async () => {
    const { gitHub } = await open({}, '#/settings');
    await submitToken('ghp_0123456789');
    expect((await screen.findByRole('alert')).textContent).toContain('classic');
    expect(gitHub.requests).toEqual([]);

    gitHub.validToken = 'something else';
    await submitToken(TEST_TOKEN);
    expect(await screen.findByText(/האסימון לא תקף/)).toBeTruthy();
    expect(screen.getByText('לא מחובר')).toBeTruthy();
  });

  it('promises no automatic sync when connecting fails without a network', async () => {
    const { gitHub } = await open({}, '#/settings');
    gitHub.faults.push({ method: 'GET', fault: 'network' });
    await submitToken(TEST_TOKEN);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'אין חיבור ל־GitHub. נסה להתחבר שוב כשתהיה רשת.',
    );
  });

  it('never calls a workout synchronized while its sync state is unknown', async () => {
    const session = buildSession({ id: testId(1) });
    const { services } = createTestServices({ databaseName: await withHistory(session) });
    location.hash = '#/history';
    await act(() => services.history.reload());
    render(<App services={services} />);
    expect(await screen.findByRole('link', { name: /אימון A ·/ })).toBeTruthy();
    expect(screen.queryByText('מסונכרן')).toBeNull();
    await act(() => services.sync.load());
    expect(screen.getByText('רק במכשיר הזה')).toBeTruthy();
  });

  it('disconnects on request and keeps the history', async () => {
    const session = buildSession({ id: testId(1) });
    const databaseName = await withHistory(session);
    const { services } = await open({ databaseName }, '#/settings');
    await submitToken(TEST_TOKEN);
    await click('התנתק');
    expect(await screen.findByText('לא מחובר')).toBeTruthy();
    expect(services.history.sessions).toEqual([session]);
  });

  it('presents a conflict with the option to check again, and renders file names as text', async () => {
    const session = buildSession({ id: testId(1) });
    const databaseName = await withHistory(session);
    const gitHub = new FakeGitHub();
    gitHub.files.set(
      sessionPath(session),
      serializeSession({ ...session, completedAt: session.startedAt }),
    );
    gitHub.files.set('sessions/<img src=x onerror=alert(1)>.json', 'broken');
    await open({ databaseName, gitHub }, '#/settings');
    await submitToken(TEST_TOKEN);

    expect(await screen.findByRole('heading', { name: 'דורש תשומת לב' })).toBeTruthy();
    expect(screen.getByText(/שום עותק לא נדרס/)).toBeTruthy();
    expect(await screen.findByText('sessions/<img src=x onerror=alert(1)>.json')).toBeTruthy();
    expect(document.querySelector('img[src="x"]')).toBeNull();

    gitHub.files.set(sessionPath(session), serializeSession(session));
    await click('בדוק שוב');
    await vi.waitFor(() => expect(screen.queryByText(/שום עותק לא נדרס/)).toBeNull());
  });

  it('shows workouts from another device', async () => {
    const session = buildSession({ id: testId(1), day: 'c' });
    const gitHub = new FakeGitHub();
    gitHub.files.set(sessionPath(session), serializeSession(session));
    await open({ gitHub }, '#/settings');
    await submitToken(TEST_TOKEN);
    await click('היסטוריה', 'link');
    expect(await screen.findByRole('link', { name: /אימון C ·/ })).toBeTruthy();
  });
});
