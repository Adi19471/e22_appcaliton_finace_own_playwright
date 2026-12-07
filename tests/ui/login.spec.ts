import { env } from '../../src/config/env';
import { Tag } from '../../src/config/tags';
import { expect, test } from '../../src/fixtures';

test.describe('Login page', { tag: Tag.REGRESSION }, () => {
  test.beforeEach(async ({ loginPage }) => {
    await loginPage.goto();
  });

  test('admin can sign in and lands on the dashboard', { tag: [Tag.SMOKE, Tag.SANITY] }, async ({ page, loginPage, appShell }) => {
    await loginPage.login(env.admin.username, env.admin.password);

    await expect(page).toHaveURL('/');
    await expect(appShell.pageTitle).toHaveText('Dashboard');
    await expect(appShell.currentUser).toHaveText(env.admin.username);
  });

  test('shows an error for a wrong password', { tag: Tag.SANITY }, async ({ page, loginPage }) => {
    await loginPage.login(env.admin.username, 'wrong-password');

    await expect(loginPage.errorAlert).toHaveText('Invalid username or password');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('shows an error for an unknown user', async ({ loginPage }) => {
    await loginPage.login('no-such-user', 'whatever');

    await expect(loginPage.errorAlert).toHaveText('Invalid username or password');
  });

  test('admin can log out and protected pages are locked again', { tag: Tag.SANITY }, async ({ page, loginPage, appShell }) => {
    await loginPage.login(env.admin.username, env.admin.password);
    await expect(appShell.pageTitle).toHaveText('Dashboard');

    await appShell.logout();
    await expect(loginPage.heading).toBeVisible();

    await page.goto('/customers');
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe('Route protection', { tag: Tag.REGRESSION }, () => {
  for (const route of ['/', '/customers']) {
    test(`opening ${route} without signing in redirects to /login`, async ({ page, loginPage }) => {
      await page.goto(route);

      await expect(page).toHaveURL(/\/login$/);
      await expect(loginPage.heading).toBeVisible();
    });
  }
});
