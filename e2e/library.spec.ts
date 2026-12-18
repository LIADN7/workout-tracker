import { expect, test } from '@playwright/test';
import { exerciseCatalog } from '../src/content/library.ts';
import { BASE_PATH, trackProblems } from './support/page.ts';
import { expectGoodScreen } from './support/quality.ts';

test('exercise library: search, filters, details and the muscle map', async ({ page }) => {
  test.slow();
  const problems = trackProblems(page);
  await page.goto(`${BASE_PATH}#/exercises`);
  await expect(page.getByRole('heading', { level: 1, name: 'ספריית תרגילים' })).toBeVisible();
  await expect(page.getByText(`${exerciseCatalog.size} תרגילים`).first()).toBeVisible();
  await expectGoodScreen(page, 'exercise library');

  await page.getByRole('textbox', { name: 'חיפוש תרגיל' }).fill('פלאנק');
  await expect(page.getByRole('status')).toContainText('נמצאו 2 תרגילים');
  await page.getByRole('textbox', { name: 'חיפוש תרגיל' }).fill('t bar');
  await expect(page.getByRole('status')).toContainText('נמצא תרגיל אחד');
  await page.getByRole('textbox', { name: 'חיפוש תרגיל' }).fill('');
  await page.getByRole('button', { name: 'ליבה' }).click();
  await page.getByRole('button', { name: 'משקל גוף' }).click();
  await expect(page.getByRole('link', { name: /פלאנק צידי/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /לחיצת חזה עם מוט/ })).toHaveCount(0);
  await expectGoodScreen(page, 'filtered exercise library');

  await page.getByRole('link', { name: /פלאנק צידי/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'פלאנק צידי' })).toBeVisible();
  await expect(page.locator('.muscle-map__list').first()).toContainText('בטן צידית');
  await expect(
    page.locator('.muscle-map [data-muscle="obliques"][data-state="primary"]').first(),
  ).toBeVisible();
  await expect(page.getByText('איור מפושט ללימוד בלבד')).toBeVisible();
  await expectGoodScreen(page, 'exercise details');
  expect(problems).toEqual([]);
});
