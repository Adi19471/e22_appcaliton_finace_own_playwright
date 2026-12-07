import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { LoginResponse } from '../types/api.types';

/** Client for /api/auth endpoints. */
export class AuthApi {
  constructor(private readonly request: APIRequestContext) {}

  login(username: string, password: string): Promise<APIResponse> {
    return this.request.post('/api/auth/login', { data: { username, password } });
  }

  /** Logs in and returns the JWT, failing loudly if the login does not succeed. */
  async getToken(username: string, password: string): Promise<string> {
    const response = await this.login(username, password);
    if (!response.ok()) {
      throw new Error(`Login failed for "${username}": ${response.status()} ${await response.text()}`);
    }
    const body = (await response.json()) as LoginResponse;
    return body.access_token;
  }
}
