/**
 * Points this process at `TEST_DATABASE_URL`. Import it statically, and
 * anything that loads `@/lib/db` with `await import()`: db.ts reads
 * `DATABASE_URL` when it loads, and static imports of `@/lib` sort first, so
 * one of those would connect to whatever `DATABASE_URL` names instead.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (testDatabaseUrl) process.env.DATABASE_URL = testDatabaseUrl;

/** `describe` options that skip a suite when there is no test database */
export const needsDatabase = {
  skip: testDatabaseUrl ? false : "TEST_DATABASE_URL is not set",
};
