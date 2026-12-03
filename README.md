# RealWorld UI Automation

> **Demo project, demo pipeline.** This repository is a portfolio demo, so its CI is a demo too. To save GitHub Actions minutes it does not run on every push or pull request: it runs on a schedule, on the 1st and 16th of each month (about every 15 days), and on demand from the Actions tab. To use it as a real gate, add `push` and `pull_request` triggers back to the workflow. GitHub pauses scheduled workflows after 60 days without repository activity; re-enable them from the Actions tab.

One end-to-end suite for [cypress-realworld-app](https://github.com/cypress-io/cypress-realworld-app) (a Venmo-style payment app: React, Express, XState), written three times:

| Directory | Stack |
|---|---|
| `cypress-e2e` | Cypress 15 + TypeScript |
| `playwright-e2e` | Playwright 1.6x + TypeScript |
| `selenium-e2e` | Selenium 4 + Java 25 + JUnit 6 + Maven |

The three suites have the same 17 tests with the same titles and assertions, read their accounts from one fixture (`shared/seed-users.json`), and run against the same pinned build of the app, so the differences between them come from the frameworks.

## The tests

| Area | Tests | What is asserted |
|---|---:|---|
| Authentication | 7 | sign in lands on the feed with the user's name and balance; wrong password and unknown user get the same exact error; invalid input shows the field's own error and disables submit (sign-in and sign-up); after sign-out a protected URL redirects to `/signin` and the API rejects the browser's cookies (`/checkAuth` 401); a new account can register and sign in, and gets the onboarding dialog |
| New transaction | 3 | paying a contact shows `-$25.00` against the test's unique description in the personal feed; requesting shows `+$12.00`; the wizard's submit buttons are disabled until amount and description are valid |
| Transaction feeds | 5 | each of the three feeds renders rows; a row opens its detail page; the drawer shows the signed-in username and a formatted balance |
| User settings | 2 | an edited profile is still there after a reload; clearing a required field disables submit |

Each test creates the data it asserts on (a unique description, a unique username) rather than relying on what a previous test left behind. The settings tests are the only ones that edit an account, and they sign in as a seed user no other test reads, so tests do not interfere with each other in any order or concurrency. No suite retries failed tests.

## Running it locally

Requirements: Node 22, Yarn 1 (for the app only), and for Selenium JDK 25, Maven 3.9 and Chrome.

1. Start the app at the commit CI uses, with the fixed seed data:

   ```bash
   git clone https://github.com/cypress-io/cypress-realworld-app.git
   cd cypress-realworld-app
   git checkout 0729f68ac220f7cda4ad09c5693dba11d7c532c6
   yarn install --frozen-lockfile
   yarn db:seed:dev     # NOT `yarn db:seed`, which generates random users
   yarn dev             # UI on :3000, API on :3001
   ```

2. Run a suite from this repository:

   ```bash
   cd playwright-e2e && npm ci && npx playwright install chromium && npx playwright test --project=chromium
   cd cypress-e2e    && npm ci && npm test
   cd selenium-e2e   && mvn test -Dheadless=true
   ```

All three accept another target: `BASE_URL` and `API_URL` (Playwright), `CYPRESS_BASE_URL` and `CYPRESS_apiUrl` (Cypress), `-Dbase.url` and `-Dapi.url` (Selenium). If port 3001 is taken, the app moves its API to another port; start it with `VITE_BACKEND_PORT=<port> yarn dev` and pass the same port to the suite.

## CI

`.github/workflows/ci.yml` runs on the 1st and 16th of each month and on demand. A composite action (`.github/actions/start-app`) checks out the app at the pinned commit, seeds it with `db:seed:dev`, starts it, and polls until both ports answer. Then, in parallel:

- **static-checks**: `tsc --noEmit` on both TypeScript suites
- **cypress**: the Cypress suite, headless
- **playwright**: a matrix over Chromium, Firefox and WebKit (`fail-fast: false`)
- **selenium**: the Selenium suite in headless Chrome

Dependencies install from committed lockfiles (`npm ci`, `yarn --frozen-lockfile`, Maven versions in the pom). Failed jobs upload screenshots, Playwright traces and reports. No secrets are needed. See [docs/ci.md](docs/ci.md).

## How the stacks differ

The full comparison is in [docs/framework-comparison.md](docs/framework-comparison.md). The differences that showed up in this code:

- **Waiting.** Cypress and Playwright retry assertions and re-resolve elements on every command. Selenium does neither, so its page objects carry explicit waits, a verified `fill`, and a click helper that retries idempotent clicks but never a payment submit. That is most of why the Selenium suite is about 50% longer.
- **Sessions.** Cypress caches a UI login with `cy.session()`, Playwright saves `storageState` once in a setup project, and Selenium logs in through the UI before every test that needs a session. Both caches store a UI login on purpose: the app rebuilds its auth state from `localStorage`, which an API-only login never writes ([details](docs/app-under-test.md)).
- **Browsers.** Playwright runs the suite in Chromium, Firefox and WebKit in CI; Cypress and Selenium run in one browser each.

## Limits

- The suites depend on the app's seed data. Bumping the pinned commit means checking `shared/seed-users.json` against the app's `data/database-seed.json`.
- Playwright's `mobile-chrome` project exists in the config but is not run in CI.
- No visual regression, accessibility or performance testing.

## Docs

- [docs/app-under-test.md](docs/app-under-test.md): routes, seed data, and app behaviour the tests depend on
- [docs/architecture.md](docs/architecture.md): page objects, waits and shared fixtures
- [docs/framework-comparison.md](docs/framework-comparison.md): the three stacks compared
- [docs/ci.md](docs/ci.md): how CI starts the app and runs the suites
