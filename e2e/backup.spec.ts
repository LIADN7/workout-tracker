import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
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

// GitHub is MOCKED here; it only proves that the token never ends up in a backup file.

const PRESS = 'לחיצת חזה בישיבה במכונה';

test('a backup restores the history into an empty browser, once', async ({ browser }) => {
  const first = await browser.newContext();
  await mockGitHub(first);
  const page = await first.newPage();
  const problems = trackProblems(page);
  await page.goto(BASE_PATH);
  await startWorkout(page, 'A');
  await exerciseCard(page, PRESS).getByRole('textbox', { name: 'משקל' }).fill('42.5');
  await exerciseCard(page, PRESS)
    .getByRole('button', { name: /^סט 1:/ })
    .click();
  await finishWorkout(page);

  // Connected, so a token is in memory while the file is written.
  await page.goto(`${BASE_PATH}#/settings`);
  await connectToGitHub(page, TEST_TOKEN);
  await expect(page.getByText('אין אימונים שממתינים לסנכרון')).toBeVisible();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'הורדת קובץ גיבוי' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^workout-tracker-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const path = await download.path();
  const content = await readFile(path, 'utf-8');
  expect(content).not.toContain(TEST_TOKEN);
  const file = JSON.parse(content) as {
    format: string;
    sessions: { id: string }[];
    notSynchronized: string[];
  };
  expect(file.format).toBe('workout-tracker-backup');
  expect(file.sessions).toHaveLength(1);
  // Uploaded to the mock repository right after connecting.
  expect(file.notSynchronized).toEqual([]);
  await expect(page.getByRole('status').filter({ hasText: 'נוצר קובץ גיבוי' })).toHaveText(
    'נוצר קובץ גיבוי עם אימון אחד.',
  );
  expect(problems).toEqual([]);
  // Playwright deletes downloads with their context; keep the bytes the user would have saved.
  const backupFile = {
    name: download.suggestedFilename(),
    mimeType: 'application/json',
    buffer: Buffer.from(content, 'utf-8'),
  };
  await first.close();

  // A new profile has no data, as after clearing the site data.
  const second = await browser.newContext();
  const fresh = await second.newPage();
  const freshProblems = trackProblems(fresh);
  await fresh.goto(`${BASE_PATH}#/settings`);
  const chooser = fresh.locator('input[type="file"]');

  await chooser.setInputFiles({
    name: 'other.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"hello": 1}'),
  });
  await expect(fresh.getByRole('alert')).toHaveText('הקובץ שנבחר אינו קובץ גיבוי של האפליקציה.');

  await chooser.setInputFiles(backupFile);
  await expect(fresh.getByText('אימון אחד חדש: יתווסף למכשיר')).toBeVisible();
  const { violations } = await new AxeBuilder({ page: fresh }).analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
  await fresh.getByRole('button', { name: 'שחזר אימון אחד' }).click();
  await expect(fresh.getByText(/^שוחזר אימון אחד/)).toBeVisible();

  await fresh.goto(`${BASE_PATH}#/history`);
  await expect(fresh.locator('.session-card')).toHaveCount(1);
  await expect(fresh.locator('.sync-badge')).toHaveText('רק במכשיר הזה');

  // The same file again adds nothing.
  await fresh.goto(`${BASE_PATH}#/settings`);
  await chooser.setInputFiles(backupFile);
  await expect(fresh.getByText('אימון אחד כבר נמצא במכשיר')).toBeVisible();
  await expect(fresh.getByRole('button', { name: /^שחזר/ })).toHaveCount(0);
  await fresh.goto(`${BASE_PATH}#/history`);
  await expect(fresh.locator('.session-card')).toHaveCount(1);
  expect(freshProblems).toEqual([]);
  await second.close();
});
