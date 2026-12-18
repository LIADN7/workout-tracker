import { expect, test, type Page } from '@playwright/test';
import { TEST_TOKEN } from '../src/test/fakeGitHub.ts';
import { connectToGitHub, mockGitHub } from './support/mockGitHub.ts';
import {
  BASE_PATH,
  exerciseCard,
  finishWorkout,
  startWorkout,
  trackProblems,
} from './support/page.ts';

// GitHub is MOCKED in this file. These tests prove the behaviour of the app, not of the live API.

const PRESS = 'לחיצת חזה בישיבה במכונה';
const badge = (page: Page) => page.locator('.sync-badge');

/** Everything the browser keeps for this origin, as text. */
const storedData = (page: Page) =>
  page.evaluate(async () => {
    const parts = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })];
    parts.push(document.cookie, location.href, document.documentElement.outerHTML);
    parts.push(JSON.stringify(history.state));
    for (const { name } of await indexedDB.databases()) {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name ?? '');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      for (const store of database.objectStoreNames) {
        const records = await new Promise((resolve, reject) => {
          const request = database.transaction(store).objectStore(store).getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        parts.push(`${store}:${JSON.stringify(records)}`);
      }
      database.close();
    }
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        parts.push(request.url, JSON.stringify([...request.headers]));
      }
    }
    return parts.join('\n');
  });

test('complete journey: train, resume, finish, go offline, synchronize', async ({
  page,
  context,
}) => {
  test.slow();
  const { gitHub, network } = await mockGitHub(context);
  const problems = trackProblems(page);

  // Open the app, connect, choose workout A and start it.
  await page.goto(`${BASE_PATH}#/settings`);
  await connectToGitHub(page, TEST_TOKEN);
  await expect(page.getByText('מחובר', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'אימונים' }).click();
  await startWorkout(page, 'A');

  // Record a weight, complete several sets and override one of them.
  const press = exerciseCard(page, PRESS);
  await press.getByRole('textbox', { name: 'משקל' }).fill('40');
  for (const set of [1, 2, 3]) {
    await press.getByRole('button', { name: new RegExp(`^סט ${set}:`) }).click();
  }
  await press.getByRole('button', { name: 'פירוט סטים' }).click();
  const third = press.getByRole('group', { name: 'סט 3' });
  await third.getByRole('textbox', { name: 'משקל (ק״ג)' }).fill('35');
  await third.getByRole('textbox', { name: 'חזרות בפועל' }).fill('8');

  // Start and adjust the rest timer.
  const timer = page.getByRole('region', { name: 'טיימר מנוחה' });
  await timer.getByRole('button', { name: 'התחל טיימר' }).click();
  await timer.getByRole('button', { name: 'הוסף 15 שניות' }).click();
  await expect(timer.getByRole('timer')).toHaveText(/^1:(0|1)\d$/);

  // A refresh keeps the workout and the timer but, by design, not the token.
  await page.reload();
  await expect(page.getByText('3 מתוך 15 סטים')).toBeVisible();
  await expect(press.getByRole('textbox', { name: 'משקל' })).toHaveValue('40');
  await expect(timer).toHaveAttribute('data-status', 'running');

  // Complete it and check the history record.
  await finishWorkout(page);
  await expect(page.getByText('35 ק״ג · 8 חזרות')).toBeVisible();
  await expect(badge(page)).toHaveText('רק במכשיר הזה');
  await page.goto(`${BASE_PATH}#/history`);
  await expect(page.locator('.session-card')).toHaveCount(1);
  expect(gitHub.sessions().length).toBe(0);

  // Reconnect, lose the network and complete another workout.
  await page.getByRole('link', { name: 'הגדרות' }).click();
  await connectToGitHub(page, TEST_TOKEN);
  await expect.poll(() => gitHub.sessions().length).toBe(1);
  expect(problems).toEqual([]);
  const [firstPath, firstContent] = gitHub.sessions()[0] ?? [];
  network.online = false;
  await context.setOffline(true);
  await page.getByRole('link', { name: 'אימונים' }).click();
  await startWorkout(page, 'C');
  await page
    .getByRole('button', { name: /^סט 1:/ })
    .first()
    .click();
  await finishWorkout(page);
  await expect(badge(page)).toHaveText('ממתין לסנכרון');
  await page.goto(`${BASE_PATH}#/history`);
  await expect(badge(page)).toHaveText(['ממתין לסנכרון', 'מסונכרן']);
  await page.getByRole('link', { name: 'הגדרות' }).click();
  await expect(page.getByText(/אימון אחד ממתין לסנכרון/)).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('אין חיבור ל־GitHub');

  // The network returns. The first answer is lost although GitHub stored the file, so the app has
  // to recognise its own workout instead of creating a duplicate or reporting a conflict.
  gitHub.faults.push({ method: 'PUT', fault: 'lost-response' });
  network.online = true;
  await context.setOffline(false);
  await expect.poll(() => gitHub.sessions().length).toBe(2);
  await page.getByRole('button', { name: 'סנכרן עכשיו' }).click();
  await expect(page.getByText(/אין אימונים שממתינים לסנכרון/)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(gitHub.sessions().length).toBe(2);

  // Earlier records are untouched, locally and remotely.
  expect(gitHub.files.get(firstPath ?? '')).toBe(firstContent);
  for (const [path, content] of gitHub.sessions()) {
    expect(path).toMatch(/^sessions\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.json$/);
    expect(path).toContain((JSON.parse(content) as { id: string }).id);
  }
  await page.getByRole('link', { name: 'היסטוריה' }).click();
  await expect(badge(page)).toHaveText(['מסונכרן', 'מסונכרן']);
  await page.locator('.session-card').last().click();
  await expect(page.getByText('40 ק״ג · חזרות לא נרשמו')).toHaveCount(2);
  await expect(page.getByText('35 ק״ג · 8 חזרות')).toBeVisible();
});

test('history reaches a second device and survives offline use there', async ({ browser }) => {
  const first = await browser.newContext();
  const { gitHub } = await mockGitHub(first);
  const phone = await first.newPage();
  await phone.goto(`${BASE_PATH}#/settings`);
  await connectToGitHub(phone, TEST_TOKEN);
  await phone.getByRole('link', { name: 'אימונים' }).click();
  await startWorkout(phone, 'B');
  await finishWorkout(phone);
  await expect(badge(phone)).toHaveText('מסונכרן');

  const second = await browser.newContext();
  const other = await mockGitHub(second);
  for (const [path, content] of gitHub.sessions()) other.gitHub.files.set(path, content);
  const tablet = await second.newPage();
  await tablet.goto(`${BASE_PATH}#/settings`);
  await connectToGitHub(tablet, TEST_TOKEN);
  await tablet.getByRole('link', { name: 'היסטוריה' }).click();
  await expect(tablet.locator('.session-card')).toHaveCount(1);
  other.network.online = false;
  await tablet.reload();
  await expect(tablet.locator('.session-card')).toHaveCount(1);
  expect(other.gitHub.writes()).toEqual([]);
  await first.close();
  await second.close();
});

test('the token is never stored, shown or sent anywhere but to the GitHub API', async ({
  page,
  context,
}) => {
  const { gitHub } = await mockGitHub(context);
  const elsewhere: string[] = [];
  const logs: string[] = [];
  page.on('console', (message) => logs.push(message.text()));
  page.on('request', (request) => {
    const isApi = request.url().startsWith('https://api.github.com/');
    const { authorization, ...headers } = request.headers();
    const visible = `${request.url()} ${request.postData()} ${JSON.stringify(headers)}`;
    if (visible.includes(TEST_TOKEN) || (authorization && !isApi)) elsewhere.push(request.url());
  });
  await page.goto(`${BASE_PATH}#/settings`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect(page.getByLabel(/אסימון גישה/)).toHaveAttribute('type', 'password');
  // A sign-in form as browsers parse it: a username and a current password in one form.
  expect(
    await page
      .getByLabel(/אסימון גישה/)
      .evaluate((input: HTMLInputElement) =>
        [...(input.form?.elements ?? [])].map((field) =>
          field instanceof HTMLInputElement ? `${field.type}:${field.autocomplete}` : field.tagName,
        ),
      ),
  ).toEqual(['text:username', 'password:current-password', 'BUTTON']);
  await connectToGitHub(page, TEST_TOKEN);
  await expect(page.getByText('מחובר', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'אימונים' }).click();
  await startWorkout(page, 'A');
  await finishWorkout(page);
  await expect(badge(page)).toHaveText('מסונכרן');

  expect(gitHub.requests.length).toBeGreaterThan(3);
  const stored = await storedData(page);
  expect(stored).toContain('outbox:');
  expect(stored).not.toContain(TEST_TOKEN);
  // No cached response or stored address of the API (the policy in the page names only its host).
  expect(stored).not.toContain('https://api.github.com/');
  expect(logs.join('\n')).not.toContain(TEST_TOKEN);
  expect(elsewhere).toEqual([]);

  // A new page load starts without any credential.
  const count = gitHub.requests.length;
  await page.goto(`${BASE_PATH}#/settings`);
  await page.reload();
  await expect(page.getByText('לא מחובר')).toBeVisible();
  expect(gitHub.requests).toHaveLength(count);
});

test('the built page blocks requests to any other host', async ({ page }) => {
  await page.goto(BASE_PATH);
  const blocked = await page.evaluate(async () => {
    const violation = new Promise<string>((resolve) => {
      document.addEventListener('securitypolicyviolation', (event) =>
        resolve(event.effectiveDirective),
      );
    });
    await fetch('https://example.com/').catch(() => undefined);
    return violation;
  });
  expect(blocked).toBe('connect-src');
});

test('access problems are explained in Hebrew', async ({ page, context }) => {
  const { gitHub } = await mockGitHub(context);
  await page.goto(`${BASE_PATH}#/settings`);
  await connectToGitHub(page, 'ghp_classic_token_for_everything');
  await expect(page.getByRole('alert')).toContainText('fine-grained');
  expect(gitHub.requests).toEqual([]);

  gitHub.validToken = 'another token';
  await connectToGitHub(page, TEST_TOKEN);
  // While the new attempt runs, the message of the earlier one is still on screen: pick by text.
  await expect(page.getByRole('alert').filter({ hasText: 'האסימון לא תקף' })).toBeVisible();

  gitHub.validToken = TEST_TOKEN;
  gitHub.isPrivate = false;
  await connectToGitHub(page, TEST_TOKEN);
  await expect(page.getByRole('alert').filter({ hasText: 'מאגר הנתונים ציבורי' })).toBeVisible();
});
