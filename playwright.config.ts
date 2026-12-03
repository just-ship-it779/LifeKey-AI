import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: './e2e',
  testIgnore: '**/screenshots.spec.ts', // run with `npm run screenshots`
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    // Test the production build (demo mode needs no Supabase or Gemini keys).
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    timeout: 180_000,
    env: { BROWSER: 'none' }, // stop vite's `server.open` from launching a browser
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
});
