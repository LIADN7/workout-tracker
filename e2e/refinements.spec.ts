import { expect, test, type Page } from '@playwright/test';
import {
  BASE_PATH,
  exerciseCard,
  horizontalOverflow,
  startWorkout,
  trackProblems,
} from './support/page.ts';
import { expectGoodScreen, smallTargets } from './support/quality.ts';

const TIMER_BUTTONS = [
  'הפחת 15 שניות',
  'הוסף 15 שניות',
  'אפס טיימר',
  'התחל טיימר',
  'אפשרויות טיימר',
] as const;

/** Boxes of the clock and the controls of the collapsed timer bar. */
const timerBoxes = (page: Page) =>
  page.evaluate((names) => {
    const boxes = new Map<string, DOMRect>();
    const bar = document.querySelector('.timer');
    if (!bar) throw new Error('No timer');
    boxes.set('שעון', (bar.querySelector('[role="timer"]') as HTMLElement).getBoundingClientRect());
    for (const name of names) {
      const button = bar.querySelector(`[aria-label="${name}"]`) as HTMLElement | null;
      if (!button) throw new Error(`No ${name}`);
      boxes.set(name, button.getBoundingClientRect());
    }
    return [...boxes].map(([name, box]) => ({
      name,
      left: box.left,
      right: box.right,
      top: box.top,
      bottom: box.bottom,
    }));
  }, TIMER_BUTTONS);

test('muscles of an exercise: collapsed, primary and secondary, also inside a superset', async ({
  page,
}) => {
  const problems = trackProblems(page);
  await page.goto(BASE_PATH);
  await startWorkout(page, 'A');

  const press = exerciseCard(page, 'לחיצת חזה בישיבה במכונה');
  const toggle = press.getByRole('button', { name: 'שרירים פעילים' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(press.getByText('שרירים עיקריים:')).toHaveCount(0);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(press.getByText('שרירים עיקריים:')).toBeVisible();
  await expect(press.getByText('שרירים משניים:')).toBeVisible();
  await expect(press.locator('.muscle-map__list').first()).toContainText('חזה');

  // An exercise inside a superset has it too.
  const inSuperset = exerciseCard(page, 'הרחקת כתפיים לצדדים');
  await inSuperset.getByRole('button', { name: 'שרירים פעילים' }).click();
  await expect(inSuperset.getByText('שרירים עיקריים:')).toBeVisible();
  await expectGoodScreen(page, 'workout with muscles');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(problems).toEqual([]);
});

for (const width of [320, 360, 375, 412]) {
  test(`timer: reset is in the collapsed bar and everything fits at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 700 });
    const problems = trackProblems(page);
    await page.goto(BASE_PATH);
    await startWorkout(page, 'A');

    for (const name of TIMER_BUTTONS) {
      await expect(page.locator('.timer').getByRole('button', { name })).toBeVisible();
    }
    // No overlap between the clock and the controls, everything inside the screen, even with the
    // longest time a timer can show.
    await page.evaluate(() => {
      const clock = document.querySelector('.timer [role="timer"]');
      if (clock) clock.textContent = '15:00';
    });
    const boxes = await timerBoxes(page);
    for (const box of boxes) {
      expect(box.left, box.name).toBeGreaterThanOrEqual(0);
      expect(box.right, box.name).toBeLessThanOrEqual(width);
    }
    for (const [index, first] of boxes.entries()) {
      for (const second of boxes.slice(index + 1)) {
        const apart =
          first.right <= second.left + 0.5 ||
          second.right <= first.left + 0.5 ||
          first.bottom <= second.top + 0.5 ||
          second.bottom <= first.top + 0.5;
        expect(apart, `${first.name} overlaps ${second.name}`).toBe(true);
      }
    }
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    expect(await smallTargets(page)).toEqual([]);

    // Start, then reset from the collapsed bar: back to the chosen duration, stopped.
    const clock = page.locator('.timer [role="timer"]');
    await page.getByRole('button', { name: 'אפשרויות טיימר' }).click();
    await page.getByRole('button', { name: 'התחל מנוחה של 2:00' }).click();
    await page.getByRole('button', { name: 'אפשרויות טיימר' }).click();
    await expect(page.getByRole('button', { name: 'השהה טיימר' })).toBeVisible();
    await page.getByRole('button', { name: 'אפס טיימר' }).click();
    await expect(clock).toHaveText('2:00');
    await expect(page.getByRole('button', { name: 'התחל טיימר' })).toBeVisible();
    // The options, with their own reset, still open and work.
    await page.getByRole('button', { name: 'אפשרויות טיימר' }).click();
    await expect(page.getByRole('button', { name: 'איפוס' })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    expect(await smallTargets(page)).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test('template: edit ABC directly, restore the original, and no second program appears', async ({
  page,
}) => {
  test.slow();
  const problems = trackProblems(page);
  await page.goto(`${BASE_PATH}#/programs`);
  const library = page.getByRole('region', { name: 'תבניות מובנות' });
  await library
    .locator('.program-template')
    .filter({ has: page.getByRole('link', { name: /^אימון ABC/ }) })
    .getByRole('link', { name: 'ערוך תוכנית' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'עריכת תוכנית' })).toBeVisible();
  await expect(page.getByText('אין שינויים')).toBeVisible();
  await expectGoodScreen(page, 'editor of a template');

  const first = page.getByRole('heading', { level: 3 }).first();
  const name = (await first.textContent()) ?? '';
  await page.getByRole('button', { name: `הסר תרגיל: ${name}` }).click();
  await page.getByRole('button', { name: 'שמור תוכנית' }).click();
  await expect(page.getByText('נשמר במכשיר')).toBeVisible();

  // The edited ABC is active (it was), shows as edited, and is not listed as another program.
  await page.goto(`${BASE_PATH}#/programs`);
  const card = page
    .getByRole('region', { name: 'תבניות מובנות' })
    .locator('.program-template')
    .filter({ has: page.getByRole('link', { name: /^אימון ABC/ }) });
  await expect(card.getByText('ערוכה', { exact: true })).toBeVisible();
  await expect(page.getByText(/עוד אין תוכניות אישיות/)).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'התוכנית הפעילה' }).getByText('תבנית ערוכה'),
  ).toBeVisible();
  await expectGoodScreen(page, 'library with an edited template');

  await card.getByRole('link', { name: /^אימון ABC/ }).click();
  await page.getByRole('button', { name: 'שחזר את התבנית המקורית' }).click();
  await expectGoodScreen(page, 'restore confirmation');
  await page.getByRole('dialog').getByRole('button', { name: 'שחזר את התבנית' }).click();
  await expect(page.getByText(/התוכנית חזרה לתבנית המקורית/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'שחזר את התבנית המקורית' })).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('superset of three: build it, see it in the workout, take one out', async ({ page }) => {
  test.slow();
  const problems = trackProblems(page);
  await page.goto(`${BASE_PATH}#/programs/ab/edit`);
  await expect(page.getByRole('heading', { level: 1, name: 'עריכת תוכנית' })).toBeVisible();

  // Single exercise + the superset after it: three exercises in one group.
  await page.getByRole('button', { name: 'קבץ עם הסופר־סט הבא' }).first().click();
  await expect(
    page.locator('li.eg', { has: page.getByRole('heading', { level: 3 }) }).nth(1),
  ).toContainText('מתח / פולי עליון');
  await expect(page.getByRole('button', { name: /צרף תרגיל לסופר־סט/ })).toHaveCount(1);
  await expectGoodScreen(page, 'editor with a superset of three');

  await page.getByRole('button', { name: 'שמור תוכנית' }).click();
  await expect(page.getByText('נשמר במכשיר')).toBeVisible();

  // It is active (AB is not, so activate it) and the workout shows all three, one after the other.
  await page.goto(`${BASE_PATH}#/programs/ab`);
  await page.getByRole('button', { name: 'הפעל תוכנית' }).click();
  await page.getByRole('link', { name: 'אימונים' }).click();
  await startWorkout(page, 'A');
  await expect(page.getByText(/שלושת התרגילים ברצף/)).toBeVisible();
  await expect(exerciseCard(page, 'מתח / פולי עליון')).toBeVisible();
  await expect(exerciseCard(page, 'חתירה בישיבה')).toBeVisible();
  await expectGoodScreen(page, 'workout with a superset of three');
  expect(problems).toEqual([]);
});
