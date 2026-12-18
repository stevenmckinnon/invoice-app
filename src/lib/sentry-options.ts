import type { Breadcrumb, ErrorEvent, EventHint, init } from "@sentry/nextjs";

/** Every Sentry error class from Prisma is named PrismaClient…Error */
const PRISMA_ERROR = /^PrismaClient/;

/**
 * Takes the message off Prisma errors before an event is sent.
 *
 * Prisma's messages quote what it was given: a validation error prints the
 * whole `data` argument, so a failed invoice write would carry the IBAN, the
 * address and the date of birth to Sentry as the error's text. The error's
 * class, its code (P2002, P2022…) and the model stay, which is enough to find
 * it; the full text is still in the server log.
 */
export const withoutPrismaText = (event: ErrorEvent, hint?: EventHint) => {
  const values = event.exception?.values ?? [];
  const original = hint?.originalException as
    | { name?: unknown; code?: unknown; meta?: { modelName?: unknown } }
    | undefined;
  values.forEach((exception, i) => {
    if (!exception.type || !PRISMA_ERROR.test(exception.type)) return;
    // Sentry lists causes first, so the error that was caught is the last
    const isOriginal =
      i === values.length - 1 && original?.name === exception.type;
    const code =
      isOriginal && typeof original?.code === "string" ? original.code : null;
    const model =
      isOriginal && typeof original?.meta?.modelName === "string"
        ? original.meta.modelName
        : null;
    exception.value = [
      code,
      model && `on ${model}`,
      "(message removed: Prisma quotes row data)",
    ]
      .filter(Boolean)
      .join(" ");
  });
  return event;
};

/**
 * Drops console breadcrumbs: they repeat whatever was logged, and the server
 * logs caught errors in full, Prisma text included.
 */
export const withoutConsole = (breadcrumb: Breadcrumb) =>
  breadcrumb.category === "console" ? null : breadcrumb;

/**
 * Options shared by every Sentry runtime (browser, Node, edge).
 *
 * Sentry is inert until NEXT_PUBLIC_SENTRY_DSN is set, and only reports from
 * production builds, so local development and CI never send anything.
 *
 * Privacy: invoices carry IBANs, sort codes and client addresses, so an event
 * is the error and its stack trace and nothing about the request or the
 * person. `dataCollection` turns every category off, because the SDK's
 * defaults turn every one on: request and response bodies, cookies, headers,
 * query strings, IP addresses, what the assistant and the connector were sent
 * and answered, database parameters and local variables. By default it masks
 * only values whose name looks sensitive (`token`, `session`…), which says
 * nothing about an invoice body. Session Replay is
 * deliberately not enabled either; it would capture banking details from the
 * invoice views.
 *
 * `satisfies` is what keeps this honest. Sentry 11 dropped `sendDefaultPii`,
 * the one privacy setting this file had, and an untyped object went on
 * passing it without complaint while the defaults applied. An option the SDK
 * doesn't know is now a type error. `sentry-options.test.ts` sends a real
 * event through these options and reads what would leave;
 * `sentry-defaults.test.ts` is its control.
 */
export const sentryOptions = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled:
    Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN) &&
    process.env.NODE_ENV === "production",
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
    mcp: { inputs: false, outputs: false },
    databaseQueryData: false,
    queues: false,
    stackFrameVariables: false,
  },
  beforeSend: withoutPrismaText,
  beforeBreadcrumb: withoutConsole,
  // Errors are always sent; performance traces are sampled to stay in quota
  tracesSampleRate: 0.1,
} satisfies Parameters<typeof init>[0];
