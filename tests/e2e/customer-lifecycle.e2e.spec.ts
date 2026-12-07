import { env } from '../../src/config/env';
import { Tag } from '../../src/config/tags';
import { expect, test } from '../../src/fixtures';

/**
 * Full business flow through all three layers:
 * the user works in the UI, and every step is checked in the API and in MySQL.
 */
test('customer lifecycle: UI actions verified in API and database', { tag: [Tag.SMOKE, Tag.SANITY, Tag.REGRESSION] }, async ({
  loginPage,
  appShell,
  customersPage,
  customersApi,
  customerRepo,
  testData,
}) => {
  const customer = testData.newCustomer();
  const updated = testData.newCustomer({ address: 'Bengaluru, Karnataka' });

  await test.step('Sign in as admin through the login form', async () => {
    await loginPage.goto();
    await loginPage.login(env.admin.username, env.admin.password);
    await expect(appShell.pageTitle).toHaveText('Dashboard');
  });

  await test.step('Create the customer from the Customers page', async () => {
    await appShell.customersLink.click();
    await customersPage.addCustomer(customer);
    await expect(customersPage.successMessage).toHaveText('Customer created successfully.');
  });

  const id = await test.step('Check the new row in MySQL', async () => {
    const row = await customerRepo.findByMobile(customer.mobile);
    expect(row).toMatchObject(customer);
    return row!.id;
  });

  await test.step('Check the API returns the same customer', async () => {
    const response = await customersApi.get(id);
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ id, ...customer });
  });

  await test.step('Edit the customer in the UI', async () => {
    await customersPage.editCustomer(customer.name, updated);
    await expect(customersPage.successMessage).toHaveText('Customer updated successfully.');
  });

  await test.step('Check the update in MySQL and the API', async () => {
    expect(await customerRepo.findById(id)).toMatchObject(updated);
    expect(await (await customersApi.get(id)).json()).toMatchObject(updated);
  });

  await test.step('Delete the customer in the UI', async () => {
    await customersPage.deleteCustomer(updated.name);
    await expect(customersPage.successMessage).toHaveText('Customer deleted successfully.');
    await expect(customersPage.rowFor(updated.name)).toHaveCount(0);
  });

  await test.step('Check the customer is gone from MySQL and the API', async () => {
    expect(await customerRepo.findById(id)).toBeUndefined();
    expect((await customersApi.get(id)).status()).toBe(404);
  });
});
