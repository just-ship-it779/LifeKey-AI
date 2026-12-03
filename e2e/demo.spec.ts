import { expect, test } from '@playwright/test';
import { DEMO_PAGES, openFromSidebar, signInAsDemo } from './pages.ts';

test('landing page loads and links to sign-in', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/LifeKey/i);
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Try Demo Account' })).toBeVisible();
});

test('protected pages redirect to the landing page when signed out', async ({ page }) => {
  await page.goto('/records');
  await expect(page).toHaveURL(/\/$|\/login$/);
});

test('demo account can open every page without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await signInAsDemo(page);
  for (const { label, path } of DEMO_PAGES) {
    await openFromSidebar(page, label, path);
    await expect(page.locator('main')).not.toBeEmpty();
  }

  expect(errors).toEqual([]);
});
