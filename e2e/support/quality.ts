import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { horizontalOverflow } from './page.ts';

/** Minimum side of an interactive target in CSS pixels. */
const TOUCH_TARGET = 44;

/** Visible controls smaller than the minimum. Links inside running text are exempt. */
export const smallTargets = (page: Page) =>
  page.evaluate((minimum) => {
    const small: string[] = [];
    for (const element of document.querySelectorAll('button, a, input, summary')) {
      if (element.closest('p, .sync__steps, .skip-link, [hidden]') || element.matches('.skip-link'))
        continue;
      const { width, height } = element.getBoundingClientRect();
      if (width === 0 || (width >= minimum - 0.5 && height >= minimum - 0.5)) continue;
      const name = element.getAttribute('aria-label') ?? element.textContent;
      small.push(`${name?.trim()} ${Math.round(width)}x${Math.round(height)}`);
    }
    return small;
  }, TOUCH_TARGET);

/** No horizontal overflow, big enough touch targets and no accessibility violation (axe). */
export async function expectGoodScreen(page: Page, name: string) {
  await test.step(name, async () => {
    expect(await horizontalOverflow(page), `${name}: overflow`).toBeLessThanOrEqual(0);
    expect(await smallTargets(page), `${name}: touch targets`).toEqual([]);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(' | ')}`),
      `${name}: accessibility`,
    ).toEqual([]);
  });
}
