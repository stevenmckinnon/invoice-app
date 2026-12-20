/**
 * The shared route error helper: every API route answers a caller's mistake
 * with one plain sentence naming the field (never Zod's JSON dump, Prisma's
 * text or a JSON parse error) and a fault of ours with a fixed 500 that is
 * logged and reported. `@sentry/nextjs` and `@/lib/db` are replaced so
 * nothing is sent and no database is needed.
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it, mock } from "node:test";
import { z } from "zod";

const captured: unknown[] = [];
const logged: unknown[][] = [];

describe("routeError", () => {
  let mod: typeof import("@/lib/route-error");
  let limits: typeof import("@/lib/input-limits");
  let invoiceInput: typeof import("@/lib/invoice-input");
  let clientInput: typeof import("@/lib/client-input");
  let Prisma: typeof import("@/generated/prisma/client").Prisma;

  before(async () => {
    mock.module("@sentry/nextjs", {
      namedExports: {
        captureException: (err: unknown) => {
          captured.push(err);
        },
        flush: async () => true,
      },
    });
    mock.module("@/lib/db", { namedExports: { prisma: {} } });
    mock.method(console, "error", (...args: unknown[]) => {
      logged.push(args);
    });
    mod = await import("@/lib/route-error");
    limits = await import("@/lib/input-limits");
    invoiceInput = await import("@/lib/invoice-input");
    clientInput = await import("@/lib/client-input");
    ({ Prisma } = await import("@/generated/prisma/client"));
  });

  after(() => mock.reset());

  beforeEach(() => {
    captured.length = 0;
    logged.length = 0;
  });

  const respond = async (err: unknown) => {
    const res = await mod.routeError(err, {
      fallback: "Failed to save client",
    });
    return { status: res.status, body: await res.json() };
  };

  /** The sentence a schema's first problem turns into */
  const sentence = (schema: z.ZodType, input: unknown) => {
    const parsed = schema.safeParse(input);
    assert.ok(!parsed.success, "expected the input to be refused");
    return mod.zodMessage(parsed.error);
  };

  describe("caller mistakes answer 400 with one sentence", () => {
    it("names a missing field", () => {
      assert.equal(
        sentence(z.object({ dayRate: z.number() }), {}),
        "Day rate is required.",
      );
    });

    it("names a field of the wrong type", () => {
      assert.equal(
        sentence(z.object({ quantity: z.number() }), { quantity: "two" }),
        "Quantity must be a number.",
      );
    });

    it("gives text limits in characters", () => {
      assert.equal(
        sentence(z.object({ showName: z.string().max(200) }), {
          showName: "x".repeat(201),
        }),
        "Job name must be 200 characters or fewer.",
      );
    });

    it("says which item of a list is wrong", () => {
      const schema = z.object({
        days: z.array(z.object({ date: limits.isoDate("Date") })),
      });
      assert.equal(
        sentence(schema, {
          days: [{ date: "2026-08-14" }, { date: "2026-02-31" }],
        }),
        "Day 2: date must be a real date, written yyyy-mm-dd.",
      );
    });

    it("lists the choices for an enum", () => {
      assert.equal(
        sentence(z.object({ status: z.enum(["draft", "sent"]) }), {
          status: "lost",
        }),
        "Status must be one of: draft, sent.",
      );
    });

    it("says the body must be an object when it isn't one", () => {
      assert.equal(
        sentence(z.object({ name: z.string() }), null),
        "The request body must be a JSON object.",
      );
    });

    it("answers with the sentence, never Zod's JSON", async () => {
      const parsed = clientInput.clientInputSchema.safeParse({
        name: "Acme",
        dayRate: "£450",
      });
      assert.ok(!parsed.success);

      const res = await respond(parsed.error);

      assert.deepEqual(res, {
        status: 400,
        body: { error: "Day rate must be a number." },
      });
      assert.doesNotMatch(res.body.error, /[[{]/);
      assert.deepEqual(captured, []);
    });

    it("answers 400 'isn't valid JSON' for a body that doesn't parse", async () => {
      for (const body of ["{nope", "", "not json"]) {
        const req = new Request("http://localhost/api/clients", {
          method: "POST",
          body,
        });
        const err = await mod.readJson(req).then(
          () => null,
          (e: unknown) => e,
        );

        assert.deepEqual(await respond(err), {
          status: 400,
          body: { error: "The request body isn't valid JSON." },
        });
      }
      assert.deepEqual(captured, []);
    });

    it("reads a body that does parse", async () => {
      const req = new Request("http://localhost/api/clients", {
        method: "POST",
        body: '{"name":"Acme"}',
      });
      assert.deepEqual(await mod.readJson(req), { name: "Acme" });
    });

    it("keeps a RequestError's own status and message", async () => {
      assert.deepEqual(
        await respond(
          new mod.RequestError("That session has already ended.", 404),
        ),
        { status: 404, body: { error: "That session has already ended." } },
      );
      assert.deepEqual(captured, []);
    });
  });

  describe("faults of ours answer 500 and are reported", () => {
    it("never sends Prisma's text, and logs it by name and code only", async () => {
      const err = new Prisma.PrismaClientKnownRequestError(
        "Invalid `prisma.user.update()` invocation: iban GB00 1234",
        { code: "P2000", clientVersion: "test" },
      );

      const res = await respond(err);

      assert.deepEqual(res, {
        status: 500,
        body: { error: "Failed to save client" },
      });
      assert.deepEqual(captured, [err]);
      assert.equal(logged.length, 1);
      assert.ok(
        !JSON.stringify(logged).includes("GB00"),
        "bank details in the log",
      );
    });

    it("reports a runtime fault", async () => {
      const err = new TypeError("Cannot read properties of undefined");
      assert.deepEqual(await respond(err), {
        status: 500,
        body: { error: "Failed to save client" },
      });
      assert.deepEqual(captured, [err]);
    });
  });

  describe("the invoice schema's sentences", () => {
    const valid = {
      invoiceNumber: "INV-1",
      invoiceDate: "2026-08-14",
      showName: "Job",
      fullName: "Łukasz Dvořák",
      email: "l@example.test",
      addressLine1: "1 Street",
      city: "Town",
      postalCode: "AB1 2CD",
      country: "UK",
      days: [{ date: "2026-08-14", type: "work" }],
      customExpenseEntries: [],
    };

    it("accepts a valid body", () => {
      assert.equal(
        invoiceInput.invoiceBodySchema.safeParse(valid).success,
        true,
      );
    });

    for (const [field, value, expected] of [
      [
        "invoiceDate",
        "2026-02-31",
        "Invoice date must be a real date, written yyyy-mm-dd.",
      ],
      [
        "showName",
        "x".repeat(201),
        "Job name must be 200 characters or fewer.",
      ],
      ["notes", "x".repeat(5001), "Notes must be 5,000 characters or fewer."],
      [
        "invoiceNumber",
        "x".repeat(51),
        "Invoice number must be 50 characters or fewer.",
      ],
      [
        "currency",
        "pounds",
        "Currency must be a three-letter code such as GBP, EUR or USD.",
      ],
      [
        "currency",
        "XYZ",
        "Currency must be a three-letter code such as GBP, EUR or USD.",
      ],
    ] as const) {
      it(`refuses ${field} ${JSON.stringify(value).slice(0, 20)}`, () => {
        assert.equal(
          sentence(invoiceInput.invoiceBodySchema, {
            ...valid,
            [field]: value,
          }),
          expected,
        );
      });
    }

    it("refuses a day on a date that doesn't exist", () => {
      assert.equal(
        sentence(invoiceInput.invoiceBodySchema, {
          ...valid,
          days: [{ date: "2026-02-31", type: "work" }],
        }),
        "Day 1: date must be a real date, written yyyy-mm-dd.",
      );
    });

    it("bounds an expense's price and quantity", () => {
      const expense = {
        id: "1",
        description: "Taxi",
        quantity: 1,
        unitPrice: 10,
        cost: 10,
      };
      assert.equal(
        sentence(invoiceInput.invoiceBodySchema, {
          ...valid,
          customExpenseEntries: [{ ...expense, unitPrice: 1e40 }],
        }),
        "Expense 1: unit price must be 1,000,000 or less.",
      );
      assert.equal(
        sentence(invoiceInput.invoiceBodySchema, {
          ...valid,
          customExpenseEntries: [{ ...expense, quantity: 1e9 }],
        }),
        "Expense 1: quantity must be 10,000 or less.",
      );
    });

    it("bounds a day's overtime", () => {
      assert.equal(
        sentence(invoiceInput.invoiceBodySchema, {
          ...valid,
          days: [{ date: "2026-08-14", type: "work", overtimeHours: 1000 }],
        }),
        "Day 1: overtime hours must be 24 or less.",
      );
    });
  });
});
