import { expect, type Page } from '@playwright/test';
import { BASE_PATH } from './page.ts';

/** Duplicates the AB template into a personal program with the given name and opens it. */
export async function duplicateAb(page: Page, name: string) {
  await page.goto(`${BASE_PATH}#/programs`);
  const template = page.getByRole('region', { name: 'תבניות מובנות' });
  await template
    .locator('.program-template')
    .filter({ has: page.getByRole('link', { name: /^אימון AB(?!C)/ }) })
    .getByRole('button', { name: /שכפל לתוכנית אישית/ })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'שם התוכנית' }).fill(name);
  await dialog.getByRole('button', { name: 'שכפל' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}
