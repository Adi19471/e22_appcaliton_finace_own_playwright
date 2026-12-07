# Sri Balaji Finance – Playwright Test Framework

End-to-end test automation for the **Sri Balaji Finance** customer-management app. It covers
all three layers of the application:

| Layer    | Technology                     | URL / location                     | Tested by       |
|----------|--------------------------------|------------------------------------|-----------------|
| UI       | React + Vite                   | http://localhost:5173              | `tests/ui`, `tests/e2e` |
| API      | Python FastAPI (JWT auth)      | http://localhost:8000 (`/docs`)    | `tests/api`     |
| Database | MySQL 8 – `sri_balaji_finance` | localhost:3306                     | `tests/db`      |

```
 Browser (Playwright)        API client (Playwright request)      mysql2
        │                               │                           │
        ▼                               ▼                           ▼
  React UI :5173  ── axios + JWT ──►  FastAPI :8000  ── SQLAlchemy ──►  MySQL :3306
```

---

## 1. One-time setup

### 1a. The application (separate project)

The app lives in its own folder (currently
`C:\Users\infyz\Downloads\Sri-Balaji-Finance-Starter\Sri-Balaji-Finance`); see its README.
In short:

```powershell
# Database (MySQL Workbench or mysql CLI)
#   run database/schema.sql  -> creates sri_balaji_finance with users + customers tables

# Backend
cd <app>\backend
pip install -r requirements.txt      # or create a venv first
copy .env.example .env               # set your MySQL password in DATABASE_URL
python seed.py                       # creates the admin / Admin@12345 user
python -m uvicorn app.main:app --port 8000

# Frontend (new terminal)
cd <app>\frontend
npm install
npm run dev                          # http://localhost:5173
```

### 1b. This test project

```powershell
npm install
npx playwright install chromium
copy .env.example .env               # then fill in DB_PASSWORD and APP_ROOT
```

If `APP_ROOT` in `.env` points at the app folder, `npx playwright test` **starts the backend
and frontend for you** (or reuses them if they are already running).

---

## 2. Test suites: smoke, sanity, regression

Suites are **tags**, not folders, because one test can belong to several suites (the
login test is smoke *and* sanity *and* regression). Tags are defined once in
[src/config/tags.ts](src/config/tags.ts). Whichever suite you run, the 3 health checks in
`global.setup.ts` run first and the cleanup in `global.teardown.ts` runs last.

| Suite | Tag | Tests | Answers the question | When to run | Time |
|-------|-----|------:|----------------------|-------------|------|
| Smoke | `@smoke` | 7 | Is the build up, and do the critical paths work at all? | Every deploy, before any other testing | ~10 s |
| Sanity | `@sanity` | 24 | Does the core function of every module still work? (includes all smoke tests) | After a bug fix or small change, before handing over a build | ~40 s |
| Regression | `@regression` | 89 | Is anything that used to work now broken? (every test) | Before a release, nightly, after big changes | ~1.5–2 min |
| Known issues | `@known-issue` | 3 | Are the confirmed bugs still there? (subset of regression) | Inside regression; on its own when checking a fix | ~10 s |

How the tags are applied:

```ts
test.describe('Customers API: CRUD', { tag: Tag.REGRESSION }, () => {         // every test in the block
  test('POST creates a customer', { tag: [Tag.SMOKE, Tag.SANITY] }, ...);      // + smoke + sanity
  test('PUT updates every field', { tag: Tag.SANITY }, ...);                   // + sanity
  test('GET list returns newest first', ...);                                  // regression only
});
```

**Known-issue tests** describe the *correct* behaviour and call `test.fail()`. While the bug
exists they fail as expected and count as passed (shown with an `x` in the list reporter).
When a developer fixes the bug, the test starts passing, Playwright reports
*"Expected to fail, but passed"*, and you remove `test.fail()` and the `@known-issue` tag.
The bug description is in the test's `annotation` and appears in the HTML report.

**Choosing a tag for a new test:**
- `Tag.REGRESSION` always goes on the top-level `describe`.
- Add `Tag.SANITY` if it is the main happy path or the most important error case of a feature.
- Add `Tag.SMOKE` (with `Tag.SANITY`) only if the app is unusable when it fails. Keep smoke tiny.

---

## 3. Hooks: code that runs before and after tests

Hooks are used at five levels. Each level exists for a reason; pick the narrowest one that fits.

| Level | "Before" | "After" | Where | Used here for |
|-------|----------|---------|-------|---------------|
| **Whole run** | setup project | teardown project | [tests/global.setup.ts](tests/global.setup.ts), [tests/global.teardown.ts](tests/global.teardown.ts), wired in `playwright.config.ts` | Before: API/DB/login health check. After: delete any leaked test customers |
| **Every test, every file** | auto fixture, before `use()` | auto fixture, after `use()` | `failureDiagnostics` in [src/fixtures/index.ts](src/fixtures/index.ts) | After a failure: attach the API health at that moment |
| **Every UI test** | `page` fixture, before `use()` | `page` fixture, after `use()` | `page` in [src/fixtures/index.ts](src/fixtures/index.ts) | Before: sign in, start watching for page crashes and 5xx. After: attach them and fail the test |
| **Once per describe block** | `test.beforeAll` | `test.afterAll` | spec files | Create/delete shared read-only data ([customers.spec.ts](tests/ui/customers.spec.ts) search block, [customers.list.api.spec.ts](tests/api/customers.list.api.spec.ts)) |
| **Each test in a file/block** | `test.beforeEach` | `test.afterEach` | spec files | Open the page under test; check rules every test must respect |

### Execution order

For one test in the UI search block, the order is:

```
setup project (global.setup.ts)                    ← once per run
│
├─ worker fixtures: adminToken, db, sharedCustomersApi   ← once per worker
├─ test.beforeAll   → create the shared customer          ← once per block
│
│   ┌── for each test ─────────────────────────────────────┐
│   │ auto fixture (failureDiagnostics) starts              │
│   │ page fixture: sign in, start error watchers           │
│   │ test.beforeEach → open the Customers page             │
│   │ ▶ TEST BODY                                           │
│   │ test.afterEach  → no error banner may be visible      │
│   │ page fixture: fail on page crash / 5xx                │
│   │ testData: delete this test's customers                │
│   │ auto fixture: on failure, attach API health           │
│   └───────────────────────────────────────────────────────┘
│
├─ test.afterAll    → delete the shared customer
└─ worker fixtures torn down: DB pool closed, API context disposed
│
teardown project (global.teardown.ts)              ← once per run, even after failures
```

### Example: all four describe hooks ([tests/ui/customers.spec.ts](tests/ui/customers.spec.ts))

```ts
test.describe('Customers page: search', () => {
  test.describe.configure({ mode: 'default' });          // one worker, in order → beforeAll runs once
  let target: Customer;

  test.beforeAll(async ({ sharedCustomersApi }) => {      // once, before the first test
    target = await sharedCustomersApi.createOrThrow(buildCustomer());
  });
  test.beforeEach(async ({ customersPage }) => {          // before every test
    await customersPage.goto();
  });
  test.afterEach(async ({ customersPage }) => {           // after every test, passed or failed
    await expect(customersPage.errorMessage).toBeHidden();
  });
  test.afterAll(async ({ sharedCustomersApi }) => {       // once, after the last test
    if (target) await sharedCustomersApi.delete(target.id);
  });

  test('finds a customer by name', async ({ customersPage }) => { ... });
});
```

### Rules for using hooks

- **beforeAll / afterAll can only use worker-scoped fixtures** (`sharedCustomersApi`, `db`,
  `adminToken`, `browser`, `playwright`). `page`, `customersApi` and `testData` are per test, so
  they are not available there. That is why `sharedCustomersApi` exists.
- **With `fullyParallel: true`, beforeAll runs once per worker**, not once per block, because tests
  from the block can land on different workers. Add `test.describe.configure({ mode: 'default' })`
  when the block should share one setup.
- **Share data only between tests that read it.** A test that edits or deletes must create its
  own data (through `testData`), or it will break the tests that run after it.
- **After-hooks always run**, even when the test failed, so cleanup is reliable. Guard against
  setup that never completed (`if (target) ...`).
- **Prefer fixtures for anything reused across files.** A `beforeEach` placed in a shared
  file only applies to that one file; an `auto` fixture applies everywhere and can be typed.
- **Hooks are inherited**: a `beforeEach` at file level also runs for tests inside nested
  `describe` blocks, before the block's own `beforeEach`.

---

## 4. Running tests

| Command                | What it runs                                         |
|------------------------|------------------------------------------------------|
| `npm test`             | Everything (setup → api, db, ui, e2e in parallel)    |
| `npm run test:smoke`   | Smoke suite (`@smoke`)                               |
| `npm run test:sanity`  | Sanity suite (`@sanity`)                             |
| `npm run test:regression` | Regression suite (`@regression`)                  |
| `npm run test:known-issues` | Only the tests that document open bugs         |
| `npm run test:api`     | API tests only                                       |
| `npm run test:db`      | Database tests only                                  |
| `npm run test:ui`      | UI tests only                                        |
| `npm run test:e2e`     | Full business flows                                  |
| `npm run test:headed`  | UI + e2e in a visible browser, one at a time         |
| `npm run test:ui-mode` | Playwright UI mode (watch, time-travel debugging)    |
| `npm run test:debug`   | Step through with the Playwright Inspector           |
| `npm run report`       | Open the last HTML report                            |
| `npm run typecheck`    | TypeScript check of the whole project                |

Run one file or one test: `npx playwright test tests/ui/login.spec.ts` or `npx playwright test -g "duplicate mobile"`.

Combine filters: `npm run test:sanity -- --project=ui` (UI sanity only), or
`npx playwright test --grep @regression --grep-invert @known-issue` (regression without known bugs).

On failure you get a screenshot, a video and a trace in `test-results/`; open a trace with
`npx playwright show-trace <path-to-trace.zip>`.

---

## 5. Folder structure

```
playwright-tests-finance_Balaji/
├── .env.example              # template of every setting; copy to .env (never commit .env)
├── playwright.config.ts      # projects (setup/api/db/ui/e2e), reporters, auto-start of the app
├── tsconfig.json
├── package.json              # npm scripts above
│
├── src/                      # FRAMEWORK CODE – reusable, no test cases here
│   ├── config/
│   │   ├── env.ts            # loads .env, exposes a typed `env` object
│   │   └── tags.ts           # suite tags: @smoke, @sanity, @regression, @known-issue
│   ├── types/
│   │   └── api.types.ts      # request/response shapes (Customer, LoginResponse, …)
│   ├── api/                  # API clients: one class per resource
│   │   ├── AuthApi.ts
│   │   └── CustomersApi.ts
│   ├── db/                   # database layer: connection pool + one repository per table
│   │   ├── DbClient.ts
│   │   ├── CustomerRepository.ts
│   │   └── UserRepository.ts
│   ├── pages/                # Page Object Model: locators + user actions per screen
│   │   ├── BasePage.ts
│   │   ├── LoginPage.ts
│   │   ├── DashboardPage.ts
│   │   ├── CustomersPage.ts
│   │   └── components/
│   │       └── AppShell.ts   # sidebar + top bar shared by signed-in pages
│   ├── test-data/
│   │   ├── customerFactory.ts   # builds unique, valid customers
│   │   └── TestDataManager.ts   # tracks created data and deletes it after each test
│   ├── utils/
│   │   ├── jwt.ts            # decode / tamper JWTs for security tests
│   │   └── form.ts           # browser form-validation helper
│   └── fixtures/
│       └── index.ts          # custom `test` that injects all of the above into tests
│
└── tests/                    # TEST CASES – short, readable, use only fixtures
    ├── global.setup.ts       # runs FIRST: API up, DB reachable, admin can log in
    ├── global.teardown.ts    # runs LAST: deletes any test customers left behind
    ├── api/
    │   ├── auth.api.spec.ts                # login
    │   ├── customers.api.spec.ts           # CRUD, auth, business rules
    │   ├── customers.list.api.spec.ts      # list results on shared data (beforeAll/afterAll)
    │   ├── customers.validation.api.spec.ts# boundary values, search, input handling
    │   └── security.api.spec.ts            # tokens, protected endpoints, injection
    ├── db/
    │   ├── customers.db.spec.ts            # API ↔ MySQL persistence, constraints, hashing
    │   └── data-integrity.db.spec.ts       # Unicode, timestamps, no partial writes
    ├── ui/
    │   ├── login.spec.ts                   # sign in/out, route protection
    │   ├── dashboard.spec.ts               # cards, navigation
    │   ├── customers.spec.ts               # add/edit/delete/search
    │   ├── customer-form.spec.ts           # form validation, pre-fill, XSS
    │   └── session.spec.ts                 # reload, new tab, expired token
    └── e2e/
        └── customer-lifecycle.e2e.spec.ts  # full flow across UI → API → DB
```

Folders group tests by **layer** (api/db/ui/e2e); tags group them by **suite**
(smoke/sanity/regression). The two are independent, so `npm run test:sanity -- --project=api`
works.

### Design rules

- **Tests never contain raw selectors, URLs or SQL.** Those live in `src/pages`, `src/api` and
  `src/db`. When the UI changes you fix one page object, not 20 tests.
- **Import `test` and `expect` from `src/fixtures`**, not from `@playwright/test`, so every
  fixture (`customersPage`, `customersApi`, `customerRepo`, `testData`, …) is available.
- **Every test creates its own data** with `testData.newCustomer()` and never depends on
  another test or on rows already in the database. That is what makes `fullyParallel` safe.
- **Cleanup is automatic.** `testData` deletes every customer it handed out after the test,
  even when the test fails.
- **Set up through the API, verify through the UI.** UI tests create their preconditions with
  `customersApi` (fast and reliable) and only drive the browser for the behaviour under test.
- **Prefer user-facing locators**: `getByRole`, `getByLabel`, `getByText`. Use `exact: true`
  when one label is contained in another (e.g. "Address" vs "Email address").
- **Signed-in UI tests** use `test.use({ loggedIn: true })`. The app stores its JWT in
  `sessionStorage`, which Playwright's `storageState` does not save, so the fixture puts the
  token in `sessionStorage` before the page loads instead of typing it into the login form.

---

## 6. Workflow for adding a test

1. **Understand the feature**: try it manually in the app and check the endpoint in
   http://localhost:8000/docs.
2. **Plan the test cases**: happy path, validation errors, permissions, edge cases.
3. **Add or extend building blocks** in `src/`: new locators/actions in a page object, a new method
   in an API client, a query in a repository. Register any new class in `src/fixtures/index.ts`.
4. **Write the test** in the right folder (`api`, `db`, `ui` or `e2e`) following
   *Arrange → Act → Assert*, and tag it (see *Choosing a tag* in section 2).
   If you find a bug, write the test for the correct behaviour, add `test.fail()`, the
   `Tag.KNOWN_ISSUE` tag and an `annotation` describing the bug, and report it to the developers.
5. **Run it locally**: run it repeatedly to catch flakiness, e.g.
   `npx playwright test <file> --repeat-each=5 --retries=0`.
6. **Type-check** with `npm run typecheck`, then commit on a feature branch and open a pull request.
7. **CI** (`.github/workflows/playwright.yml`) runs the suite on every push/PR and uploads the
   HTML report as an artifact.

---

## 7. Test inventory (89 tests + 3 setup checks + 1 teardown)

| Layer | File | Tests | Smoke | Sanity | Covers |
|-------|------|------:|------:|-------:|--------|
| setup | `global.setup.ts` | 3 | – | – | API health, DB connection, admin login (runs before every suite) |
| teardown | `global.teardown.ts` | 1 | – | – | deletes leaked test customers, warns if it found any (runs after every suite) |
| api | `auth.api.spec.ts` | 4 | 1 | 2 | valid login + JWT, wrong password, unknown user, empty username |
| api | `customers.api.spec.ts` | 14 | 1 | 7 | 401 without/with bad token, full CRUD, newest-first, search, 409 duplicate mobile, 404 unknown id, 422 validation |
| api | `customers.list.api.spec.ts` | 4 | – | – | on a shared batch created in `beforeAll`: exact search results, newest-first order, response schema, single-mobile search |
| api | `customers.validation.api.spec.ts` | 15 | – | – | boundary values (name 2/120/121, mobile 9/20/21, address 255/256), optional fields, missing field, case-insensitive and partial search, client-sent id ignored, **2 known issues** |
| api | `security.api.spec.ts` | 13 | – | – | all 5 endpoints need a token, tampered JWT (sub/role), missing "Bearer", Basic auth, token claims, no password in response, SQL injection in search and login |
| db | `customers.db.spec.ts` | 6 | 1 | 4 | API writes reach MySQL, DB inserts visible in API, update/delete persisted, UNIQUE mobile, password stored as salted PBKDF2 hash |
| db | `data-integrity.db.spec.ts` | 6 | – | – | Telugu + emoji round-trip, timestamps set by DB, updated_at refreshes, failed requests write nothing, delete is isolated |
| ui | `login.spec.ts` | 6 | 1 | 3 | sign in, wrong password, unknown user, logout, route protection |
| ui | `dashboard.spec.ts` | 3 | 1 | 2 | greeting + stat cards, Manage customers link, sidebar navigation |
| ui | `customers.spec.ts` | 9 | 1 | 5 | add, edit, delete (confirm/cancel), cancel form, duplicate mobile error, search, empty state + Clear |
| ui | `customer-form.spec.ts` | 5 | – | – | required fields, browser email validation, edit pre-fill, form reset, XSS-safe rendering |
| ui | `session.spec.ts` | 3 | – | – | session survives reload, new tab is signed out, **1 known issue** |
| e2e | `customer-lifecycle.e2e.spec.ts` | 1 | 1 | 1 | log in → create → verify DB + API → edit → verify → delete → verify gone |
| | **Total** | **89** | **7** | **24** | all 89 are `@regression` |

## 8. App defects found by the suite

| # | Defect | Severity | Test |
|---|--------|----------|------|
| 1 | API accepts letters as a mobile number (`"mobile-1a2b3c4d"` → 201). Only digits should be allowed. | Medium | `customers.validation.api.spec.ts` › rejects a mobile number that contains letters |
| 2 | API accepts a name made only of spaces (`"   "` → 201), so blank names are saved. | Medium | `customers.validation.api.spec.ts` › rejects a name made only of spaces |
| 3 | An expired or invalid token does not send the user back to the login page; pages just show an error. After 60 minutes every user hits this. | Medium | `session.spec.ts` › an invalid or expired token sends the user back to the login page |
| 4 | Customers page: the initial "load all customers" request is not cancelled, so a search submitted before it returns can be overwritten by the late response (more likely in dev because React StrictMode sends it twice). Fix in `Customers.jsx` by ignoring stale responses or using an `AbortController`. | Low | Worked around in `CustomersPage.goto()`, which waits for the page's own list requests to finish (not `networkidle`, which hangs on third-party font requests) |

Defects 1–3 are `@known-issue` tests: when one is fixed, its test reports *"Expected to fail,
but passed"*. Remove `test.fail()` and the `@known-issue` tag, and it becomes a normal regression test.
