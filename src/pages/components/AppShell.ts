import type { Locator, Page } from '@playwright/test';

/** Sidebar and top bar shared by every signed-in page (Layout.jsx in the app). */
export class AppShell {
  readonly sidebar: Locator;
  readonly dashboardLink: Locator;
  readonly customersLink: Locator;
  readonly currentUser: Locator;
  readonly logoutButton: Locator;
  readonly pageTitle: Locator;

  constructor(page: Page) {
    this.sidebar = page.getByRole('complementary');
    this.dashboardLink = this.sidebar.getByRole('link', { name: 'Dashboard' });
    this.customersLink = this.sidebar.getByRole('link', { name: 'Customers' });
    this.currentUser = this.sidebar.locator('.user-info b');
    this.logoutButton = page.getByTitle('Logout');
    this.pageTitle = page.getByRole('heading', { level: 1 });
  }

  async logout(): Promise<void> {
    await this.logoutButton.click();
  }
}
