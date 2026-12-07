import { env } from '../../src/config/env';
import { Tag } from '../../src/config/tags';
import { expect, test } from '../../src/fixtures';

test.describe('Auth API: POST /api/auth/login', { tag: Tag.REGRESSION }, () => {
  test('returns a bearer token for valid admin credentials', { tag: [Tag.SMOKE, Tag.SANITY] }, async ({ authApi }) => {
    const response = await authApi.login(env.admin.username, env.admin.password);

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ token_type: 'bearer', username: env.admin.username, role: 'admin' });
    expect(body.access_token).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/); // header.payload.signature
  });

  test('rejects a wrong password with 401', { tag: Tag.SANITY }, async ({ authApi }) => {
    const response = await authApi.login(env.admin.username, 'wrong-password');

    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ detail: 'Invalid username or password' });
  });

  test('rejects an unknown user with 401', async ({ authApi }) => {
    const response = await authApi.login('no-such-user', 'whatever');

    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ detail: 'Invalid username or password' });
  });

  test('rejects an empty username with 422', async ({ authApi }) => {
    const response = await authApi.login('', env.admin.password);

    expect(response.status()).toBe(422);
  });
});
