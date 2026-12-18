/**
 * Builds the end-to-end database from nothing: creates `caley_e2e` in the
 * local container if it isn't there, applies the migrations and reseeds.
 * Run by `pnpm e2e:db`, which the Playwright web server runs before it builds.
 *
 * The seed deletes its user first, so every run starts from the same data
 * and nothing a test wrote last time is left behind. `caley_dev` is never
 * touched.
 */
import { execSync } from "node:child_process";
import { Client } from "pg";

import { E2E_DATABASE, E2E_MAINTENANCE_URL, e2eEnv } from "./env";

const main = async () => {
  const client = new Client({ connectionString: E2E_MAINTENANCE_URL });
  try {
    await client.connect();
  } catch (err) {
    throw new Error(
      "Can't reach the local postgres container on port 55432. Start it with `pnpm db:local:up`.",
      { cause: err },
    );
  }
  try {
    const { rowCount } = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [E2E_DATABASE],
    );
    if (!rowCount) await client.query(`CREATE DATABASE "${E2E_DATABASE}"`);
  } finally {
    await client.end();
  }

  const run = (command: string) =>
    execSync(command, { stdio: "inherit", env: { ...process.env, ...e2eEnv } });
  run("pnpm prisma migrate deploy");
  run("pnpm db:seed");
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
