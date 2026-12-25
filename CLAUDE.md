@AGENTS.md

# CLAUDE.md

**Caley** is an invoice app for UK freelancers who bill by the day: Next.js 16 on Vercel with PostgreSQL (Neon), plus a native iOS client over the same API. This file holds what applies to every change. The detail for each area is in `docs/`; read the one for the area you're working in before you change it, and update it in the same PR when you change how that area behaves.

| Working on | Read |
| --- | --- |
| Invoices, clients, billing, statuses, void and corrected invoices | `docs/invoices.md` |
| Pencils and the Diary | `docs/diary.md` |
| The chat assistant (`src/components/ai/`, `src/app/api/chat/`) | `docs/assistant.md` |
| The MCP connector, OAuth, connected apps | `docs/mcp.md` |
| The accountant's CSV and the full data export | `docs/exports.md` |
| Layout, design system, keyboard rules, the PDF | `docs/web-ui.md` |
| Env files, the seed, migrations | `docs/local-database.md` |
| Sign-up guard, rate limits, spend ceiling, Sentry, dependencies, env variables | `docs/production.md` |
| Playwright tests | `docs/e2e.md` |
| The iOS app | `ios/Caley/CLAUDE.md` (loads by itself when you work in `ios/Caley/`) |
| An issue labelled `ready-for-agent` | `docs/agents/factory.md` |

## Commands

```bash
bash scripts/check.sh   # Everything a PR needs except e2e: install, migrate, lint, typecheck, test
pnpm dev                # Dev server on localhost:3000
pnpm test               # Node's test runner via tsx
pnpm test:e2e           # Playwright against a production build, with its own database
pnpm lint               # also lint:fix
pnpm typecheck

pnpm db:local:up        # Start the local postgres container and apply migrations
pnpm db:seed            # Reseed it (dev@caley.test / devpassword123)
pnpm db:local:reset     # Wipe it, migrate and reseed
pnpm prisma migrate dev --name <name>   # Create a migration from schema changes
pnpm prisma generate    # After editing prisma/schema.prisma (dev and build do it too)
```

## Databases and deploys

- **Work against the local container.** `.env.development` points there. `.env` can hold the production (Neon) `DATABASE_URL`, and reading it puts live credentials in the transcript, so leave `.env` and `.env.local` unread.
- **Next.js, `prisma.config.ts` and the `test` / `db:seed` scripts must resolve env files the same way.** If one differs, `pnpm dev` runs on the local database while `pnpm db:push` rewrites the live one. Their arrays are in opposite orders on purpose, because dotenv keeps the first value and `--env-file` the last.
- **`next start` runs in production mode and skips `.env.development`**, so it can reach Neon. Use `pnpm test:e2e` to exercise a production build.
- **Deploys don't run migrations, and merging to `main` deploys.** Prisma selects every column by default, so code that ships before its column exists fails. Keep migrations additive so the old code still runs, and say in the PR that production must be migrated before the merge. A person runs that by hand.

## Rules that hold everywhere

- **Every query is scoped to the user** (`userId: session.user.id`, or the token's `sub` on the connector), because one missed filter shows someone else's bank details. An id that belongs to someone else answers 404.
- **`billDays()` in `src/lib/billing.ts` is the only place days become money.** The editor, the API, the assistant and the connector all go through it. INV-2605 (£3,748.13, a real invoice) is pinned in the tests: if a change moves it, the change is wrong.
- **Pages, PDFs and exports read the stored rows** through `summariseInvoice`, never by billing again, so they can't disagree. Day-based invoices leave `subtotalLabor`, `subtotalPerDiem` and `subtotalTravel` at zero, so don't read those.
- **An invoice's `terms` are a snapshot.** A change to a client's rates never re-prices an existing invoice.
- **Once an invoice leaves draft its billing is locked** and it can't be deleted; a mistake is fixed by a corrected invoice. The rules are in `src/lib/invoice-lifecycle.ts`.
- **Never add amounts in different currencies.** Drafts, void invoices and pencils don't count as money.
- **"This year" is the UK tax year**, 6 April to 5 April.
- **iOS mirrors some web logic.** `day-editor.ts`, `holds.ts`, `year-schedule.ts`, `profile-readiness.ts`, the status rules and the dashboard figures have Swift ports, so change both. After editing `day-editor.ts`, run `UPDATE_FIXTURES=1 pnpm test`, then the `CaleyTests` target. CI doesn't run Swift.
- **A caller's mistake must fail in the Zod schema**, where it becomes a 400. If it reaches the database write it becomes a 500.

## Code that would surprise you

- **Auth is `better-auth`**, not NextAuth. In route handlers: `await requireSession()` from `@/lib/require-session`, inside the `try` that ends in `routeError` (it throws the 401); a handler with no such `try` calls `auth.api.getSession({ headers: await headers() })` from `@/lib/auth`. In client components: `useSession()` from `@/lib/auth-client`. It and its three MCP packages are pinned to one version and move together.
- **The Prisma client is generated into `src/generated/prisma/`.** Import from `@/generated/prisma/client`, and use the singleton in `src/lib/db.ts`.
- **The assistant uses AI SDK v7**, which keeps deprecated v6 names that still typecheck. The current names are in `docs/assistant.md`.
- **`src/components/ai-elements/` is forked.** Re-running the AI Elements installer would overwrite our changes.
- **UI is shadcn on Base UI**, not Radix. Money goes through `Money`, status through `InvoiceStatusBadge`, and colours come from the tokens listed at the top of `globals.css`.

## Finishing a change

Run `scripts/check.sh`, then follow the `verify` skill to try the change in the running app. `REVIEW.md` lists what a reviewer looks for.
