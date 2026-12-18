import { expect, test } from '@playwright/test';
import { BASE_PATH, exerciseCard, finishWorkout, trackProblems } from './support/page.ts';
import { duplicateAb } from './support/programs.ts';
import { expectGoodScreen } from './support/quality.ts';

test('programs: browse the templates, copy AB, activate it and train from it', async ({ page }) => {
  test.slow();
  const problems = trackProblems(page);
  await page.goto(`${BASE_PATH}#/programs`);
  await expect(page.getByRole('heading', { level: 1, name: 'תוכניות' })).toBeVisible();
  const templates = page.getByRole('region', { name: 'תבניות מובנות' });
  await expect(templates.getByText('תבנית מובנית', { exact: true })).toHaveCount(4);
  await expectGoodScreen(page, 'program library');

  await templates.getByRole('link', { name: /^אימון AB(?!C)/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^אימון AB(?!C)/ })).toBeVisible();
  await expect(
    page.locator('.program-details__kind .pill', { hasText: /^תבנית מובנית$/ }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'עריכת תוכנית' })).toBeVisible();
  await expectGoodScreen(page, 'template details');

  await duplicateAb(page, 'האימון שלי');
  await expect(page.locator('.pill', { hasText: /^תוכנית אישית$/ })).toBeVisible();
  await expectGoodScreen(page, 'personal program details');
  await page.getByRole('button', { name: 'הפעל תוכנית' }).click();
  await expect(page.getByText('זאת התוכנית הפעילה')).toBeVisible();

  await page.getByRole('link', { name: 'אימונים' }).click();
  const active = page.getByRole('region', { name: 'התוכנית הפעילה' });
  await expect(active.getByRole('heading', { name: 'האימון שלי' })).toBeVisible();
  await expect(page.getByRole('link', { name: /אימון A · פלג גוף עליון/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /אימון B · פלג גוף תחתון ובטן/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /אימון C/ })).toHaveCount(0);
  await expectGoodScreen(page, 'home with a personal program');

  // The choice survives a reload, and the workout it starts is recorded with this program.
  await page.reload();
  await expect(active.getByRole('heading', { name: 'האימון שלי' })).toBeVisible();
  await page.getByRole('link', { name: /אימון A · פלג גוף עליון/ }).click();
  await page.getByRole('button', { name: 'התחל אימון' }).click();
  await expect(page.getByRole('button', { name: 'סיום אימון' })).toBeVisible();
  await expect(exerciseCard(page, 'לחיצת כתפיים עם משקולות')).toBeVisible();
  await finishWorkout(page);
  await page.goto(`${BASE_PATH}#/history`);
  await expect(page.locator('.session-card')).toHaveCount(1);
  await expect(page.locator('.session-card')).toContainText('A');
  expect(problems).toEqual([]);
});
