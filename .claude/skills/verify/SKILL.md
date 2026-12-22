---
name: verify
description: Checks a finished change to Caley by running it, not just its tests. Use before opening a pull request or saying a change works.
---

# Verify a change

Show that the change does what was asked in the running app, using test data only.

## 1. Run the checks

`bash scripts/check.sh` from the repo root or a worktree. It uses the local container whatever your env files say. If it says there's no database and you can't start Docker, report that the database tests haven't run.

If the change touches a page, a route or anything a spec in `e2e/` covers, run `pnpm test:e2e` too. The first run needs `pnpm exec playwright install chromium`.

## 2. Try the change itself

- **A page or component:** `pnpm db:seed` if the seeded data is missing, start `pnpm dev`, and sign in as `dev@caley.test` / `devpassword123`. Go through the flow, then look at it at 375px wide and in dark mode. Take a screenshot of each.
- **An API route or tool:** call it and show the status and body.
- **A billing change:** give the days you used and the total, worked out by hand beside what the app shows.
- **iOS:** build and run `CaleyTests` with the command in `ios/Caley/CLAUDE.md`, then look at the screen in the simulator.

Reseeding signs out anyone using the local app, so ask first if someone is.

## 3. Try something that should fail

Pick the case most likely to be wrong: another user's id, a sent invoice, an empty or very long value, a date in 1 to 5 April. Show that it's refused or handled.

## 4. Report

Say what you ran and what happened, with the output or screenshot. List what you couldn't check and how a person can. A check you skipped is "not checked", never "passed".

Don't send email, message the assistant (it costs money) or point anything at caley.app or Neon to verify a change.
