import { expect, test, type Page } from '@playwright/test';
import {
  BASE_PATH,
  exerciseCard,
  finishWorkout,
  startWorkout,
  trackProblems,
} from './support/page.ts';

const PRESS = 'לחיצת חזה בישיבה במכונה';

test.describe('active workout', () => {
  test('survives a refresh and ends as an immutable history record', async ({ page }) => {
    const problems = trackProblems(page);
    await page.goto(BASE_PATH);
    await startWorkout(page, 'A');

    const press = exerciseCard(page, PRESS);
    await press.getByRole('textbox', { name: 'משקל' }).fill('40');
    await press.getByRole('button', { name: /^סט 1:/ }).click();
    await press.getByRole('button', { name: /^סט 2:/ }).click();
    await press.getByRole('button', { name: 'פירוט סטים' }).click();
    const second = press.getByRole('group', { name: 'סט 2' });
    await second.getByRole('textbox', { name: 'משקל (ק״ג)' }).fill('37.5');
    await second.getByRole('textbox', { name: 'חזרות בפועל' }).fill('9');
    await expect(page.getByText('2 מתוך 15 סטים')).toBeVisible();
    // Shown only after the last edit is committed to IndexedDB, so the refresh cannot lose it.
    await expect(page.getByText('נשמר במכשיר')).toBeVisible();

    await page.reload();
    await expect(page.getByText('2 מתוך 15 סטים')).toBeVisible();
    await expect(press.getByRole('textbox', { name: 'משקל' })).toHaveValue('40');
    await expect(press.getByRole('button', { name: /^סט 2:/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await finishWorkout(page);
    await expect(page.getByText('40 ק״ג · חזרות לא נרשמו')).toBeVisible();
    await expect(page.getByText('37.5 ק״ג · 9 חזרות')).toBeVisible();

    // The finished workout is out of the Back history, so it cannot be completed twice.
    await page.goBack();
    await expect(page.getByRole('button', { name: 'סיום אימון' })).toHaveCount(0);
    await page.goto(`${BASE_PATH}#/history`);
    await expect(page.locator('.session-card')).toHaveCount(1);
    expect(problems).toEqual([]);
  });

  test('suggests the previous weight without recording it', async ({ page }) => {
    await page.goto(BASE_PATH);
    await startWorkout(page, 'A');
    const press = exerciseCard(page, PRESS);
    await press.getByRole('textbox', { name: 'משקל' }).fill('42.5');
    await press.getByRole('button', { name: /^סט 1:/ }).click();
    await finishWorkout(page);

    await page.getByRole('link', { name: 'אימונים' }).click();
    await startWorkout(page, 'A');
    await expect(press.getByRole('textbox', { name: 'משקל' })).toHaveValue('42.5');
    await expect(press.getByText('מהפעם הקודמת, יירשם כשתסמן סט')).toBeVisible();
    await press.getByRole('button', { name: /^סט 1:/ }).click();
    await expect(press.getByText('נרשם לכל הסטים')).toBeVisible();
  });

  test('can skip an optional exercise and bring it back', async ({ page }) => {
    await page.goto(BASE_PATH);
    await startWorkout(page, 'C');
    const total = page.getByText('0 מתוך 18 סטים');
    await expect(total).toBeVisible();
    await page.getByRole('button', { name: 'דלג' }).first().click();
    await expect(page.getByText('דולג באימון הזה')).toBeVisible();
    await expect(total).toBeVisible();
    await page.getByRole('button', { name: 'החזר לאימון' }).click();
    await expect(page.getByText('דולג באימון הזה')).toHaveCount(0);
  });

  test('two tabs never overwrite each other', async ({ page, context }) => {
    await page.goto(BASE_PATH);
    await startWorkout(page, 'A');
    const other = await context.newPage();
    await other.goto(`${BASE_PATH}#/workout`);
    await exerciseCard(other, PRESS)
      .getByRole('button', { name: /^סט 1:/ })
      .click();
    await expect(other.getByText('1 מתוך 15 סטים')).toBeVisible();

    await exerciseCard(page, PRESS)
      .getByRole('button', { name: /^סט 2:/ })
      .click();
    await expect(exerciseCard(page, PRESS).getByRole('button', { name: /^סט 1:/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

test.describe('rest timer', () => {
  test('starts, adjusts, pauses and keeps running across a refresh', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-03-10T16:00:00Z') });
    await page.goto(BASE_PATH);
    await startWorkout(page, 'A');
    // From here on time passes only through `runFor`, however slow the machine is.
    await page.clock.pauseAt(new Date('2026-03-10T16:05:00Z'));
    const timer = page.getByRole('region', { name: 'טיימר מנוחה' });
    const clock = timer.getByRole('timer');

    await timer.getByRole('button', { name: 'אפשרויות טיימר' }).click();
    await timer.getByRole('button', { name: 'התחל מנוחה של 1:30' }).click();
    await page.clock.runFor(10_000);
    await expect(clock).toHaveText('1:20');
    await timer.getByRole('button', { name: 'הוסף 15 שניות' }).click();
    await expect(clock).toHaveText('1:35');
    await timer.getByRole('button', { name: 'הפחת 15 שניות' }).click();
    await expect(clock).toHaveText('1:20');

    // The timer shows no save status; reload once the last tap is stored, so the test checks
    // the refresh and not the race with the write (covered by unit tests and the unload prompt).
    await expect.poll(() => storedTimerRemainingMs(page)).toBe(80_000);
    await page.reload();
    await page.clock.runFor(20_000);
    await expect(clock).toHaveText('1:00');

    await timer.getByRole('button', { name: 'השהה טיימר' }).click();
    await page.clock.runFor(30_000);
    await expect(clock).toHaveText('1:00');
    await timer.getByRole('button', { name: 'התחל טיימר' }).click();
    await page.clock.runFor(61_000);
    await expect(timer).toHaveAttribute('data-status', 'finished');
    await expect(timer.getByRole('status')).toHaveText('המנוחה הסתיימה');
  });
});

/** Milliseconds left on the rest timer as stored in IndexedDB, by the page's (fake) clock. */
function storedTimerRemainingMs(page: Page): Promise<number | null> {
  return page.evaluate(
    () =>
      new Promise<number | null>((resolve, reject) => {
        const open = indexedDB.open('workout-tracker');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const database = open.result;
          const get = database
            .transaction('preferences')
            .objectStore('preferences')
            .get('restTimer');
          get.onerror = () => reject(get.error);
          get.onsuccess = () => {
            database.close();
            const timer = (
              get.result as { value?: { status?: string; endsAt?: number } } | undefined
            )?.value;
            resolve(
              timer?.status === 'running' && timer.endsAt !== undefined
                ? timer.endsAt - Date.now()
                : null,
            );
          };
        };
      }),
  );
}
