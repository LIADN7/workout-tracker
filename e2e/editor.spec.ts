import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  BASE_PATH,
  exerciseCard,
  finishWorkout,
  horizontalOverflow,
  startWorkout,
  trackProblems,
} from './support/page.ts';
import { duplicateAb } from './support/programs.ts';
import { expectGoodScreen } from './support/quality.ts';

/** Names of the exercises of the open day in the editor, in order. */
const editorOrder = (page: Page) => page.getByRole('heading', { level: 3 }).allTextContents();

/**
 * Drags a handle down (positive) or up by `distance` pixels with real input: a mouse on the
 * desktop project, a finger (touch events through the browser's debugging protocol) on the phone.
 */
async function drag(page: Page, handle: Locator, distance: number) {
  await handle.scrollIntoViewIfNeeded();
  const box = await handle.boundingBox();
  if (!box) throw new Error('The handle is not visible.');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const steps = 14;
  if (test.info().project.name === 'mobile') {
    const client = await page.context().newCDPSession(page);
    const point = (offset: number) => [{ x, y: y + offset }];
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(0) });
    for (let step = 1; step <= steps; step += 1) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: point((distance * step) / steps),
      });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await client.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + distance, { steps });
    await page.mouse.up();
  }
}

test('editor: add, replace, set, group, drag, ungroup, save and reload', async ({ page }) => {
  test.slow();
  const problems = trackProblems(page);
  await duplicateAb(page, 'לעריכה');
  await page.getByRole('link', { name: 'עריכת תוכנית' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'עריכת תוכנית' })).toBeVisible();
  const original = await editorOrder(page);
  await expectGoodScreen(page, 'editor');

  // Add an exercise from the picker.
  await page.getByRole('button', { name: 'הוסף תרגיל' }).click();
  const picker = page.getByRole('dialog');
  await expectGoodScreen(page, 'exercise picker');
  await picker.getByRole('textbox', { name: 'חיפוש תרגיל' }).fill('push');
  await picker.getByRole('button', { name: /שכיבות סמיכה/ }).click();
  await expect(page.getByText('יש שינויים שלא נשמרו')).toBeVisible();
  expect((await editorOrder(page)).at(-1)).toBe('שכיבות סמיכה');

  // Replace an exercise of a superset, choosing from all exercises.
  await page.getByRole('button', { name: 'החלף תרגיל: חתירה בישיבה' }).click();
  await expect(page.getByRole('dialog').getByText(/מחליפים את/)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'נקה סינון' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'חיפוש תרגיל' }).fill('חתירה במוט');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /חתירה במוט T/ })
    .click();
  expect(await editorOrder(page)).toContain('חתירה במוט T');

  // Change the prescription of the first exercise.
  const press = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { level: 3, name: 'לחיצת חזה בישיבה במכונה' }) })
    .last();
  await press.getByRole('button', { name: 'הגדרות' }).click();
  await press.getByRole('button', { name: 'הוסף: סטים', exact: true }).click();
  await press.getByRole('textbox', { name: 'חזרות מ־' }).fill('6');
  await press.getByRole('textbox', { name: 'עד' }).fill('9');
  await expect(press.locator('.exercise__plan')).toContainText('9');
  await expectGoodScreen(page, 'editor with the settings of an exercise open');
  await press.getByRole('button', { name: 'הגדרות' }).click();

  // Two single exercises, one of them chest and the other back, become a superset.
  await page
    .getByRole('button', { name: /קבץ עם התרגיל הבא לסופר־סט/ })
    .first()
    .click();
  const superset = page.locator('.eg[data-kind="superset"]').first();
  await expect(superset.getByRole('heading', { level: 3 })).toHaveCount(2);
  expect((await editorOrder(page)).slice(0, 2)).toEqual([
    'לחיצת חזה בישיבה במכונה',
    'מתח / פולי עליון',
  ]);

  // Drag the new superset below the next group, then drag an exercise inside another superset.
  const handle = superset.getByRole('button', { name: /^גרור כדי לשנות את סדר התרגילים/ });
  const ownHeight = (await superset.boundingBox())?.height ?? 300;
  const heightOfNext = (await page.locator('.eg').nth(1).boundingBox())?.height ?? 150;
  // Past the middle of the next group, so that the superset takes its place.
  await drag(page, handle, ownHeight + heightOfNext / 2 + 30);
  expect((await editorOrder(page)).slice(0, 2)).not.toEqual([
    'לחיצת חזה בישיבה במכונה',
    'מתח / פולי עליון',
  ]);
  expect((await editorOrder(page)).indexOf('לחיצת חזה בישיבה במכונה')).toBeGreaterThanOrEqual(2);

  const shoulder = page.locator('.eg[data-kind="superset"]').filter({
    has: page.getByRole('heading', { level: 3, name: 'לחיצת כתפיים עם משקולות' }),
  });
  const inner = shoulder.getByRole('button', {
    name: 'גרור כדי לשנות את הסדר בסופר־סט: לחיצת כתפיים עם משקולות',
  });
  const rowHeight = (await shoulder.locator('.er').first().boundingBox())?.height ?? 120;
  // Past the middle of the next row, whatever the height of the rows.
  await drag(page, inner, rowHeight * 1.5 + 10);
  const within = await shoulder.getByRole('heading', { level: 3 }).allTextContents();
  expect(within).toEqual(['חתירה במוט T', 'לחיצת כתפיים עם משקולות']);

  // Take the first superset apart, then save.
  await page
    .locator('.eg[data-kind="superset"]')
    .filter({ has: page.getByRole('heading', { level: 3, name: 'מתח / פולי עליון' }) })
    .getByRole('button', { name: 'פרק סופר־סט' })
    .click();
  await expect(
    page.locator('.eg[data-kind="superset"]').filter({
      has: page.getByRole('heading', { level: 3, name: 'מתח / פולי עליון' }),
    }),
  ).toHaveCount(0);

  const edited = await editorOrder(page);
  expect(edited).not.toEqual(original);
  await page.getByRole('button', { name: 'שמור תוכנית' }).click();
  await expect(page.getByText('נשמר במכשיר')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'עריכת תוכנית' })).toBeVisible();
  expect(await editorOrder(page)).toEqual(edited);
  await expect(page.getByText('אין שינויים')).toBeVisible();
  expect(problems).toEqual([]);
});

test('editor: leaving with unsaved changes asks first, and a draft survives a reload', async ({
  page,
}) => {
  await duplicateAb(page, 'טיוטה');
  await page.getByRole('link', { name: 'עריכת תוכנית' }).click();
  await page.getByRole('button', { name: 'הסר תרגיל: לחיצת חזה בישיבה במכונה' }).click();
  await page.getByRole('link', { name: 'חזרה לתוכנית' }).click();
  const dialog = page.getByRole('dialog', { name: 'יש שינויים שלא נשמרו' });
  await expect(dialog).toBeVisible();
  await expectGoodScreen(page, 'unsaved changes dialog');
  await dialog.getByRole('button', { name: 'המשך לערוך' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'עריכת תוכנית' })).toBeVisible();

  // Wait until the draft is written, then reload: the edit comes back, and is still not saved.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<boolean>((resolve) => {
            const request = indexedDB.open('workout-tracker');
            request.onsuccess = () => {
              const read = request.result
                .transaction('preferences', 'readonly')
                .objectStore('preferences')
                .getAll();
              read.onsuccess = () => {
                resolve(
                  read.result.some((item: { key: string }) => item.key.startsWith('editorDraft:')),
                );
                request.result.close();
              };
            };
          }),
      ),
    )
    .toBe(true);
  page.once('dialog', (confirmation) => void confirmation.accept());
  await page.reload();
  await expect(page.getByText(/שוחזרה עריכה שלא נשמרה/)).toBeVisible();
  expect(await editorOrder(page)).not.toContain('לחיצת חזה בישיבה במכונה');
  await expectGoodScreen(page, 'editor with a resumed draft');
});

test('a running workout is not affected by editing or switching its program', async ({ page }) => {
  test.slow();
  const problems = trackProblems(page);
  await duplicateAb(page, 'בזמן אימון');
  await page.getByRole('button', { name: 'הפעל תוכנית' }).click();
  await page.getByRole('link', { name: 'אימונים' }).click();
  await startWorkout(page, 'A');
  const press = exerciseCard(page, 'לחיצת חזה בישיבה במכונה');
  await press.getByRole('textbox', { name: 'משקל' }).fill('45');
  await press.getByRole('button', { name: /^סט 1:/ }).click();
  await expect(page.getByText('נשמר במכשיר')).toBeVisible();
  await expect(page.locator('.workout-group__rest').first()).toContainText('60–90');

  // Edit the program (rename it, remove the exercise being done) and switch to another one.
  await page.goto(`${BASE_PATH}#/programs`);
  await page.getByRole('region', { name: 'התוכניות שלי' }).getByRole('link').first().click();
  await page.getByRole('link', { name: 'עריכת תוכנית' }).click();
  await page.getByRole('button', { name: 'הסר תרגיל: לחיצת חזה בישיבה במכונה' }).click();
  await page.getByRole('button', { name: 'שמור תוכנית' }).click();
  await expect(page.getByText('נשמר במכשיר')).toBeVisible();
  await page.goto(`${BASE_PATH}#/programs/abc`);
  await page.getByRole('button', { name: 'הפעל תוכנית' }).click();
  await expect(page.getByText(/האימון שכבר התחיל ממשיך/)).toBeVisible();

  await page.goto(`${BASE_PATH}#/workout`);
  await expect(
    page.getByRole('heading', { level: 1, name: /אימון A · פלג גוף עליון/ }),
  ).toBeVisible();
  await expect(press.getByRole('textbox', { name: 'משקל' })).toHaveValue('45');
  await expect(press.getByRole('button', { name: /^סט 1:/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.workout-group__rest').first()).toContainText('60–90');
  await finishWorkout(page);
  await expect(page.getByText('45 ק״ג')).toBeVisible();
  await page.goto(`${BASE_PATH}#/history`);
  await expect(page.locator('.session-card')).toContainText('A');
  expect(problems).toEqual([]);
});
