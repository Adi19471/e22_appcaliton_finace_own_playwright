import { BasePage } from './BasePage';

export class DashboardPage extends BasePage {
  readonly path = '/';

  readonly welcomeHeading = this.page.getByRole('heading', { name: /^Good day,/ });
  readonly statCards = this.page.locator('.stat-card');
  readonly totalCustomersValue = this.statCards.filter({ hasText: 'Total customers' }).locator('strong');
  readonly manageCustomersLink = this.page.getByRole('link', { name: 'Manage customers' });
  readonly recentCustomersHeading = this.page.getByRole('heading', { name: 'Recently added customers' });
}
