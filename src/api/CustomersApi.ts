import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { Customer, CustomerPayload } from '../types/api.types';

/** Client for /api/customers endpoints. Pass an authenticated request context for normal use. */
export class CustomersApi {
  private readonly basePath = '/api/customers';

  constructor(private readonly request: APIRequestContext) {}

  list(search?: string): Promise<APIResponse> {
    return this.request.get(this.basePath, search ? { params: { search } } : undefined);
  }

  get(id: number): Promise<APIResponse> {
    return this.request.get(`${this.basePath}/${id}`);
  }

  create(payload: CustomerPayload): Promise<APIResponse> {
    return this.request.post(this.basePath, { data: payload });
  }

  update(id: number, payload: CustomerPayload): Promise<APIResponse> {
    return this.request.put(`${this.basePath}/${id}`, { data: payload });
  }

  delete(id: number): Promise<APIResponse> {
    return this.request.delete(`${this.basePath}/${id}`);
  }

  /** Creates a customer for test setup and returns it, failing loudly if the API refuses. */
  async createOrThrow(payload: CustomerPayload): Promise<Customer> {
    const response = await this.create(payload);
    if (response.status() !== 201) {
      throw new Error(`Could not create customer: ${response.status()} ${await response.text()}`);
    }
    return (await response.json()) as Customer;
  }

  async listOrThrow(search?: string): Promise<Customer[]> {
    const response = await this.list(search);
    if (!response.ok()) {
      throw new Error(`Could not list customers: ${response.status()} ${await response.text()}`);
    }
    return (await response.json()) as Customer[];
  }
}
