import { test as base, expect, type APIRequestContext } from '@playwright/test';
import { AuthApi } from '../api/AuthApi';
import { CustomersApi } from '../api/CustomersApi';
import { env } from '../config/env';
import { CustomerRepository } from '../db/CustomerRepository';
import { DbClient } from '../db/DbClient';
import { UserRepository } from '../db/UserRepository';
import { AppShell } from '../pages/components/AppShell';
import { CustomersPage } from '../pages/CustomersPage';
import { DashboardPage } from '../pages/DashboardPage';
import { LoginPage } from '../pages/LoginPage';
import { TestDataManager } from '../test-data/TestDataManager';

type Options = {
  /** Set with `test.use({ loggedIn: true })` to open pages already signed in as admin. */
  loggedIn: boolean;
};

type WorkerFixtures = {
  adminToken: string;
  db: DbClient;
  /** Worker-scoped CustomersApi: the one to use in test.beforeAll / test.afterAll. */
  sharedCustomersApi: CustomersApi;
};

type TestFixtures = {
  failureDiagnostics: void;
  apiRequest: APIRequestContext;
  authedRequest: APIRequestContext;
  authApi: AuthApi;
  customersApi: CustomersApi;
  customerRepo: CustomerRepository;
  userRepo: UserRepository;
  testData: TestDataManager;
  loginPage: LoginPage;
  dashboardPage: DashboardPage;
  customersPage: CustomersPage;
  appShell: AppShell;
};

export const test = base.extend<Options & TestFixtures, WorkerFixtures>({
  loggedIn: [false, { option: true }],

  // ---------- Worker-scoped: created once per worker and shared by its tests ----------
  adminToken: [
    async ({ playwright }, use) => {
      const context = await playwright.request.newContext({ baseURL: env.apiBaseUrl });
      const token = await new AuthApi(context).getToken(env.admin.username, env.admin.password);
      await context.dispose();
      await use(token);
    },
    { scope: 'worker' },
  ],

  db: [
    async ({}, use) => {
      const db = new DbClient();
      await use(db);
      await db.close();
    },
    { scope: 'worker' },
  ],

  // beforeAll/afterAll hooks can only use worker-scoped fixtures, so they get their own API client.
  sharedCustomersApi: [
    async ({ playwright, adminToken }, use) => {
      const context = await playwright.request.newContext({
        baseURL: env.apiBaseUrl,
        extraHTTPHeaders: { Authorization: `Bearer ${adminToken}` },
      });
      await use(new CustomersApi(context));
      await context.dispose();
    },
    { scope: 'worker' },
  ],

  // ================== GLOBAL HOOKS (every test in every file) ==================
  // An `auto` fixture runs around every test without being requested: the code before
  // use() is a global beforeEach, the code after it a global afterEach. Playwright
  // recommends this over hooks in a shared file, which would only apply to that file.
  failureDiagnostics: [
    async ({ playwright }, use, testInfo) => {
      await use(); // the test runs here

      // afterEach: when a test fails, record whether the API was still alive at that moment.
      // That tells "the app crashed" apart from "the test or the feature is broken".
      if (testInfo.status !== testInfo.expectedStatus) {
        const context = await playwright.request.newContext({ baseURL: env.apiBaseUrl });
        const health = await context
          .get('/api/health', { timeout: 5_000 })
          .then(async (r) => `${r.status()} ${await r.text()}`)
          .catch((error: Error) => `API unreachable: ${error.message}`);
        await context.dispose();
        await testInfo.attach('api-health-at-failure', { body: health, contentType: 'text/plain' });
      }
    },
    { auto: true },
  ],

  // ================== UI HOOKS (every test that opens a browser page) ==================
  // These live in the `page` fixture so that API and DB tests never start a browser.
  page: async ({ page, loggedIn, adminToken }, use, testInfo) => {
    // ---- before each UI test ----
    // The app keeps its JWT in sessionStorage, which Playwright's storageState does not
    // save. So instead of logging in through the form, put the token in sessionStorage
    // before the app's own scripts run.
    if (loggedIn) {
      await page.addInitScript(
        ({ token, username }) => {
          window.sessionStorage.setItem('access_token', token);
          window.sessionStorage.setItem('username', username);
        },
        { token: adminToken, username: env.admin.username },
      );
    }

    // Watch for problems the test's own assertions might not notice.
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.stack ?? error.message));
    page.on('response', (response) => {
      if (response.status() >= 500) {
        serverErrors.push(`${response.status()} ${response.request().method()} ${response.url()}`);
      }
    });

    await use(page); // the test runs here

    // ---- after each UI test ----
    if (pageErrors.length) {
      await testInfo.attach('uncaught-page-errors', { body: pageErrors.join('\n\n'), contentType: 'text/plain' });
    }
    if (serverErrors.length) {
      await testInfo.attach('server-errors', { body: serverErrors.join('\n'), contentType: 'text/plain' });
    }
    // A UI flow must never crash the page or get a 5xx from the API, even if the screen looks fine.
    expect(pageErrors, 'Uncaught JavaScript errors in the page (see attachment)').toEqual([]);
    expect(serverErrors, 'API returned 5xx during the test (see attachment)').toEqual([]);
  },

  // ---------- API ----------
  apiRequest: async ({ playwright }, use) => {
    const context = await playwright.request.newContext({ baseURL: env.apiBaseUrl });
    await use(context);
    await context.dispose();
  },

  authedRequest: async ({ playwright, adminToken }, use) => {
    const context = await playwright.request.newContext({
      baseURL: env.apiBaseUrl,
      extraHTTPHeaders: { Authorization: `Bearer ${adminToken}` },
    });
    await use(context);
    await context.dispose();
  },

  authApi: async ({ apiRequest }, use) => use(new AuthApi(apiRequest)),
  customersApi: async ({ authedRequest }, use) => use(new CustomersApi(authedRequest)),

  // ---------- Database ----------
  customerRepo: async ({ db }, use) => use(new CustomerRepository(db)),
  userRepo: async ({ db }, use) => use(new UserRepository(db)),

  // ---------- Test data with automatic cleanup (an afterEach for data) ----------
  testData: async ({ customerRepo }, use) => {
    const manager = new TestDataManager(customerRepo);
    await use(manager);
    await manager.cleanup();
  },

  // ---------- Page objects ----------
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  dashboardPage: async ({ page }, use) => use(new DashboardPage(page)),
  customersPage: async ({ page }, use) => use(new CustomersPage(page)),
  appShell: async ({ page }, use) => use(new AppShell(page)),
});

export { expect };
