# What to look for in a review

Caley holds people's bank details and the invoices they get paid from. Review for wrong money, leaked data and broken deploys first.

A finding needs a file and line, and the input or state that makes it go wrong. If you can't say how it fails, leave it out.

## Important

- **Scoping.** A query, route or tool that can read or write another user's rows. Someone else's id must answer 404.
- **Money.** Amounts worked out anywhere but `billDays()`, or read from anything but the stored rows. INV-2605 moving from £3,748.13. Currencies added together. Drafts, void invoices or pencils counted as money.
- **Locked invoices.** A way to change the billing of an invoice that has left draft, delete one, or un-void one.
- **Migrations.** Anything that breaks the code already in production: a dropped or renamed column, a new required column without a default. A schema change whose PR doesn't say to migrate production first.
- **iOS.** A change to logic that Swift mirrors (listed in `CLAUDE.md`) without the matching port. A new value in an API enum that installed builds can't decode.
- **Secrets and personal data** in logs, Sentry events, assistant context or URLs. The assistant must not be sent addresses or bank details.
- **Checks made weaker.** A test deleted, skipped or loosened, or a lint rule turned off, without a reason in the PR.
- **Tests.** A bug fix with no test that fails without it.

## Nits

Style, naming and small simplifications. Report five at most.

## Skip

`pnpm-lock.yaml`, `src/generated/`, `src/components/stageshow/kit/`, and anything lint, typecheck or CI already checks.

On a second review, look only at what changed since the first.
