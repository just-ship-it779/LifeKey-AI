import { defineConfig } from '@playwright/test';
import base from './playwright.config.ts';

// Regenerates docs/screenshots/ for the README: `npm run screenshots`
export default defineConfig({ ...base, testIgnore: [], testMatch: 'screenshots.spec.ts' });
