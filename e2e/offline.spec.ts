import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { BASE_PATH } from './support/page.ts';
import { startStaticServer, type StaticServer } from './support/staticServer.ts';

const DIST = resolve('dist');
const CACHE_PREFIX = 'workout-tracker-shell-';
const MEDIA_CACHE_PREFIX = 'workout-tracker-media-';

/** Waits until the service worker is active and controlling the page. */
async function waitForControl(page: Page) {
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

/** Names of the caches with the given prefix; an empty prefix returns all of them. */
const cacheNames = (page: Page, prefix = CACHE_PREFIX) =>
  page.evaluate(
    async (start) => (await caches.keys()).filter((name) => name.startsWith(start)),
    prefix,
  );

/** URLs of every entry in the caches with the given prefix. */
const cachedUrls = (page: Page, prefix = '') =>
  page.evaluate(async (start) => {
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      if (!name.startsWith(start)) continue;
      const cache = await caches.open(name);
      urls.push(...(await cache.keys()).map((request) => request.url));
    }
    return urls;
  }, prefix);

/** Console errors and uncaught exceptions only: failed requests are asserted separately. */
function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console error: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`page error: ${error.message}`));
  return errors;
}

// These tests serve the production build from a private server that they can stop, so "offline"
// means the origin is genuinely unreachable for both the page and the service worker.
test.describe('offline application shell', () => {
  let server: StaticServer;

  test.beforeEach(async () => {
    server = await startStaticServer(DIST, BASE_PATH);
  });

  test.afterEach(async () => {
    await server.close();
  });

  test('registers a service worker scoped to the base path', async ({ page }) => {
    await page.goto(server.url());
    await waitForControl(page);

    const registration = await page.evaluate(async () => {
      const ready = await navigator.serviceWorker.ready;
      return { scope: ready.scope, script: ready.active?.scriptURL };
    });
    expect(registration.scope).toBe(server.url());
    expect(registration.script).toBe(server.url('sw.js'));

    const names = await cacheNames(page);
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(new RegExp(`^${CACHE_PREFIX}[0-9a-f]{16}$`));
  });

  for (const behaviour of ['hanging', 'failing'] as const) {
    test(`opens from the cache when the host is ${behaviour}`, async ({ page }) => {
      await page.goto(server.url());
      await waitForControl(page);
      server.behaviour = behaviour;
      await page.reload({ timeout: 15_000 });
      await expect(page.getByRole('link', { name: /אימון A/ })).toBeVisible();
    });
  }

  test('precaches the application shell and nothing else', async ({ page }) => {
    await page.goto(server.url());
    await waitForControl(page);

    const urls = await cachedUrls(page, CACHE_PREFIX);
    expect(urls).toContain(server.url());
    expect(urls).toContain(server.url('index.html'));
    expect(urls).toContain(server.url('favicon.svg'));
    expect(urls.some((url) => /\/assets\/index-.*\.js$/.test(url))).toBe(true);
    expect(urls.some((url) => /\/assets\/index-.*\.css$/.test(url))).toBe(true);
    for (const url of urls) {
      expect(url.startsWith(server.url()), `unexpected cache entry: ${url}`).toBe(true);
    }
    expect(urls).not.toContain(server.url('sw.js'));
    expect(urls.filter((url) => url.includes('/exercises/'))).toEqual([]);
  });

  test('downloads every exercise illustration in the background and shows it offline', async ({
    page,
  }) => {
    const files = await readdir(join(DIST, 'exercises'));
    expect(files.length).toBeGreaterThan(0);
    await page.goto(server.url());
    await waitForControl(page);
    await expect
      .poll(async () => (await cachedUrls(page, MEDIA_CACHE_PREFIX)).sort())
      .toEqual(files.map((file) => server.url(`exercises/${file}`)).sort());

    await server.close();
    await page.goto(server.url('#/day/a'));
    await page.getByRole('button', { name: 'התחל אימון' }).click();
    await page.getByRole('button', { name: 'איך מבצעים' }).first().click();
    const picture = page.getByRole('img', { name: /לחיצת חזה בישיבה במכונה/ }).first();
    await expect(picture).toBeVisible();
    await expect
      .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
  });

  test('creates, edits and keeps personal programs while the origin is unreachable', async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(server.url('#/programs'));
    await waitForControl(page);
    // The pictures are downloaded in the background; wait for them so that offline is complete.
    const pictures = (await readdir(join(DIST, 'exercises'))).length;
    await expect
      .poll(async () => (await cachedUrls(page, MEDIA_CACHE_PREFIX)).length)
      .toBe(pictures);
    await server.close();

    // Offline: copy a template, edit it, save, reload.
    await page.reload();
    const template = page.locator('.program-template').filter({
      has: page.getByRole('link', { name: /^אימון AB(?!C)/ }),
    });
    await template.getByRole('button', { name: /שכפל לתוכנית אישית/ }).click();
    await page.getByRole('dialog').getByRole('textbox', { name: 'שם התוכנית' }).fill('בלי רשת');
    await page.getByRole('dialog').getByRole('button', { name: 'שכפל' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'בלי רשת' })).toBeVisible();
    await page.getByRole('link', { name: 'עריכת תוכנית' }).click();
    await page.getByRole('button', { name: 'הסר תרגיל: לחיצת חזה בישיבה במכונה' }).click();
    await page.getByRole('button', { name: 'שמור תוכנית' }).click();
    await expect(page.getByText('נשמר במכשיר')).toBeVisible();

    await page.reload();
    await expect(page.getByText('אין שינויים')).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 3, name: 'לחיצת חזה בישיבה במכונה' }),
    ).toHaveCount(0);
    await page.getByRole('link', { name: 'חזרה לתוכנית' }).click();
    await expect(page.locator('.sync-badge')).toHaveText('רק במכשיר הזה');
    expect(errors).toEqual([]);
  });

  test('reloads fully styled and without errors while offline', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(server.url());
    await waitForControl(page);

    await server.close();
    await page.reload();

    await expect(page.getByRole('heading', { level: 1, name: 'מעקב אימונים' })).toBeVisible();
    // A value that only comes from the cached stylesheet proves the CSS asset loaded offline.
    const badgeRadius = await page
      .locator('.day-badge')
      .first()
      .evaluate((element) => getComputedStyle(element).borderRadius);
    expect(badgeRadius).not.toBe('0px');
    expect(errors).toEqual([]);
  });

  test('serves the shell for other in-scope URLs while offline', async ({ page }) => {
    await page.goto(server.url());
    await waitForControl(page);

    // A URL the browser has never fetched, so only the service worker can answer it.
    await server.close();
    await page.goto(server.url('some/future/route'));
    await expect(page.getByRole('heading', { level: 1, name: 'מעקב אימונים' })).toBeVisible();
  });

  test('does not intercept or cache cross-origin API requests with credentials', async ({
    page,
  }) => {
    await page.route('https://api.github.com/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
        body: '{"ok":true}',
      }),
    );
    await page.goto(server.url());
    await waitForControl(page);

    const status = await page.evaluate(async () => {
      const response = await fetch('https://api.github.com/user', {
        headers: { Authorization: 'Bearer not-a-real-token' },
      });
      return response.status;
    });
    expect(status).toBe(200);

    const urls = await cachedUrls(page);
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.filter((url) => !url.startsWith(server.url()))).toEqual([]);
  });

  test('activates a new deployment and replaces the old cache', async ({ page }) => {
    // Work on a private copy of the build so that "deploying" a change cannot affect other tests.
    const directory = await mkdtemp(join(tmpdir(), 'workout-tracker-sw-'));
    await cp(DIST, directory, { recursive: true });
    const deployed = await startStaticServer(directory, BASE_PATH);

    try {
      await page.goto(deployed.url());
      await waitForControl(page);
      const before = await cacheNames(page);
      expect(before).toHaveLength(1);
      await expect(page).toHaveTitle('מעקב אימונים');

      // Simulate a new deployment: new cache version and changed HTML.
      const workerPath = join(directory, 'sw.js');
      const worker = await readFile(workerPath, 'utf-8');
      expect(worker).toMatch(/"cacheVersion":\s*"[0-9a-f]{16}"/);
      await writeFile(
        workerPath,
        worker.replace(/"cacheVersion":\s*"[0-9a-f]{16}"/, '"cacheVersion": "next0000000000"'),
      );
      const indexPath = join(directory, 'index.html');
      const index = await readFile(indexPath, 'utf-8');
      await writeFile(
        indexPath,
        index.replace('<title>מעקב אימונים</title>', '<title>מעקב אימונים (v2)</title>'),
      );

      await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        await registration?.update();
      });
      await expect.poll(() => cacheNames(page)).toEqual([`${CACHE_PREFIX}next0000000000`]);

      // Online: the new HTML is served. Offline: the new cache is what remains.
      await page.reload();
      await expect(page).toHaveTitle('מעקב אימונים (v2)');
      await deployed.close();
      await page.reload();
      await expect(page).toHaveTitle('מעקב אימונים (v2)');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    } finally {
      await deployed.close();
      await rm(directory, { recursive: true, force: true });
    }
  });
});
