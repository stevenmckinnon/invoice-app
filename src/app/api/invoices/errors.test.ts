/**
 * What the invoice routes answer when something goes wrong.
 *
 * A fault of ours (the database, a bug) is a 500 with a fixed message, and is
 * reported: the routes used to answer 400 with the error's own text, which
 * blamed the caller and sent Prisma's wording to the browser. A caller's
 * mistake is still a 400 that says why. The rule itself is unit tested in
 * `src/lib/invoice-route-error.test.ts`; this holds each handler to it.
 *
 * Runs the real route handlers against a real better-auth session, so it
 * needs `TEST_DATABASE_URL` (see authz.test.ts). `next/headers` is mocked,
 * and `@sentry/nextjs` so nothing is sent.
 */
import { NextRequest } from "next/server";
import assert from "node:assert/strict";
import { after, afterEach, before, describe, it, mock } from "node:test";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

// Must be set before anything pulls in db.ts, which reads it at module load
if (testDatabaseUrl) process.env.DATABASE_URL = testDatabaseUrl;

/** What the mocked `headers()` hands the route — set per request */
let requestHeaders = new Headers();
const reported: unknown[] = [];

const load = async () => {
  mock.module("next/headers", {
    namedExports: { headers: async () => requestHeaders },
  });
  mock.module("@sentry/nextjs", {
    namedExports: {
      captureException: (err: unknown) => {
        reported.push(err);
      },
      flush: async () => true,
    },
  });
  const [{ prisma }, { auth }, invoicesRoute, invoiceRoute] = await Promise.all(
    [
      import("@/lib/db"),
      import("@/lib/auth"),
      import("@/app/api/invoices/route"),
      import("@/app/api/invoices/[id]/route"),
    ],
  );
  return { prisma, auth, invoicesRoute, invoiceRoute };
};

const params = (id: string) => ({ params: Promise.resolve({ id }) });

// Text no response may ever carry
const FAULT = 'relation "Invoice" does not exist at character 15';

describe(
  "invoice route errors",
  { skip: testDatabaseUrl ? false : "TEST_DATABASE_URL is not set" },
  () => {
    let mod: Awaited<ReturnType<typeof load>>;
    let userId: string;
    let cookie: string;
    let clientId: string;
    let invoiceId: string;

    const invoiceBody = (invoiceNumber: string) => ({
      invoiceNumber,
      invoiceDate: "2026-08-14",
      showName: "Show",
      fullName: "Freelancer",
      email: "freelancer@example.test",
      addressLine1: "1 Street",
      city: "Glasgow",
      postalCode: "G1 1AA",
      country: "United Kingdom",
      iban: "GB00TEST0000000000000",
      swiftBic: "TESTGB2L",
      clientId,
      days: [{ date: "2026-08-14", type: "work" }],
      customExpenseEntries: [],
    });

    const request = (path: string, method: string, body?: string) => {
      requestHeaders = new Headers({ cookie });
      return new NextRequest(`http://localhost/api/invoices${path}`, {
        method,
        body,
      });
    };

    /** Every way into the routes that has a catch, by name */
    const calls: Record<string, (body?: string) => Promise<Response>> = {
      POST: (body = JSON.stringify(invoiceBody(`ERR-${Date.now()}`))) =>
        mod.invoicesRoute.POST(request("", "POST", body)),
      PUT: (body = JSON.stringify(invoiceBody("ERR-PUT"))) =>
        mod.invoiceRoute.PUT(
          request(`/${invoiceId}`, "PUT", body),
          params(invoiceId),
        ),
      DELETE: () =>
        mod.invoiceRoute.DELETE(
          request(`/${invoiceId}`, "DELETE"),
          params(invoiceId),
        ),
      GET: () =>
        mod.invoiceRoute.GET(
          request(`/${invoiceId}`, "GET"),
          params(invoiceId),
        ),
      PATCH: (body = JSON.stringify({ notes: "A note" })) =>
        mod.invoiceRoute.PATCH(
          request(`/${invoiceId}`, "PATCH", body),
          params(invoiceId),
        ),
    };

    /**
     * Makes the handler's first database read fail the way Postgres would.
     * Prisma's model objects are proxies, which `mock.method` can't wrap, so
     * the methods are swapped by hand and put back after each test.
     */
    let repair: (() => void) | undefined;
    const breakDatabase = () => {
      const fail = async () => {
        throw new Error(FAULT);
      };
      const models = mod.prisma as unknown as Record<
        string,
        Record<string, unknown>
      >;
      const reads: [Record<string, unknown>, string][] = [
        [models.client, "findFirst"],
        [models.invoice, "findFirst"],
        [models.invoice, "findUnique"],
      ];
      const originals = reads.map(([model, name]) => model[name]);
      for (const [model, name] of reads) model[name] = fail;
      repair = () => {
        reads.forEach(([model, name], i) => (model[name] = originals[i]));
      };
    };

    before(async () => {
      mod = await load();
      const { headers, response } = await mod.auth.api.signUpEmail({
        body: {
          email: `errors-${Date.now()}@example.test`,
          password: "test-password-123",
          name: "errors",
        },
        returnHeaders: true,
      });
      userId = response.user.id;
      cookie = headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; ");
      const client = await mod.prisma.client.create({
        data: { userId, name: "errors", dayRate: 500 },
      });
      clientId = client.id;
      const created = await calls.POST(
        JSON.stringify(invoiceBody(`ERR-${Date.now()}-A`)),
      );
      assert.equal(created.status, 201);
      invoiceId = (await created.json()).id;
    });

    afterEach(() => {
      repair?.();
      repair = undefined;
      mock.restoreAll();
      reported.length = 0;
    });

    after(async () => {
      mock.reset();
      // Without the id, `where` would match every user in the database
      if (!mod || !userId) return;
      // Invoices and children cascade from the user
      await mod.prisma.user.delete({ where: { id: userId } });
    });

    const fallbacks: Record<string, string> = {
      POST: "Failed to create invoice",
      PUT: "Failed to update invoice",
      DELETE: "Failed to delete invoice",
      GET: "Failed to fetch invoice",
      PATCH: "Failed to update invoice",
    };

    for (const [method, fallback] of Object.entries(fallbacks)) {
      it(`${method} answers 500 for a database fault, without its text, and reports it`, async () => {
        mock.method(console, "error", () => {});
        breakDatabase();

        const res = await calls[method]();
        const text = await res.text();

        assert.equal(res.status, 500);
        assert.deepEqual(JSON.parse(text), { error: fallback });
        assert.ok(!text.includes("Invoice"), text);
        assert.equal(reported.length, 1);
        assert.equal((reported[0] as Error).message, FAULT);
      });
    }

    for (const method of ["POST", "PUT"]) {
      it(`${method} still answers 400 with the reason for input that doesn't validate`, async () => {
        const res = await calls[method](
          JSON.stringify({ ...invoiceBody("ERR-BAD"), showName: "" }),
        );

        assert.equal(res.status, 400);
        // One readable sentence naming the field, not Zod's JSON
        assert.equal((await res.json()).error, "Job name is required.");
        assert.deepEqual(reported, []);
      });

      it(`${method} still answers 400 with the reason for days that can't be billed`, async () => {
        const res = await calls[method](
          JSON.stringify({
            ...invoiceBody("ERR-BAD"),
            days: [
              { date: "2026-08-14", type: "work" },
              { date: "2026-08-14", type: "travel" },
            ],
          }),
        );

        assert.equal(res.status, 400);
        assert.match((await res.json()).error, /2026-08-14/);
        assert.deepEqual(reported, []);
      });

      for (const [field, value] of [
        ["invoiceDate", "not a date"],
        ["dateOfBirth", "not a date"],
      ]) {
        it(`${method} answers 400, not 500, for an unreadable ${field}`, async () => {
          const res = await calls[method](
            JSON.stringify({ ...invoiceBody("ERR-BAD"), [field]: value }),
          );

          assert.equal(res.status, 400);
          assert.match((await res.json()).error, /must be a real date/);
          assert.deepEqual(reported, []);
        });
      }
    }

    for (const method of ["POST", "PUT", "PATCH"]) {
      it(`${method} answers 400, not 500, for a body that isn't JSON`, async () => {
        const res = await calls[method]("{not json");

        assert.equal(res.status, 400);
        assert.deepEqual(await res.json(), {
          error: "The request body isn't valid JSON.",
        });
        assert.deepEqual(reported, []);
      });
    }
  },
);
