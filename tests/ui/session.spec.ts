import { env } from '../../src/config/env';
import { Tag } from '../../src/config/tags';
import { expect, test } from '../../src/fixtures';

// The app keeps the login token in sessionStorage: it survives a reload,
// but every new tab starts signed out.

test.describe('Session handling', { tag: Tag.REGRESSION }, () => {
  test.beforeEach(async ({ loginPage, appShell }) => {
    await loginPage.goto();
    await loginPage.login(env.admin.username, env.admin.password);
    await expect(appShell.pageTitle).toHaveText('Dashboard');
  });

  test('stays signed in after a page reload', async ({ page, appShell }) => {
    await page.reload();

    await expect(appShell.pageTitle).toHaveText('Dashboard');
    await expect(appShell.currentUser).toHaveText(env.admin.username);
  });

  test('a new browser tab starts signed out', async ({ context }) => {
    const secondTab = await context.newPage();

    await secondTab.goto('/customers');

    await expect(secondTab).toHaveURL(/\/login$/);
  });
});

test.describe('Session handling: expired token', { tag: Tag.REGRESSION }, () => {
  test(
    'an invalid or expired token sends the user back to the login page',
    {
      tag: Tag.KNOWN_ISSUE,
      annotation: {
        type: 'issue',
        description: 'BUG: when the token is rejected (e.g. after 60 minutes) the app stays on the page and only shows "Invalid or missing authentication token" instead of asking the user to sign in again.',
      },
    },
    async ({ page, customersPage }) => {
      test.fail();
      await page.addInitScript(() => {
        window.sessionStorage.setItem('access_token', 'expired.or.invalid.token');
        window.sessionStorage.setItem('username', 'admin');
      });

      await customersPage.goto();

      await expect(page).toHaveURL(/\/login$/, { timeout: 3_000 });
    },
  );
});
