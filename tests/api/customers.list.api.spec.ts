import { Tag } from '../../src/config/tags';
import { expect, test } from '../../src/fixtures';
import { buildCustomer, uniqueTag } from '../../src/test-data/customerFactory';
import type { Customer } from '../../src/types/api.types';

// Read-only checks on GET /api/customers, all sharing one batch of 3 customers that is
// created once in beforeAll and deleted once in afterAll.

test.describe('Customers API: list results (shared data)', { tag: Tag.REGRESSION }, () => {
  test.describe.configure({ mode: 'default' }); // one worker, in order: beforeAll runs once

  let batchTag: string;
  let batch: Customer[] = [];

  test.beforeAll(async ({ sharedCustomersApi }) => {
    batchTag = `PW Batch ${uniqueTag()}`;
    batch = [];
    for (const letter of ['A', 'B', 'C']) {
      batch.push(await sharedCustomersApi.createOrThrow(buildCustomer({ name: `${batchTag} ${letter}` })));
    }
  });

  test.afterAll(async ({ sharedCustomersApi }) => {
    for (const customer of batch) await sharedCustomersApi.delete(customer.id);
  });

  test('searching the batch name returns exactly the batch', async ({ customersApi }) => {
    const results = await customersApi.listOrThrow(batchTag);

    expect(results.map((c) => c.id).sort()).toEqual(batch.map((c) => c.id).sort());
  });

  test('results are ordered newest first', async ({ customersApi }) => {
    const results = await customersApi.listOrThrow(batchTag);

    expect(results.map((c) => c.name)).toEqual([`${batchTag} C`, `${batchTag} B`, `${batchTag} A`]);
  });

  test('every result has the documented fields and types', async ({ customersApi }) => {
    const results = await customersApi.listOrThrow(batchTag);

    for (const customer of results) {
      expect(Object.keys(customer).sort()).toEqual(['address', 'created_at', 'email', 'id', 'mobile', 'name']);
      expect(customer).toEqual({
        id: expect.any(Number),
        name: expect.any(String),
        mobile: expect.any(String),
        email: expect.any(String),
        address: expect.any(String),
        created_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/),
      });
    }
  });

  test('searching one member\'s mobile returns only that member', async ({ customersApi }) => {
    const [, middle] = batch;

    const results = await customersApi.listOrThrow(middle.mobile);

    expect(results).toEqual([middle]);
  });
});
