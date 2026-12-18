import { expect, test } from '@playwright/test';
import { TEST_TOKEN } from '../src/test/fakeGitHub.ts';
import { connectToGitHub, mockGitHub } from './support/mockGitHub.ts';
import {
  BASE_PATH,
  exerciseCard,
  finishWorkout,
  startWorkout,
  trackProblems,
} from './support/page.ts';
import { expectGoodScreen } from './support/quality.ts';

test('every screen is accessible, touchable and fits the viewport', async ({ page }) => {
  test.slow(); // One axe analysis per screen.
  const problems = trackProblems(page);
  await page.goto(BASE_PATH);
  await expect(page.getByRole('link', { name: /אימון A ·/ })).toBeVisible();
  await page.getByText('דגשים לתוכנית').click();
  await expectGoodScreen(page, 'home');

  for (const [hash, text] of [
    ['#/history', 'עוד אין אימונים'],
    ['#/progress', 'עוד אין מה להשוות'],
    ['#/settings', 'קרדיט לאיורים'],
    ['#/workout', 'אין אימון פעיל'],
  ] as const) {
    await page.goto(`${BASE_PATH}${hash}`);
    await expect(page.getByRole('heading', { name: text })).toBeVisible();
    await expectGoodScreen(page, `empty ${hash}`);
  }

  await page.goto(`${BASE_PATH}#/day/b`);
  await expect(page.getByRole('button', { name: 'התחל אימון' })).toBeEnabled();
  await expectGoodScreen(page, 'day');

  await page.goto(BASE_PATH);
  await startWorkout(page, 'A');
  const triceps = exerciseCard(page, 'פשיטת מרפקים בחבל');
  await triceps.getByRole('textbox', { name: 'משקל' }).fill('22.5');
  await triceps.getByRole('button', { name: /^סט 1:/ }).click();
  await triceps.getByRole('button', { name: 'פירוט סטים' }).click();
  await exerciseCard(page, 'פרפר לחזה במכונה').getByRole('button', { name: 'איך מבצעים' }).click();
  await page.getByRole('button', { name: 'אפשרויות טיימר' }).click();
  await page.getByRole('button', { name: 'התחל טיימר' }).click();
  await expectGoodScreen(page, 'active workout');

  await page.getByRole('button', { name: 'סיום אימון' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectGoodScreen(page, 'finish dialog');
  await page.getByRole('button', { name: 'חזרה לאימון' }).click();

  await page.getByRole('link', { name: /חזרה למסך הראשי/ }).click();
  await expect(page.getByRole('link', { name: /המשך אימון A/ })).toBeVisible();
  await expectGoodScreen(page, 'home with active workout');
  await page.goto(`${BASE_PATH}#/day/b`);
  await expect(page.getByRole('link', { name: 'המשך אימון A' })).toBeVisible();
  await expectGoodScreen(page, 'day while another workout is active');
  await page.goto(BASE_PATH);
  await page.getByRole('link', { name: /המשך אימון A/ }).click();
  await finishWorkout(page);
  await expectGoodScreen(page, 'session detail');

  await page.goto(`${BASE_PATH}#/history`);
  await expect(page.locator('.session-card')).toHaveCount(1);
  await expectGoodScreen(page, 'history');
  await page.goto(`${BASE_PATH}#/progress`);
  await expect(page.locator('.progress-card')).toHaveCount(1);
  await expectGoodScreen(page, 'progress');

  // Workout C has optional exercises, whose short "skip" buttons need the full touch size, too.
  await page.goto(BASE_PATH);
  await startWorkout(page, 'C');
  await expect(page.getByRole('button', { name: 'דלג' })).toHaveCount(2);
  await expectGoodScreen(page, 'workout with optional exercises');
  expect(problems).toEqual([]);
});

test('synchronization screens are accessible, touchable and fit the viewport', async ({
  page,
  context,
}) => {
  test.slow();
  const { gitHub } = await mockGitHub(context);
  gitHub.files.set('sessions/2026/03/a-file-with-a-rather-long-name-that-is-broken.json', '{');
  await page.goto(BASE_PATH);
  await startWorkout(page, 'A');
  await finishWorkout(page);
  await page.goto(BASE_PATH);
  await expect(page.getByText('אימון אחד שמור רק במכשיר הזה')).toBeVisible();
  await expectGoodScreen(page, 'home with an unsynchronized workout');

  await page.goto(`${BASE_PATH}#/settings`);
  await page.getByText('איך יוצרים אסימון').click();
  await page.getByRole('button', { name: 'התחבר' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expectGoodScreen(page, 'connection form with an error');

  gitHub.faults.push({ method: 'PUT', fault: { status: 403 } });
  await connectToGitHub(page, TEST_TOKEN);
  await expect(page.getByRole('alert')).toContainText('לא לשמור');
  await expectGoodScreen(page, 'connected without write permission');
  await page.getByRole('button', { name: 'סנכרן עכשיו' }).click();
  await expect(page.getByRole('heading', { name: 'דורש תשומת לב' })).toBeVisible();
  await expectGoodScreen(page, 'connected with an unusable file');
  await page.getByRole('link', { name: 'היסטוריה' }).click();
  await expect(page.getByText('מסונכרן')).toBeVisible();
  await expectGoodScreen(page, 'synchronized history');
});
