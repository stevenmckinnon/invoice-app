# End-to-end tests

`pnpm test:e2e` runs Playwright (`e2e/`, `playwright.config.ts`) against a **production build** on port 3100, so it runs beside `pnpm dev`. The first run needs the browser: `pnpm exec playwright install chromium`.

- **Its own database.** Before building, `e2e/prepare-db.ts` creates `caley_e2e` in the local container, applies the migrations and reseeds, so every run starts from the seed and `caley_dev` is never touched. The container must be up (`pnpm db:local:up`).
- **Its own environment.** `e2e/env.ts` sets the database, a throwaway auth secret and blank keys for email, the assistant, Google sign-in and Sentry in the process environment, which outranks every `.env` file. A checkout whose `.env` points at production still tests against the container and sends nothing. Add a variable there, not to a `.env`, if a test needs one.
- **Signed in once.** `e2e/auth.setup.ts` signs in through the real form as the seeded user and saves the session; specs (`e2e/*.spec.ts`) start signed in. Tests run one at a time because they share that user.
- **Find things as a person would**: by role, label and visible text, not by class or test id. A spec that writes data is fine; the next run reseeds.
- **CI** runs it as the `e2e` job beside `check`, and uploads the traces and report when it fails. After a local failure, `pnpm exec playwright show-report e2e/.report`.
