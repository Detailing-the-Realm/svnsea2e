import { defineConfig, devices } from '@playwright/test';

// E2E against a running Foundry VTT (not started here): world `svnsea2e-test` must be launched.
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.e2e.js', // not *.spec.js: that suffix belongs to Jest
  workers: 1,
  timeout: 120_000,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    baseURL: process.env.FOUNDRY_URL || 'http://localhost:30000',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    actionTimeout: 15_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1600, height: 1000 } } }],
});
