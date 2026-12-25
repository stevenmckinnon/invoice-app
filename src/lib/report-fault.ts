/**
 * Logs and reports a fault of ours that has been caught. A caught error never
 * reaches `onRequestError` (`src/instrumentation.ts`), so it's sent to Sentry
 * by hand, and flushed, since a serverless function can be frozen as soon as
 * it responds.
 */
import * as Sentry from "@sentry/nextjs";

export const reportFault = async (what: string, err: unknown) => {
  // A Prisma error is logged by name and code only: its message can quote the
  // row, and the row can carry bank details
  const isPrisma = err instanceof Error && err.name.startsWith("PrismaClient");
  const code =
    isPrisma && "code" in err
      ? ` ${String((err as { code: unknown }).code)}`
      : "";
  console.error(what, isPrisma ? `${err.name}${code}` : err);
  Sentry.captureException(err);
  await Sentry.flush(2000);
};
