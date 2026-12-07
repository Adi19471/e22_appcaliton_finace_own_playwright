import { env } from '../../src/config/env';
import { Tag } from '../../src/config/tags';
import { expect, test } from '../../src/fixtures';

test.use({ loggedIn: true });

test.describe('Dashboard', { tag: Tag.REGRESSION }, () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
  });

  test('greets the admin and shows the summary cards', { tag: [Tag.SMOKE, Tag.SANITY] }, async ({ dashboardPage, appShell }) => {
    await expect(appShell.pageTitle).toHaveText('Dashboard');
    await expect(dashboardPage.welcomeHeading).toContainText(env.admin.username);
    await expect(dashboardPage.statCards).toHaveCount(3);
    await expect(dashboardPage.totalCustomersValue).toHaveText(/^\d+$/);
    await expect(dashboardPage.recentCustomersHeading).toBeVisible();
  });

  test('"Manage customers" opens the customer directory', async ({ page, dashboardPage, appShell }) => {
    await dashboardPage.manageCustomersLink.click();

    await expect(page).toHaveURL('/customers');
    await expect(appShell.pageTitle).toHaveText('Customers');
  });

  test('sidebar links switch between Dashboard and Customers', { tag: Tag.SANITY }, async ({ page, appShell }) => {
    await appShell.customersLink.click();
    await expect(page).toHaveURL('/customers');
    await expect(appShell.customersLink).toHaveClass(/active/);

    await appShell.dashboardLink.click();
    await expect(page).toHaveURL('/');
    await expect(appShell.dashboardLink).toHaveClass(/active/);
  });
});
