import { expect, type Page } from '@playwright/test';

export const BASE_PATH = '/workout-tracker/';

/** Collects console errors, uncaught page errors and failed or error-status requests. */
export function trackProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('requestfailed', (request) => {
    // Leaving or reloading a page cancels its remaining downloads; that is not a failure.
    const reason = request.failure()?.errorText;
    if (reason !== 'net::ERR_ABORTED') {
      problems.push(`request failed (${reason}): ${request.url()}`);
    }
  });
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`HTTP ${response.status()}: ${response.url()}`);
  });
  return problems;
}

/** Pixels by which the document is wider than the viewport. */
export const horizontalOverflow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

export const exerciseCard = (page: Page, name: string) =>
  page.getByRole('article').filter({ has: page.getByRole('heading', { level: 3, name }) });

/** Selects a day on the home screen and starts it. */
export async function startWorkout(page: Page, label: 'A' | 'B' | 'C'): Promise<void> {
  await page.getByRole('link', { name: new RegExp(`אימון ${label} ·`) }).click();
  await page.getByRole('button', { name: 'התחל אימון' }).click();
  await expect(page.getByRole('button', { name: 'סיום אימון' })).toBeVisible();
}

/** Finishes the active workout, confirming unfinished sets if asked. */
export async function finishWorkout(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'סיום אימון' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^סיים/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'סיכום אימון' })).toBeVisible();
}
