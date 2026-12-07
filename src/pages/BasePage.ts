import type { Page } from '@playwright/test';

/** Common parent for every page object. Each page declares its own route in `path`. */
export abstract class BasePage {
  abstract readonly path: string;

  constructor(protected readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto(this.path);
  }
}
