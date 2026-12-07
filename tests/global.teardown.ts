import { test as teardown } from '../src/fixtures';
import { TEST_EMAIL_LIKE } from '../src/test-data/customerFactory';

// GLOBAL TEARDOWN: runs once, after every api/db/ui/e2e test has finished (even when some failed).
// It is the counterpart of global.setup.ts and is wired up in playwright.config.ts.

teardown('remove any test customers left behind', async ({ customerRepo }) => {
  // Each test already cleans up its own data through the `testData` fixture. This is the
  // safety net for data leaked by a crashed run, an interrupted worker, or a test that
  // created customers without `testData`.
  const removed = await customerRepo.deleteByEmailLike(TEST_EMAIL_LIKE);

  if (removed > 0) {
    const message = `${removed} test customer(s) were left in the database and have now been removed.`;
    console.warn(`[global teardown] ${message}`);
    teardown.info().annotations.push({ type: 'warning', description: message });
  }
});
