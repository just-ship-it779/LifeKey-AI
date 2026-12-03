/**
 * Captures the README screenshots into docs/screenshots/.
 * Not part of `npm run test:e2e`; run `npm run screenshots`.
 */
import { test } from '@playwright/test';
import { DEMO_PAGES, openFromSidebar, signInAsDemo } from './pages.ts';

const shot = (name: string) => ({ path: `docs/screenshots/${name}.png`, animations: 'disabled' as const });

test('capture README screenshots', async ({ page }) => {
  await page.goto('/');
  await page.screenshot(shot('landing'));

  await signInAsDemo(page);
  for (const { label, path } of DEMO_PAGES) {
    if (label === 'Profile' || label === 'Settings') continue;
    await openFromSidebar(page, label, path);
    await page.waitForLoadState('networkidle');
    await page.mouse.move(1430, 450); // no hover highlight in the shot
    await page.screenshot(shot(path.slice(1)));
  }
});
