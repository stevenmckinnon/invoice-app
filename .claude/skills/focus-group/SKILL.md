---
name: focus-group
description: Sends personas through a feature of the locally running Caley web app in real browsers, then reports the usability problems they hit, with evidence. Use when asked to run a focus group, or to test a feature or flow with simulated users.
argument-hint: '"<what the user is trying to do>" [persona names]'
disable-model-invocation: true
---

# Focus group

An early check on whether a feature makes sense to someone who hasn't seen the code. It finds where people get stuck. It can't tell you whether anyone wants the feature, so don't report on demand or pricing.

The goal is `$ARGUMENTS`. If there is no goal, ask for one.

## 1. Check the environment

Stop and say why if any of these fail. Run them from the repo root.

- `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/auth/signin` returns 200. If not, start the `dev` server from `.claude/launch.json`.
- `docker ps` shows `caley-dev-db`.
- `.env.local` and `.env.development.local` don't set `DATABASE_URL`. A value there means the app may be on Neon, and personas create and change data. Never print the value.
- `pnpm db:seed` has been run recently, so the seeded account matches what the personas expect.

Personas only ever run against localhost. Don't point this at caley.app.

## 2. Set up the run

```bash
RUN=".claude/focus-group/runs/$(date +%Y-%m-%d-%H%M)"
mkdir -p "$RUN"
ln -sfn "runs/$(basename "$RUN")" .claude/focus-group/latest
```

`scripts/pw` works inside `latest`, so screenshots land in the run folder. `.claude/focus-group/` is gitignored, so nothing in it is committed.

## 3. Pick personas

Use the personas named in the arguments, otherwise all of `personas/`. Write the goal in the words a user would use, with no button names, routes or steps. "Bill Northgate for last week's job" is a goal. "Open /invoices/new and paint three days" gives the answer away.

Don't tell personas how the feature was built or what you suspect is wrong with it.

## 4. Run them

Start one `persona-tester` subagent per persona, in parallel, in the background. Give each one only:

- the contents of its persona file
- the contents of `references/product-context.md`
- the goal
- a session name, which is the persona's file name
- the persona's account, as the persona file describes

Don't paste this file or the code into the prompt. If `persona-tester` isn't available, use a general-purpose subagent with `agents/persona-tester.md` as its instructions, and say in the report that the browser-only guard wasn't enforced.

## 5. Check the evidence

Personas exaggerate and can misread a slow page. Before reporting a finding:

- Open its screenshot. Drop it if the screenshot doesn't show the problem, or doesn't exist.
- Reproduce anything rated `blocker` yourself with `scripts/pw`, using a session of your own. Mark it `reproduced` or `not reproduced`.
- Merge duplicates, keeping the list of personas who hit each one.

You may read the code at this point to name the likely file, but keep what the persona saw separate from your guess at the cause.

## 6. Write the report

Write `report.md` in the run folder:

- **Summary:** one short paragraph on whether each persona reached the goal, and the turns it took.
- **Findings:** most severe first, then by how many personas hit them, each in the format in `references/finding-format.md`.
- **Dropped:** one line each on what you dropped, and why. This is how the skill gets tuned.
- **Not covered:** what this run couldn't show, such as real emails, the iOS app or a real customer's habits.

## 7. Clean up

Close every browser with `scripts/pw -s=<session> close`. Tell the user that `pnpm db:seed` restores the seeded account, and that accounts the personas signed up with stay in the local database until `pnpm db:local:reset`. Don't reseed without asking, because it signs out anyone using the app.

Don't change application code in this skill. Report the findings and let the user choose what to fix.
