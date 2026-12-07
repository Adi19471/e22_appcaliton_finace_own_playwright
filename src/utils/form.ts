import type { Locator } from '@playwright/test';

/** True when the browser's built-in validation (required, type="email", …) accepts the field. */
export function isFieldValid(field: Locator): Promise<boolean> {
  return field.evaluate((element) => (element as HTMLInputElement).validity.valid);
}
