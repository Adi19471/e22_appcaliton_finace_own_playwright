import { env } from '../../src/config/env';
import { Tag } from '../../src/config/tags';
import { expect, test } from '../../src/fixtures';
import { decodeJwtPayload, tamperJwtPayload } from '../../src/utils/jwt';

// Ids that cannot exist: if auth were ever broken, these tests still could not touch real data.
const UNKNOWN_ID = 999_999_999;

test.describe('API security: every customer endpoint needs a token', { tag: Tag.REGRESSION }, () => {
  const endpoints = [
    { method: 'GET', path: '/api/customers', withBody: false },
    { method: 'GET', path: `/api/customers/${UNKNOWN_ID}`, withBody: false },
    { method: 'POST', path: '/api/customers', withBody: true },
    { method: 'PUT', path: `/api/customers/${UNKNOWN_ID}`, withBody: true },
    { method: 'DELETE', path: `/api/customers/${UNKNOWN_ID}`, withBody: false },
  ];

  for (const { method, path, withBody } of endpoints) {
    test(`${method} ${path} without a token returns 401`, async ({ apiRequest, testData }) => {
      const response = await apiRequest.fetch(path, { method, data: withBody ? testData.newCustomer() : undefined });

      expect(response.status()).toBe(401);
    });
  }
});

test.describe('API security: bad tokens are rejected', { tag: Tag.REGRESSION }, () => {
  const badHeaders: { title: string; header: (validToken: string) => string }[] = [
    { title: 'a token whose payload was edited (sub=hacker)', header: (t) => `Bearer ${tamperJwtPayload(t, { sub: 'hacker' })}` },
    { title: 'a token whose role was edited (role=superadmin)', header: (t) => `Bearer ${tamperJwtPayload(t, { role: 'superadmin' })}` },
    { title: 'a valid token without the "Bearer" prefix', header: (t) => t },
    {
      title: 'Basic auth instead of a bearer token',
      header: () => `Basic ${Buffer.from(`${env.admin.username}:${env.admin.password}`).toString('base64')}`,
    },
  ];

  for (const { title, header } of badHeaders) {
    test(`rejects ${title} (401)`, async ({ apiRequest, adminToken }) => {
      const response = await apiRequest.get('/api/customers', { headers: { Authorization: header(adminToken) } });

      expect(response.status()).toBe(401);
      expect(await response.json()).toEqual({ detail: 'Invalid or missing authentication token' });
    });
  }
});

test.describe('API security: login token and response', { tag: Tag.REGRESSION }, () => {
  test('the token carries the username, role and a future expiry', async ({ adminToken }) => {
    const claims = decodeJwtPayload(adminToken);

    expect(claims).toMatchObject({ sub: env.admin.username, role: 'admin' });
    expect(claims.exp).toEqual(expect.any(Number));
    expect((claims.exp as number) * 1000).toBeGreaterThan(Date.now());
  });

  test('the login response never contains the password or its hash', async ({ authApi }) => {
    const response = await authApi.login(env.admin.username, env.admin.password);
    const text = await response.text();

    expect(text).not.toContain(env.admin.password);
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(['access_token', 'role', 'token_type', 'username']);
  });
});

test.describe('API security: injection', { tag: Tag.REGRESSION }, () => {
  test('SQL in the search box is treated as plain text', async ({ customersApi }) => {
    const response = await customersApi.list(`' OR 1=1 -- `);

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual([]);
  });

  test('SQL in the login username does not bypass the password check', async ({ authApi }) => {
    const response = await authApi.login(`${env.admin.username}' -- `, 'anything');

    expect(response.status()).toBe(401);
  });
});
