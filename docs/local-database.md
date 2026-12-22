# Local development database

Day-to-day work runs against a local postgres container (`compose.yaml`), not the live Neon instance.

```bash
pnpm db:local:up && pnpm db:seed
```

`.env.development` is committed and points `DATABASE_URL` at the container (no secrets — the credentials match `compose.yaml`). Next.js resolves `process.env` → `.env.development.local` → `.env.local` → `.env.development` → `.env`; the Prisma CLI (via `prisma.config.ts`) and `pnpm test` mirror that chain because neither has one of its own. **Keep those three in sync** — if only some read the local files, `pnpm dev` ends up on the local database while `pnpm db:push` rewrites the live one.

Note the two loaders order their files oppositely: dotenv keeps the _first_ value it finds, Node's `--env-file` lets the _last_ file win. The arrays in `prisma.config.ts` and the `test` / `db:seed` scripts are therefore written in opposite orders on purpose.

To work against Neon, set `DATABASE_URL` in your own untracked `.env.local`, which outranks `.env.development`, **together with the real `BETTER_AUTH_SECRET`**: the signing keys stored in a database are encrypted with the secret it was used with, so the throwaway one can't read them. Other secrets come from `.env`. `BETTER_AUTH_SECRET` is the exception: `.env.development` sets a throwaway one, so tests and worktrees need nothing from `.env`.

Reseeding replaces the user, but the Better Auth session cookie cache serves the old one for up to 5 minutes — sign out and back in, or the app looks logged in with no data.

Seed credentials: `dev@caley.test` / `devpassword123`. The seed (`prisma/seed.ts`) builds the user through better-auth so the password hash is one it can verify, computes invoice totals with `calculateInvoiceTotals` so seeded rows can't disagree with what the app renders, and **refuses to run against a non-local host** (override with `SEED_ALLOW_REMOTE=1`). Re-running is safe — the seeded user is deleted first and everything cascades.

It seeds three clients (one with tiered overtime, one without, one with no rates at all) and twelve invoices: seven in the current tax year across every status (one billed in USD, so the dashboard currency picker appears) and five paid ones in the previous year, so year-on-year comparisons have a baseline. One of those is dated 3 April, inside the 1–5 April window that belongs to the year ending. One current-year invoice (INV-2607, "Triplemania 34") is **built from days** and priced through `dayBillingWrites`, so the day strip and calendar editor have something to show; the other eleven are count-based.

**Migrations.** History was squashed into a single `0_init` baseline on 15 Oct 2026. The old history couldn't be replayed from empty: `20250116000000_add_client_model` sorted before the migration that created `Invoice`. A fresh database now builds with `migrate deploy`, and CI proves that on every run (`migrate deploy`, then `migrate diff --exit-code` against the schema). For schema changes, use `pnpm prisma migrate dev --name …` against the local container; it needs a local database built from migrations, so if yours predates the squash, run `pnpm db:local:reset` once.

**Deploys do not run migrations.** `build` only runs `prisma generate`; production (Neon) is migrated by hand with `DATABASE_URL=<neon> pnpm db:migrate`. Prisma selects every scalar column by default, so code that knows about a new column fails with "column does not exist" if it deploys first. Keep migrations additive (nullable columns, columns with defaults, new tables) so the old code runs against the migrated database, and **migrate production before merging**. Check with `prisma migrate status` against production (read-only); it also lists seven pre-squash migrations as "not found locally", which is expected.
