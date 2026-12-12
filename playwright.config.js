// @ts-check
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './Tests',
  testMatch: ['e2e/**/*.spec.js', 'visual/**/*.spec.js', 'Benchmark/**/*.spec.js'],
  fullyParallel: true,
  timeout: 60000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://127.0.0.1:8000',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        channel: 'chromium',
      },
    },
  ],
  webServer: {
    command: 'swift serve.swift 8000',
    url: 'http://127.0.0.1:8000',
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
});
