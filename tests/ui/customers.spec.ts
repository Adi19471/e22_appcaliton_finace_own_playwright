import { Tag } from '../../src/config/tags';
import { expect, test } from '../../src/fixtures';
import { buildCustomer, uniqueTag } from '../../src/test-data/customerFactory';
import type { Customer } from '../../src/types/api.types';

test.use({ loggedIn: true });

test.describe('Customers page: create, edit, delete', { tag: Tag.REGRESSION }, () => {
  test('add a new customer', { tag: [Tag.SMOKE, Tag.SANITY] }, async ({ customersPage, testData }) => {
    const customer = testData.newCustomer();
    await customersPage.goto();

    await customersPage.addCustomer(customer);

    await expect(customersPage.successMessage).toHaveText('Customer created successfully.');
    const row = customersPage.rowFor(customer.name);
    await expect(row).toContainText(customer.mobile);
    await expect(row).toContainText(customer.email!);
    await expect(row).toContainText(customer.address!);
  });

  test('edit an existing customer', { tag: Tag.SANITY }, async ({ customersPage, customersApi, testData }) => {
    const existing = await customersApi.createOrThrow(testData.newCustomer()); // fast setup through the API
    const updated = testData.newCustomer({ address: 'Chennai, Tamil Nadu' });
    await customersPage.goto();

    await customersPage.editCustomer(existing.name, updated);

    await expect(customersPage.successMessage).toHaveText('Customer updated successfully.');
    await expect(customersPage.rowFor(updated.name)).toContainText(updated.mobile);
    await expect(customersPage.rowFor(existing.name)).toHaveCount(0);
  });

  test('delete a customer after confirming', { tag: Tag.SANITY }, async ({ customersPage, customersApi, testData }) => {
    const existing = await customersApi.createOrThrow(testData.newCustomer());
    await customersPage.goto();

    await customersPage.deleteCustomer(existing.name);

    await expect(customersPage.successMessage).toHaveText('Customer deleted successfully.');
    await expect(customersPage.rowFor(existing.name)).toHaveCount(0);
  });

  test('cancelling the delete dialog keeps the customer', async ({ customersPage, customersApi, testData }) => {
    const existing = await customersApi.createOrThrow(testData.newCustomer());
    await customersPage.goto();

    await customersPage.deleteCustomer(existing.name, { confirm: false });

    await expect(customersPage.rowFor(existing.name)).toHaveCount(1);
    expect((await customersApi.get(existing.id)).status()).toBe(200);
  });

  test('cancel closes the form without saving', async ({ customersPage, customersApi, testData }) => {
    const customer = testData.newCustomer();
    await customersPage.goto();

    await customersPage.addCustomerButton.click();
    await customersPage.fillForm(customer);
    await customersPage.cancelButton.click();

    await expect(customersPage.formHeading).toBeHidden();
    expect(await customersApi.listOrThrow(customer.mobile)).toHaveLength(0);
  });

  test('a duplicate mobile number is rejected', { tag: Tag.SANITY }, async ({ customersPage, customersApi, testData }) => {
    const existing = await customersApi.createOrThrow(testData.newCustomer());
    await customersPage.goto();

    await customersPage.addCustomer(testData.newCustomer({ mobile: existing.mobile }));

    await expect(customersPage.errorMessage).toHaveText('Mobile number already exists');
    await expect(customersPage.formHeading).toBeVisible(); // form stays open so the user can fix it
  });
});

// Search tests only READ data, so one customer created in beforeAll is shared by all of them
// (faster than creating one per test). Tests that CHANGE data must keep their own, as above.
test.describe('Customers page: search', { tag: Tag.REGRESSION }, () => {
  // Run these tests in order in one worker, so beforeAll/afterAll run once for the block.
  // (With fullyParallel, each worker that picks up a test would run beforeAll itself.)
  test.describe.configure({ mode: 'default' });

  let target: Customer;

  // beforeAll: once, before the first test of the block. Only worker-scoped fixtures
  // (sharedCustomersApi, db, adminToken, browser…) are available here; `page` is not.
  test.beforeAll(async ({ sharedCustomersApi }) => {
    target = await sharedCustomersApi.createOrThrow(buildCustomer());
  });

  // beforeEach: before every test. Each test gets a fresh page, already on the Customers screen.
  test.beforeEach(async ({ customersPage }) => {
    await customersPage.goto();
  });

  // afterEach: after every test, passed or failed. Checks a rule every search must respect.
  test.afterEach(async ({ customersPage }) => {
    await expect(customersPage.errorMessage, 'a search must never show an error banner').toBeHidden();
  });

  // afterAll: once, after the last test, even if tests failed. Removes the shared data.
  test.afterAll(async ({ sharedCustomersApi }) => {
    if (target) await sharedCustomersApi.delete(target.id);
  });

  test('finds a customer by name', { tag: Tag.SANITY }, async ({ customersPage }) => {
    await customersPage.search(target.name);

    await expect(customersPage.customerRows).toHaveCount(1);
    await expect(customersPage.rowFor(target.name)).toBeVisible();
    await expect(customersPage.resultCount).toHaveText('1');
  });

  test('finds a customer by mobile number', async ({ customersPage }) => {
    await customersPage.search(target.mobile);

    await expect(customersPage.customerRows).toHaveCount(1);
    await expect(customersPage.rowFor(target.name)).toBeVisible();
  });

  test('shows the empty state when nothing matches, and Clear resets the list', async ({ customersPage }) => {
    await customersPage.search(`no-match-${uniqueTag()}`);
    await expect(customersPage.emptyState).toBeVisible();
    await expect(customersPage.customerRows).toHaveCount(0);

    await customersPage.clearSearchButton.click();
    await expect(customersPage.searchInput).toHaveValue('');
    await expect(customersPage.rowFor(target.name)).toBeVisible();
  });
});
