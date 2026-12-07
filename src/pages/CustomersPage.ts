import { expect, type Locator, type Request } from '@playwright/test';
import type { CustomerPayload } from '../types/api.types';
import { BasePage } from './BasePage';

export class CustomersPage extends BasePage {
  readonly path = '/customers';

  // Messages
  readonly successMessage = this.page.getByRole('status');
  readonly errorMessage = this.page.getByRole('alert');

  // Add / edit form
  readonly addCustomerButton = this.page.getByRole('button', { name: 'Add customer' });
  readonly formHeading = this.page.getByRole('heading', { name: /^(Add new|Edit) customer$/ });
  // exact: true matters here: a plain 'Address' would also match 'Email address'.
  readonly nameInput = this.page.getByRole('textbox', { name: 'Customer name', exact: true });
  readonly mobileInput = this.page.getByRole('textbox', { name: 'Mobile number', exact: true });
  readonly emailInput = this.page.getByRole('textbox', { name: 'Email address', exact: true });
  readonly addressInput = this.page.getByRole('textbox', { name: 'Address', exact: true });
  readonly saveButton = this.page.getByRole('button', { name: /^(Save|Update) customer$/ });
  readonly cancelButton = this.page.getByRole('button', { name: 'Cancel', exact: true });
  readonly closeFormButton = this.page.getByRole('button', { name: 'Close form' });

  // Search and table
  readonly searchInput = this.page.getByRole('textbox', { name: 'Search customers' });
  readonly searchButton = this.page.getByRole('button', { name: 'Search', exact: true });
  readonly clearSearchButton = this.page.getByRole('button', { name: 'Clear', exact: true });
  readonly resultCount = this.page.locator('.count-pill');
  readonly customerRows = this.page.getByRole('row').filter({ has: this.page.getByRole('cell') });
  readonly emptyState = this.page.getByText('No customers found');

  /**
   * The page fetches the full list on load (twice in React dev StrictMode) and does not
   * cancel those requests. If a search starts before they finish, a late "all customers"
   * response can overwrite the search results, so wait until those requests are done.
   *
   * This watches only the app's own list requests. 'networkidle' would also wait for
   * third-party traffic (Google Fonts) and sometimes never settles, so it is not used.
   */
  override async goto(): Promise<void> {
    const isListRequest = (r: Request) => r.method() === 'GET' && new URL(r.url()).pathname === '/api/customers';
    const inFlight = new Set<Request>();
    const onStart = (r: Request) => isListRequest(r) && inFlight.add(r);
    const onEnd = (r: Request) => inFlight.delete(r);
    this.page.on('request', onStart);
    this.page.on('requestfinished', onEnd);
    this.page.on('requestfailed', onEnd);
    try {
      const firstLoad = this.page.waitForResponse((response) => isListRequest(response.request()));
      await super.goto();
      await firstLoad;
      await expect.poll(() => inFlight.size, { message: 'initial customer list requests should finish' }).toBe(0);
    } finally {
      this.page.off('request', onStart);
      this.page.off('requestfinished', onEnd);
      this.page.off('requestfailed', onEnd);
    }
  }

  rowFor(text: string): Locator {
    return this.customerRows.filter({ hasText: text });
  }

  async fillForm(customer: CustomerPayload): Promise<void> {
    await this.nameInput.fill(customer.name);
    await this.mobileInput.fill(customer.mobile);
    await this.emailInput.fill(customer.email ?? '');
    await this.addressInput.fill(customer.address ?? '');
  }

  async addCustomer(customer: CustomerPayload): Promise<void> {
    await this.addCustomerButton.click();
    await this.fillForm(customer);
    await this.saveButton.click();
  }

  async openEditForm(name: string): Promise<void> {
    await this.page.getByRole('button', { name: `Edit ${name}`, exact: true }).click();
  }

  async editCustomer(currentName: string, updated: CustomerPayload): Promise<void> {
    await this.openEditForm(currentName);
    await this.fillForm(updated);
    await this.saveButton.click();
  }

  /** Clicks Delete and answers the browser's confirm() dialog. */
  async deleteCustomer(name: string, { confirm = true } = {}): Promise<void> {
    this.page.once('dialog', (dialog) => (confirm ? dialog.accept() : dialog.dismiss()));
    await this.page.getByRole('button', { name: `Delete ${name}`, exact: true }).click();
  }

  async search(term: string): Promise<void> {
    await this.searchInput.fill(term);
    await this.searchButton.click();
  }
}
