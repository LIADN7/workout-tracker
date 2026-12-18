import { expect, test, type Page } from '@playwright/test';
import { TEST_TOKEN } from '../src/test/fakeGitHub.ts';
import { parseRevision } from '../src/domain/programRevision.ts';
import { connectToGitHub, mockGitHub } from './support/mockGitHub.ts';
import { BASE_PATH, trackProblems } from './support/page.ts';
import { duplicateAb } from './support/programs.ts';
import { expectGoodScreen } from './support/quality.ts';

// GitHub is MOCKED in every test here. They prove the app's rules against a mock of the API;
// nothing in them has been run against the real repository.

const programFiles = (files: Map<string, string>) =>
  [...files.keys()].filter((path) => path.startsWith('programs/')).sort();

async function connect(page: Page) {
  await page.goto(`${BASE_PATH}#/settings`);
  await connectToGitHub(page, TEST_TOKEN);
  await expect(page.getByText('מחובר', { exact: true })).toBeVisible();
}

async function renameProgram(page: Page, from: string, to: string) {
  await page.goto(`${BASE_PATH}#/programs`);
  await page
    .getByRole('region', { name: 'התוכניות שלי' })
    .getByRole('link', { name: new RegExp(from) })
    .click();
  await page.getByRole('button', { name: 'שנה שם' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'שם התוכנית' }).fill(to);
  await dialog.getByRole('button', { name: 'שמור' }).click();
  await expect(page.getByRole('heading', { level: 1, name: to })).toBeVisible();
}

test('a program edited offline survives a reload, uploads once, and reaches a fresh profile', async ({
  browser,
}) => {
  test.slow();
  const first = await browser.newContext();
  const { gitHub, network } = await mockGitHub(first);
  const page = await first.newPage();
  const problems = trackProblems(page);

  // Edit and save without any connection.
  await duplicateAb(page, 'שמורה במכשיר');
  await expect(page.locator('.sync-badge')).toHaveText('רק במכשיר הזה');
  await page.getByRole('link', { name: 'עריכת תוכנית' }).click();
  await page.getByRole('button', { name: 'הסר תרגיל: לחיצת חזה בישיבה במכונה' }).click();
  await page.getByRole('button', { name: 'שמור תוכנית' }).click();
  await expect(page.getByText('נשמר במכשיר')).toBeVisible();
  expect(gitHub.requests).toEqual([]);

  // The saved program is still there after a reload.
  await page.reload();
  await expect(page.getByText('אין שינויים')).toBeVisible();
  await page.goto(`${BASE_PATH}#/programs`);
  await expect(page.getByRole('link', { name: /שמורה במכשיר/ })).toBeVisible();
  await expect(page.getByText('גרסאות של תוכניות', { exact: false })).toHaveCount(0);

  // A connection that fails leaves everything in place.
  network.online = false;
  await page.goto(`${BASE_PATH}#/settings`);
  await connectToGitHub(page, TEST_TOKEN);
  await expect(page.getByRole('alert')).toBeVisible();
  network.online = true;
  await connect(page);
  await expect.poll(() => programFiles(gitHub.files)).toHaveLength(2);
  const files = programFiles(gitHub.files);
  expect(files[0]).toMatch(/^programs\/p-[0-9a-f]{12}\/000001\.json$/);
  expect(files[1]).toMatch(/^programs\/p-[0-9a-f]{12}\/000002\.json$/);
  const second = parseRevision(gitHub.files.get(files[1] ?? '') ?? '');
  expect(second.parentRevisionId).toBe(
    parseRevision(gitHub.files.get(files[0] ?? '') ?? '').revisionId,
  );
  await expect(page.getByText('אין אימונים שממתינים לסנכרון')).toBeVisible();

  // Synchronizing again and again creates nothing new.
  const writes = gitHub.writes().length;
  for (let round = 0; round < 3; round += 1) {
    await page.getByRole('button', { name: 'סנכרן עכשיו' }).click();
    await expect(page.getByRole('button', { name: 'סנכרן עכשיו' })).toBeEnabled();
  }
  expect(gitHub.writes()).toHaveLength(writes);
  await page.goto(`${BASE_PATH}#/programs`);
  await page.getByRole('link', { name: /שמורה במכשיר/ }).click();
  await expect(page.locator('.sync-badge')).toHaveText('מסונכרנת');
  await page.getByRole('button', { name: 'הפעל תוכנית' }).click();
  await expect(page.getByText('זאת התוכנית הפעילה')).toBeVisible();
  // Only the connection attempt that was made while the network was down failed.
  expect(problems.filter((problem) => !problem.includes('ERR_INTERNET_DISCONNECTED'))).toEqual([]);

  // A fresh browser profile with the same repository downloads the program.
  const second2 = await browser.newContext();
  await mockGitHub(second2, gitHub);
  const fresh = await second2.newPage();
  const freshProblems = trackProblems(fresh);
  await fresh.goto(BASE_PATH);
  await connect(fresh);
  await fresh.goto(`${BASE_PATH}#/programs`);
  const mine = fresh.getByRole('region', { name: 'התוכניות שלי' });
  await expect(mine.getByRole('link', { name: /שמורה במכשיר/ })).toBeVisible();
  await expectGoodScreen(fresh, 'program library on a second device');

  // The active program is each device's own: this one still uses ABC. (A path without a fragment
  // would reload the page and drop the token, which lives in memory only.)
  await fresh.goto(`${BASE_PATH}#/`);
  await expect(
    fresh
      .getByRole('region', { name: 'התוכנית הפעילה' })
      .getByRole('heading', { name: 'אימון ABC' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'שמורה במכשיר' }).first()).toBeVisible();

  // Nothing was written by the second device, and nothing is duplicated by more rounds.
  await fresh.goto(`${BASE_PATH}#/settings`);
  await fresh.getByRole('button', { name: 'סנכרן עכשיו' }).click();
  await expect(fresh.getByRole('button', { name: 'סנכרן עכשיו' })).toBeEnabled();
  expect(gitHub.writes()).toHaveLength(writes);
  expect(programFiles(gitHub.files)).toEqual(files);
  expect(freshProblems).toEqual([]);
  await first.close();
  await second2.close();
});

test('two devices that edit offline: the later one gets a conflict it can resolve without losing work', async ({
  browser,
}) => {
  test.slow();
  const one = await browser.newContext();
  const { gitHub } = await mockGitHub(one);
  const pageA = await one.newPage();
  await duplicateAb(pageA, 'משותפת');
  await connect(pageA);
  await expect.poll(() => programFiles(gitHub.files)).toHaveLength(1);

  const two = await browser.newContext();
  await mockGitHub(two, gitHub);
  const pageB = await two.newPage();
  await pageB.goto(BASE_PATH);
  await connect(pageB);
  await pageB.goto(`${BASE_PATH}#/programs`);
  await expect(pageB.getByRole('link', { name: /משותפת/ })).toBeVisible();

  // Both go offline (tokens live in memory, so reloading disconnects) and edit.
  await pageA.reload();
  await pageB.reload();
  await renameProgram(pageA, 'משותפת', 'השם מ־א');
  await renameProgram(pageB, 'משותפת', 'השם מ־ב');

  // B reaches the repository first.
  await connect(pageB);
  await expect.poll(() => programFiles(gitHub.files)).toHaveLength(2);
  const snapshot = new Map(gitHub.files);

  // A is second: its revision is refused, kept, and shown as a conflict.
  await connect(pageA);
  await pageA.goto(`${BASE_PATH}#/programs`);
  await pageA.getByRole('link', { name: /השם מ־ב/ }).click();
  await expect(pageA.getByText('התנגשות עם המאגר.')).toBeVisible();
  await expectGoodScreen(pageA, 'conflict');
  await pageA.getByText('הצג את הגרסה שלי').click();
  expect(gitHub.files).toEqual(snapshot);

  await pageA.getByRole('button', { name: 'שמור את הגרסה שלי כתוכנית חדשה' }).click();
  await pageA.getByRole('dialog').getByRole('button', { name: 'שמור כתוכנית חדשה' }).click();
  await expect(
    pageA.getByRole('heading', { level: 1, name: 'השם מ־א (העתק מקומי)' }),
  ).toBeVisible();
  await expect.poll(() => programFiles(gitHub.files)).toHaveLength(3);
  // The repository's existing files are exactly as B left them; the copy is a new program.
  for (const [path, content] of snapshot) expect(gitHub.files.get(path)).toBe(content);
  await pageA.goto(`${BASE_PATH}#/programs`);
  await expect(pageA.getByRole('link', { name: /השם מ־ב/ })).toBeVisible();
  await expect(pageA.getByRole('link', { name: /השם מ־א \(העתק מקומי\)/ })).toBeVisible();
  await pageA.goto(`${BASE_PATH}#/settings`);
  await expect(pageA.getByRole('heading', { name: 'דורש תשומת לב' })).toHaveCount(0);
  await one.close();
  await two.close();
});
