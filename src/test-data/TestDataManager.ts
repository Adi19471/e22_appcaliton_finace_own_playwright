import type { CustomerRepository } from '../db/CustomerRepository';
import type { CustomerPayload } from '../types/api.types';
import { buildCustomer } from './customerFactory';

/**
 * Hands out test customers and remembers their mobile numbers. After each test the
 * `testData` fixture calls cleanup(), which deletes those rows from MySQL, whether the
 * test created them through the UI, the API or the database.
 */
export class TestDataManager {
  private readonly mobiles = new Set<string>();

  constructor(private readonly customers: CustomerRepository) {}

  newCustomer(overrides: Partial<CustomerPayload> = {}): CustomerPayload {
    const customer = buildCustomer(overrides);
    this.mobiles.add(customer.mobile);
    return customer;
  }

  async cleanup(): Promise<void> {
    await this.customers.deleteByMobiles([...this.mobiles]);
    this.mobiles.clear();
  }
}
