/**
 * Test-suite tags. One test can belong to several suites, so suites are tags, not folders.
 *
 *  @smoke       Build check: is the app up and are the critical paths alive?
 *               Run on every deploy, before anything else. A few minutes at most.
 *  @sanity      The core function of every module works. Run after a bug fix or a
 *               small change, before handing the build over. Includes all smoke tests.
 *  @regression  The full suite: nothing that used to work is broken. Run before a
 *               release and nightly. Every test carries this tag.
 *  @known-issue Documents a confirmed app defect. These tests use test.fail(), so they
 *               "pass" while the bug exists and fail once it is fixed, which tells you
 *               to remove test.fail().
 */
export const Tag = {
  SMOKE: '@smoke',
  SANITY: '@sanity',
  REGRESSION: '@regression',
  KNOWN_ISSUE: '@known-issue',
} as const;
