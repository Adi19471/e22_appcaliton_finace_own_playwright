import { Tag } from '../../src/config/tags';
import { expect, test } from '../../src/fixtures';
import { uniqueTag } from '../../src/test-data/customerFactory';
import { isFieldValid } from '../../src/utils/form';

test.use({ loggedIn: true });

test.describe('Customer form: validation and rendering', { tag: Tag.REGRESSION }, () => {
  test('an empty form cannot be submitted (required fields)', async ({ page, customersPage }) => {
    const createRequests: string[] = [];
    page.on('request', (r) => r.method() === 'POST' && r.url().includes('/api/customers') && createRequests.push(r.url()));
    await customersPage.goto();

    await customersPage.addCustomerButton.click();
    await customersPage.saveButton.click();

    expect(await isFieldValid(customersPage.nameInput)).toBe(false);
    expect(await isFieldValid(customersPage.mobileInput)).toBe(false);
    await expect(customersPage.formHeading).toBeVisible();
    await expect(customersPage.successMessage).toBeHidden();
    expect(createRequests).toHaveLength(0);
  });

  test('a malformed email is blocked by the browser before it reaches the API', async ({ customersPage, customersApi, testData }) => {
    const customer = testData.newCustomer({ email: 'not-an-email' });
    await customersPage.goto();

    await customersPage.addCustomer(customer);

    expect(await isFieldValid(customersPage.emailInput)).toBe(false);
    await expect(customersPage.formHeading).toBeVisible();
    expect(await customersApi.listOrThrow(customer.mobile)).toHaveLength(0);
  });

  test('the edit form is pre-filled with the current values', async ({ customersPage, customersApi, testData }) => {
    const existing = await customersApi.createOrThrow(testData.newCustomer());
    await customersPage.goto();

    await customersPage.openEditForm(existing.name);

    await expect(customersPage.formHeading).toHaveText('Edit customer');
    await expect(customersPage.nameInput).toHaveValue(existing.name);
    await expect(customersPage.mobileInput).toHaveValue(existing.mobile);
    await expect(customersPage.emailInput).toHaveValue(existing.email!);
    await expect(customersPage.addressInput).toHaveValue(existing.address!);
    await expect(customersPage.saveButton).toHaveText('Update customer');
  });

  test('"Add customer" opens an empty form after an edit was closed', async ({ customersPage, customersApi, testData }) => {
    const existing = await customersApi.createOrThrow(testData.newCustomer());
    await customersPage.goto();

    await customersPage.openEditForm(existing.name);
    await customersPage.closeFormButton.click();
    await customersPage.addCustomerButton.click();

    await expect(customersPage.formHeading).toHaveText('Add new customer');
    for (const field of [customersPage.nameInput, customersPage.mobileInput, customersPage.emailInput, customersPage.addressInput]) {
      await expect(field).toHaveValue('');
    }
  });

  test('HTML in a customer name is shown as text, never run (XSS)', async ({ page, customersPage, customersApi, testData }) => {
    let dialogOpened = false;
    page.on('dialog', async (dialog) => {
      dialogOpened = true;
      await dialog.dismiss();
    });
    const customer = await customersApi.createOrThrow(
      testData.newCustomer({ name: `<img src=x onerror=alert(1)> PW ${uniqueTag()}` }),
    );

    await customersPage.goto();

    await expect(customersPage.rowFor(customer.name)).toBeVisible();
    await expect(page.locator('img[src="x"]')).toHaveCount(0);
    expect(dialogOpened).toBe(false);
  });
});
