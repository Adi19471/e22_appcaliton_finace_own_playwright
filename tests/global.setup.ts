import type { RowDataPacket } from 'mysql2/promise';
import { env } from '../src/config/env';
import { expect, test as setup } from '../src/fixtures';

// Environment health check. Every other project depends on this one, so if the
// stack is down you get one clear failure instead of dozens of confusing ones.

setup('API is up', async ({ apiRequest }) => {
  const response = await apiRequest.get('/api/health');
  expect(response.ok(), `API not reachable at ${env.apiBaseUrl}. Is the backend running?`).toBeTruthy();
  expect(await response.json()).toMatchObject({ status: 'ok' });
});

setup('database is reachable', async ({ db }) => {
  const rows = await db.query<RowDataPacket>('SELECT 1 AS ok');
  expect(rows[0].ok).toBe(1);
});

setup('admin user can log in', async ({ authApi }) => {
  const response = await authApi.login(env.admin.username, env.admin.password);
  expect(response.status(), 'Admin login failed. Did you run the backend seed.py?').toBe(200);
});
