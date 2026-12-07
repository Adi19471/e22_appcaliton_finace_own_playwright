import * as path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { env } from './src/config/env';

const isCI = !!process.env.CI;
const apiPort = new URL(env.apiBaseUrl).port || '8000';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 1,
  workers: isCI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 7_000 },

  reporter: [['list'], ['html', { open: 'never' }]],

  use: {
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    // GLOBAL SETUP: runs first. Fails fast with a clear message if the API, DB or login is down.
    // `teardown` names the project that runs after every project depending on this one is done.
    { name: 'setup', testMatch: /global\.setup\.ts/, teardown: 'teardown' },
    // GLOBAL TEARDOWN: runs last, removes any test data left behind.
    { name: 'teardown', testMatch: /global\.teardown\.ts/ },

    { name: 'api', testDir: './tests/api', dependencies: ['setup'] },
    { name: 'db', testDir: './tests/db', dependencies: ['setup'] },
    {
      name: 'ui',
      testDir: './tests/ui',
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], baseURL: env.uiBaseUrl },
    },
    {
      name: 'e2e',
      testDir: './tests/e2e',
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], baseURL: env.uiBaseUrl },
    },
  ],

  // When APP_ROOT is set in .env, start the backend and frontend automatically
  // (or reuse them if they are already running).
  webServer: env.appRoot
    ? [
        {
          name: 'API',
          command: `python -m uvicorn app.main:app --port ${apiPort}`,
          cwd: path.join(env.appRoot, 'backend'),
          url: `${env.apiBaseUrl}/api/health`,
          reuseExistingServer: !isCI,
          timeout: 60_000,
        },
        {
          name: 'UI',
          command: 'npm run dev',
          cwd: path.join(env.appRoot, 'frontend'),
          url: env.uiBaseUrl,
          reuseExistingServer: !isCI,
          timeout: 60_000,
        },
      ]
    : undefined,
});
