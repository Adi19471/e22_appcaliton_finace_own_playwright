import { randomInt, randomUUID } from 'node:crypto';
import type { CustomerPayload } from '../types/api.types';

/** Every generated customer's email looks like pw.auto.<tag>@example.com. That marks it as test data. */
const TEST_EMAIL_PREFIX = 'pw.auto.';
const TEST_EMAIL_DOMAIN = 'example.com';

/** SQL LIKE pattern matching only generated test customers (used by the global teardown). */
export const TEST_EMAIL_LIKE = `${TEST_EMAIL_PREFIX}%@${TEST_EMAIL_DOMAIN}`;

/** Short random tag so every test gets its own data and parallel workers never collide. */
export function uniqueTag(): string {
  return randomUUID().slice(0, 8);
}

/** 10-digit mobile starting with 9 (mobile is UNIQUE in the database). */
export function uniqueMobile(): string {
  return `9${randomInt(100_000_000, 1_000_000_000)}`;
}

/** Builds a valid customer. Every test customer's name starts with "PW Auto" so it is easy to spot. */
export function buildCustomer(overrides: Partial<CustomerPayload> = {}): CustomerPayload {
  const tag = uniqueTag();
  return {
    name: `PW Auto ${tag}`,
    mobile: uniqueMobile(),
    email: `${TEST_EMAIL_PREFIX}${tag}@${TEST_EMAIL_DOMAIN}`,
    address: 'Hyderabad, Telangana',
    ...overrides,
  };
}
