import { Tag } from '../../src/config/tags';
import { expect, test } from '../../src/fixtures';
import { uniqueMobile, uniqueTag } from '../../src/test-data/customerFactory';
import type { Customer, CustomerPayload, ValidationIssue } from '../../src/types/api.types';

// Boundary-value analysis on the limits in the backend schema:
// name 2–120, mobile 10–20, address up to 255, email optional.

test.describe('Customers API: field boundaries', { tag: Tag.REGRESSION }, () => {
  const accepted: { title: string; override: () => Partial<CustomerPayload> }[] = [
    { title: 'a 2-character name (minimum)', override: () => ({ name: 'PW' }) },
    { title: 'a 120-character name (maximum)', override: () => ({ name: 'P'.repeat(120) }) },
    { title: 'a 20-character mobile (maximum)', override: () => ({ mobile: `${uniqueMobile()}0123456789` }) },
    { title: 'a 255-character address (maximum)', override: () => ({ address: 'A'.repeat(255) }) },
    { title: 'no email and no address (optional fields)', override: () => ({ email: null, address: null }) },
  ];

  for (const { title, override } of accepted) {
    test(`accepts ${title} (201)`, async ({ customersApi, testData }) => {
      const payload = testData.newCustomer(override());

      const response = await customersApi.create(payload);

      expect(response.status()).toBe(201);
      expect(await response.json()).toMatchObject(payload);
    });
  }

  const rejected: { title: string; override: () => Partial<CustomerPayload>; field: string }[] = [
    { title: 'a 121-character name', override: () => ({ name: 'P'.repeat(121) }), field: 'name' },
    { title: 'a 9-character mobile', override: () => ({ mobile: '912345678' }), field: 'mobile' },
    { title: 'a 21-character mobile', override: () => ({ mobile: `${uniqueMobile()}01234567890` }), field: 'mobile' },
    { title: 'a 256-character address', override: () => ({ address: 'A'.repeat(256) }), field: 'address' },
  ];

  for (const { title, override, field } of rejected) {
    test(`rejects ${title} (422)`, async ({ customersApi, testData }) => {
      const response = await customersApi.create(testData.newCustomer(override()));

      expect(response.status()).toBe(422);
      const { detail } = (await response.json()) as { detail: ValidationIssue[] };
      expect(detail.map((issue) => issue.loc.at(-1))).toContain(field);
    });
  }

  test('rejects a request with no name at all (422)', async ({ customersApi }) => {
    const response = await customersApi.create({ mobile: uniqueMobile() } as CustomerPayload);

    expect(response.status()).toBe(422);
    const { detail } = (await response.json()) as { detail: ValidationIssue[] };
    expect(detail).toContainEqual(expect.objectContaining({ type: 'missing', loc: ['body', 'name'] }));
  });
});

test.describe('Customers API: search behaviour', { tag: Tag.REGRESSION }, () => {
  test('ignores upper and lower case', async ({ customersApi, testData }) => {
    const target = await customersApi.createOrThrow(testData.newCustomer());

    const results = await customersApi.listOrThrow(target.name.toUpperCase());

    expect(results.map((c) => c.id)).toContain(target.id);
  });

  test('matches part of the name, mobile or email', async ({ customersApi, testData }) => {
    const target = await customersApi.createOrThrow(testData.newCustomer());
    const tag = target.name.split(' ').at(-1)!;

    for (const term of [tag, target.mobile.slice(-6), target.email!.split('@')[0]]) {
      const results = await customersApi.listOrThrow(term);
      expect(results.map((c) => c.id), `search "${term}"`).toContain(target.id);
    }
  });
});

test.describe('Customers API: input handling', { tag: Tag.REGRESSION }, () => {
  test('ignores an id sent by the client', async ({ customersApi, testData }) => {
    const payload = { ...testData.newCustomer(), id: 1 };

    const response = await customersApi.create(payload);

    expect(response.status()).toBe(201);
    const body = (await response.json()) as Customer;
    expect(body.id).not.toBe(1);
    expect(body.name).toBe(payload.name);
  });

  test(
    'rejects a mobile number that contains letters',
    {
      tag: Tag.KNOWN_ISSUE,
      annotation: { type: 'issue', description: 'BUG: the API accepts any 10–20 characters as a mobile number, e.g. "mobile-1a2b3c4d". Only digits should be allowed.' },
    },
    async ({ customersApi, testData }) => {
      test.fail();
      const response = await customersApi.create(testData.newCustomer({ mobile: `mobile-${uniqueTag()}` }));

      expect(response.status()).toBe(422);
    },
  );

  test(
    'rejects a name made only of spaces',
    {
      tag: Tag.KNOWN_ISSUE,
      annotation: { type: 'issue', description: 'BUG: a name of "   " passes the 2-character minimum, so blank names are saved.' },
    },
    async ({ customersApi, testData }) => {
      test.fail();
      const response = await customersApi.create(testData.newCustomer({ name: '   ' }));

      expect(response.status()).toBe(422);
    },
  );
});
