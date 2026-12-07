/** Shapes of the Sri Balaji Finance API requests and responses. */

export interface LoginResponse {
  access_token: string;
  token_type: string;
  username: string;
  role: string;
}

// A `type` (not `interface`) so it can be passed straight to expect(...).toMatchObject().
export type CustomerPayload = {
  name: string;
  mobile: string;
  email?: string | null;
  address?: string | null;
};

export interface Customer {
  id: number;
  name: string;
  mobile: string;
  email: string | null;
  address: string | null;
  created_at: string | null;
}

/** FastAPI returns a string for business errors and a list for validation (422) errors. */
export interface ValidationIssue {
  loc: (string | number)[];
  msg: string;
  type: string;
}

export interface ApiError {
  detail: string | ValidationIssue[];
}
