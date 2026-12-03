import { expect, type Page } from '@playwright/test';

/** Sidebar pages reachable with the demo account. */
export const DEMO_PAGES = [
  { label: 'Dashboard', path: '/dashboard' },
  { label: 'Medical Records', path: '/records' },
  { label: 'Upload Document', path: '/upload' },
  { label: 'AI Assistant', path: '/assistant' },
  { label: 'Health Timeline', path: '/timeline' },
  { label: 'Doctor Visit', path: '/doctor-visit' },
  { label: 'Emergency Profile', path: '/emergency' },
  { label: 'Profile', path: '/profile' },
  { label: 'Settings', path: '/settings' },
] as const;

export async function signInAsDemo(page: Page) {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Try Demo Account' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

export async function openFromSidebar(page: Page, label: string, path: string) {
  await page.getByRole('link', { name: label, exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
}
