/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: true,
  },
  test: {
    // Playwright specs live in e2e/ and run with `npm run test:e2e`
    include: ['src/**/*.test.ts'],
    env: { TZ: 'UTC' }, // dates in tests are UTC; keep results the same on every machine
  },
})
