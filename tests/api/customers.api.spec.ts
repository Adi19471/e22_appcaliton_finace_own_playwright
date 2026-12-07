import { CustomersApi } from '../../src/api/CustomersApi';
import { env } from '../../src/config/env';
import { Tag } from '../../src/config/tags';
import { expect, test } from '../../src/fixtures';
import type { Customer, ValidationIssue } from '../../src/types/api.types';

const UNKNOWN_ID = 999_999_999;

test.describe('Customers API: authorization', { tag: Tag.REGRESSION }, () => {
  test('rejects requests without a token (401)', { tag: Tag.SANITY }, async ({ apiRequest }) => {
    const response = await new CustomersApi(apiRequest).list();

    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ detail: 'Invalid or missing authentication token' });
  });

  test('rejects requests with an invalid token (401)', async ({ playwright }) => {
    const badRequest = await playwright.request.newContext({
      baseURL: env.apiBaseUrl,
      extraHTTPHeaders: { Authorization: 'Bearer not-a-real-token' },
    });
    const response = await new CustomersApi(badRequest).list();

    expect(response.status()).toBe(401);
    await badRequest.dispose();
  });
});

test.describe('Customers API: CRUD', { tag: Tag.REGRESSION }, () => {
  test('POST creates a customer (201)', { tag: [Tag.SMOKE, Tag.SANITY] }, async ({ customersApi, testData }) => {
    const payload = testData.newCustomer();

    const response = await customersApi.create(payload);

    expect(response.status()).toBe(201);
    const body = (await response.json()) as Customer;
    expect(body).toMatchObject(payload);
    expect(body.id).toEqual(expect.any(Number));
    expect(body.created_at).toBeTruthy();
  });

  test('GET /{id} returns the customer', { tag: Tag.SANITY }, async ({ customersApi, testData }) => {
    const created = await customersApi.createOrThrow(testData.newCustomer());

    const response = await customersApi.get(created.id);

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual(created);
  });

  test('GET list returns newest customers first', async ({ customersApi, testData }) => {
    const older = await customersApi.createOrThrow(testData.newCustomer());
    const newer = await customersApi.createOrThrow(testData.newCustomer());

    const ids = (await customersApi.listOrThrow()).map((c) => c.id);

    expect(ids).toContain(older.id);
    expect(ids.indexOf(newer.id)).toBeLessThan(ids.indexOf(older.id));
  });

  test('GET list searches by name and by mobile', { tag: Tag.SANITY }, async ({ customersApi, testData }) => {
    const target = await customersApi.createOrThrow(testData.newCustomer());
    const other = await customersApi.createOrThrow(testData.newCustomer());

    const byName = await customersApi.listOrThrow(target.name);
    expect(byName.map((c) => c.id)).toEqual([target.id]);

    const byMobile = await customersApi.listOrThrow(target.mobile);
    expect(byMobile.map((c) => c.id)).toEqual([target.id]);
    expect(byMobile.map((c) => c.id)).not.toContain(other.id);
  });

  test('PUT updates every field (200)', { tag: Tag.SANITY }, async ({ customersApi, testData }) => {
    const created = await customersApi.createOrThrow(testData.newCustomer());
    const changes = testData.newCustomer({ address: 'Tirupati, Andhra Pradesh' });

    const response = await customersApi.update(created.id, changes);

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ id: created.id, ...changes });
  });

  test('DELETE removes the customer (204), then GET returns 404', { tag: Tag.SANITY }, async ({ customersApi, testData }) => {
    const created = await customersApi.createOrThrow(testData.newCustomer());

    const deleteResponse = await customersApi.delete(created.id);
    expect(deleteResponse.status()).toBe(204);

    const getResponse = await customersApi.get(created.id);
    expect(getResponse.status()).toBe(404);
  });
});

test.describe('Customers API: business rules and errors', { tag: Tag.REGRESSION }, () => {
  test('POST with a mobile that already exists returns 409', { tag: Tag.SANITY }, async ({ customersApi, testData }) => {
    const existing = await customersApi.createOrThrow(testData.newCustomer());

    const response = await customersApi.create(testData.newCustomer({ mobile: existing.mobile }));

    expect(response.status()).toBe(409);
    expect(await response.json()).toEqual({ detail: 'Mobile number already exists' });
  });

  test('PUT to another customer\'s mobile returns 409', async ({ customersApi, testData }) => {
    const first = await customersApi.createOrThrow(testData.newCustomer());
    const second = await customersApi.createOrThrow(testData.newCustomer());

    const response = await customersApi.update(second.id, { ...second, mobile: first.mobile });

    expect(response.status()).toBe(409);
  });

  test('GET, PUT and DELETE an unknown id return 404', async ({ customersApi, testData }) => {
    const notFound = { detail: 'Customer not found' };

    const getResponse = await customersApi.get(UNKNOWN_ID);
    expect(getResponse.status()).toBe(404);
    expect(await getResponse.json()).toEqual(notFound);

    const putResponse = await customersApi.update(UNKNOWN_ID, testData.newCustomer());
    expect(putResponse.status()).toBe(404);

    const deleteResponse = await customersApi.delete(UNKNOWN_ID);
    expect(deleteResponse.status()).toBe(404);
  });

  // Data-driven: one test per invalid field.
  const invalidCases = [
    { title: 'a name shorter than 2 characters', override: { name: 'A' }, field: 'name' },
    { title: 'a mobile shorter than 10 characters', override: { mobile: '12345' }, field: 'mobile' },
    { title: 'a malformed email', override: { email: 'not-an-email' }, field: 'email' },
  ];

  for (const { title, override, field } of invalidCases) {
    test(`POST rejects ${title} (422)`, async ({ customersApi, testData }) => {
      const response = await customersApi.create(testData.newCustomer(override));

      expect(response.status()).toBe(422);
      const { detail } = (await response.json()) as { detail: ValidationIssue[] };
      expect(detail.map((issue) => issue.loc.at(-1))).toContain(field);
    });
  }
});
