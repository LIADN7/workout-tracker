import { expect, test, type Page } from '@playwright/test';

const BASE_PATH = '/workout-tracker/';

/** Collects console errors, uncaught page errors and failed or error-status requests. */
function trackProblems(page: Page) {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('requestfailed', (request) => problems.push(`request failed: ${request.url()}`));
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`HTTP ${response.status()}: ${response.url()}`);
  });
  return problems;
}

test.describe('production build', () => {
  test('loads under the base path without errors', async ({ page }) => {
    const problems = trackProblems(page);
    await page.goto(BASE_PATH);

    await expect(page.getByRole('heading', { level: 1, name: 'מעקב אימונים' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'התשתית מוכנה' })).toBeVisible();
    await expect(page).toHaveTitle('מעקב אימונים');
    expect(problems).toEqual([]);
  });

  test('requests only same-origin assets under the base path', async ({ page, baseURL }) => {
    const urls: string[] = [];
    page.on('request', (request) => urls.push(request.url()));
    await page.goto(BASE_PATH);
    await expect(page.getByRole('main')).toBeVisible();

    expect(urls.length).toBeGreaterThan(1);
    for (const url of urls) {
      expect(url.startsWith(`${baseURL}${BASE_PATH}`), `unexpected request: ${url}`).toBe(true);
    }
    const scriptSrc = await page.locator('script[type="module"]').getAttribute('src');
    expect(scriptSrc?.startsWith(`${BASE_PATH}assets/`)).toBe(true);
  });

  test('serves the stylesheet and favicon', async ({ page }) => {
    const stylesheet = page.locator('link[rel="stylesheet"]');
    await page.goto(BASE_PATH);
    expect(await stylesheet.getAttribute('href')).toMatch(new RegExp(`^${BASE_PATH}assets/`));

    const iconHref = await page.locator('link[rel="icon"]').getAttribute('href');
    expect(iconHref).toBe(`${BASE_PATH}favicon.svg`);
    const response = await page.request.get(iconHref ?? '');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('image/svg+xml');
  });
});

test.describe('Hebrew and RTL', () => {
  test('document is Hebrew and right-to-left', async ({ page }) => {
    await page.goto(BASE_PATH);
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const direction = await page.evaluate(() => getComputedStyle(document.body).direction);
    expect(direction).toBe('rtl');
  });

  test('inline content starts at the right-hand side', async ({ page }) => {
    await page.goto(BASE_PATH);
    const badge = await page.locator('.status-badge').boundingBox();
    const viewport = page.viewportSize();
    expect(badge).not.toBeNull();
    expect(viewport).not.toBeNull();
    if (!badge || !viewport) return;
    expect(badge.x + badge.width / 2).toBeGreaterThan(viewport.width / 2);
  });
});

test.describe('responsive layout', () => {
  test('has no horizontal overflow', async ({ page }) => {
    await page.goto(BASE_PATH);
    await expect(page.getByRole('main')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('content width fits the viewport and is capped on desktop', async ({ page }, testInfo) => {
    await page.goto(BASE_PATH);
    const main = await page.getByRole('main').boundingBox();
    const viewport = page.viewportSize();
    expect(main).not.toBeNull();
    expect(viewport).not.toBeNull();
    if (!main || !viewport) return;

    if (testInfo.project.name === 'mobile') {
      expect(viewport.width).toBeLessThan(500);
      expect(main.width).toBeLessThanOrEqual(viewport.width);
      expect(main.width).toBeGreaterThan(viewport.width * 0.9);
    } else {
      expect(main.width).toBeLessThanOrEqual(700);
      const centre = main.x + main.width / 2;
      expect(Math.abs(centre - viewport.width / 2)).toBeLessThan(2);
    }
  });

  test('skip link becomes visible on keyboard focus and moves focus to main', async ({ page }) => {
    await page.goto(BASE_PATH);
    const skipLink = page.getByRole('link', { name: 'דלג לתוכן הראשי' });
    await skipLink.focus();
    await expect(skipLink).toBeInViewport();
    await skipLink.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
  });
});
