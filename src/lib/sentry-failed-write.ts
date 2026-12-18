/**
 * Test support: one failed invoice write, as the event Sentry would receive.
 *
 * A real request goes to a real HTTP server with the real SDK; only the
 * transport is swapped, so the envelope stays in memory. Nothing reaches the
 * network: the DSN is a placeholder. The SDK can be started once per process,
 * so each test file that uses this gets one set of options.
 */
import * as Sentry from "@sentry/nextjs";
import { createServer } from "node:http";

import type { AddressInfo } from "node:net";

/**
 * Each stands for one kind of private data a request or a row can carry.
 * The cookie and the query parameter have plain names on purpose: the SDK
 * masks values under names like `token` or `session` by itself, and that
 * name list is not what these tests are about.
 */
export const SECRET = {
  body: "GB00BODYIBAN0000",
  row: "GB00ROWIBAN00000",
  cookie: "cookie-marker-7f3a",
  header: "header-marker-9c1d",
  query: "query-marker-2b8e",
  logged: "logged-marker-5d4f",
};

/** What Prisma throws when a write is refused: its message quotes the data */
class PrismaClientValidationError extends Error {
  name = "PrismaClientValidationError";
}

export const failedWriteEvent = async (
  options: Parameters<typeof Sentry.init>[0],
) => {
  const sent: string[] = [];
  // The SDK must be running before the server takes a request
  Sentry.init({
    ...options,
    dsn: "https://public@sentry.invalid/1",
    enabled: true,
    tracesSampleRate: 0,
    transport: (
      transportOptions: Parameters<typeof Sentry.createTransport>[0],
    ) =>
      Sentry.createTransport(transportOptions, async (request) => {
        sent.push(
          typeof request.body === "string"
            ? request.body
            : Buffer.from(request.body).toString("utf8"),
        );
        return { statusCode: 200 };
      }),
  });

  const server = createServer(async (req, res) => {
    // Awaited, as in a route handler, so the request's scope is kept; read
    // with "data" listeners, which is where the SDK copies a body from
    await new Promise((resolve) => req.on("data", () => {}).on("end", resolve));
    console.error("Failed to create invoice", SECRET.logged);
    Sentry.captureException(
      new PrismaClientValidationError(
        `Invalid \`prisma.invoice.create()\` invocation: iban: "${SECRET.row}"`,
      ),
    );
    res.end("{}");
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;

  try {
    await fetch(
      `http://127.0.0.1:${port}/api/invoices?client=${SECRET.query}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `last-client=${SECRET.cookie}`,
          "x-device-name": SECRET.header,
        },
        body: JSON.stringify({ iban: SECRET.body }),
      },
    );
    await Sentry.flush(2000);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await Sentry.close();
  }
  return sent.find((envelope) => envelope.includes('"type":"event"'));
};
