/**
 * The environment every end-to-end process runs in: the database prep, the
 * build and the server.
 *
 * Everything is set here, in the process environment, because that outranks
 * every `.env` file for Next.js, Prisma and Node alike. A checkout whose
 * `.env` holds production values therefore still runs these tests against
 * the local container, with nothing that could send an email, call a model
 * or report to Sentry.
 */
export const E2E_PORT = 3100;
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;

/** A database of its own in the local container, beside `caley_dev` */
export const E2E_DATABASE = "caley_e2e";
const SERVER = "postgresql://caley:caley@localhost:55432";
export const E2E_DATABASE_URL = `${SERVER}/${E2E_DATABASE}`;
/** Where `CREATE DATABASE` is run from */
export const E2E_MAINTENANCE_URL = `${SERVER}/postgres`;

/** Where the signed-in session is kept between the setup project and the tests */
export const STORAGE_STATE = "e2e/.auth/user.json";

/** The user `prisma/seed.ts` creates */
export const SEED_USER = {
  email: "dev@caley.test",
  password: "devpassword123",
};

export const e2eEnv: Record<string, string> = {
  DATABASE_URL: E2E_DATABASE_URL,
  BETTER_AUTH_URL: E2E_BASE_URL,
  // Only ever signs sessions in the throwaway database
  BETTER_AUTH_SECRET: "e2e-only-secret-never-used-anywhere-else",
  // Blank on purpose: these switch off email, the assistant, Google sign-in,
  // error reporting and the source map upload
  RESEND_API_KEY: "",
  ANTHROPIC_API_KEY: "",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  NEXT_PUBLIC_SENTRY_DSN: "",
  SENTRY_AUTH_TOKEN: "",
};
