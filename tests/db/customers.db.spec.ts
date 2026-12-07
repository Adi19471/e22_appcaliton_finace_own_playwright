import { env } from '../../src/config/env';
import { Tag } from '../../src/config/tags';
import { expect, test } from '../../src/fixtures';

test.describe('Database: customers table', { tag: Tag.REGRESSION }, () => {
  test('a customer created through the API is saved in MySQL', { tag: [Tag.SMOKE, Tag.SANITY] }, async ({ customersApi, customerRepo, testData }) => {
    const payload = testData.newCustomer();

    const created = await customersApi.createOrThrow(payload);
    const row = await customerRepo.findById(created.id);

    expect(row).toMatchObject(payload);
    expect(row?.created_at).toBeInstanceOf(Date);
  });

  test('a customer inserted straight into MySQL is returned by the API', async ({ customersApi, customerRepo, testData }) => {
    const payload = testData.newCustomer();

    const id = await customerRepo.insert(payload);
    const response = await customersApi.get(id);

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ id, ...payload });
  });

  test('an update through the API changes the row in MySQL', { tag: Tag.SANITY }, async ({ customersApi, customerRepo, testData }) => {
    const created = await customersApi.createOrThrow(testData.newCustomer());
    const changes = testData.newCustomer({ address: 'Vijayawada, Andhra Pradesh' });

    await customersApi.update(created.id, changes);
    const row = await customerRepo.findById(created.id);

    expect(row).toMatchObject(changes);
  });

  test('a delete through the API removes the row from MySQL', { tag: Tag.SANITY }, async ({ customersApi, customerRepo, testData }) => {
    const created = await customersApi.createOrThrow(testData.newCustomer());

    await customersApi.delete(created.id);

    expect(await customerRepo.findById(created.id)).toBeUndefined();
  });

  test('the mobile column rejects duplicates (UNIQUE constraint)', async ({ customerRepo, testData }) => {
    const payload = testData.newCustomer();
    await customerRepo.insert(payload);

    await expect(customerRepo.insert({ ...payload, name: 'PW Duplicate' })).rejects.toMatchObject({
      code: 'ER_DUP_ENTRY',
    });
  });
});

test.describe('Database: users table', { tag: Tag.REGRESSION }, () => {
  test('the admin password is stored as a salted hash, never as plain text', { tag: Tag.SANITY }, async ({ userRepo }) => {
    const admin = await userRepo.findByUsername(env.admin.username);

    expect(admin, 'admin user missing: run the backend seed.py').toBeDefined();
    expect(admin!.role).toBe('admin');
    expect(admin!.password_hash).not.toContain(env.admin.password);
    // PBKDF2 format used by the backend: <16-byte salt hex>$<32-byte digest hex>
    expect(admin!.password_hash).toMatch(/^[0-9a-f]{32}\$[0-9a-f]{64}$/);
  });
});
