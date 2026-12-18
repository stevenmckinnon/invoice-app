/**
 * What would leave for Sentry when a request fails, with `sentryOptions`.
 * sentry-defaults.test.ts is the control: the same request with the SDK's
 * defaults, where the private data does leave.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { failedWriteEvent, SECRET } from "@/lib/sentry-failed-write";
import {
  sentryOptions,
  withoutConsole,
  withoutPrismaText,
} from "@/lib/sentry-options";

it("a failed request sends nothing private with sentryOptions", async () => {
  const event = await failedWriteEvent(sentryOptions);
  assert.ok(event, "an event was sent");

  for (const [kind, marker] of Object.entries(SECRET)) {
    assert.ok(!event.includes(marker), `the ${kind} marker left: ${event}`);
  }
  assert.ok(!event.includes('"ip_address"'), "an IP address left");
  // Still enough to find the fault
  assert.ok(event.includes("PrismaClientValidationError"));
  assert.ok(event.includes("message removed"));
});

describe("withoutPrismaText", () => {
  const eventFor = (...errors: Error[]) =>
    ({
      type: undefined,
      exception: {
        values: errors.map((err) => ({ type: err.name, value: err.message })),
      },
    }) as Parameters<typeof withoutPrismaText>[0];

  it("keeps a Prisma error's code and model, and drops its text", () => {
    const err = Object.assign(
      new Error('The provided value "GB00ROWIBAN00000" is too long'),
      {
        name: "PrismaClientKnownRequestError",
        code: "P2000",
        meta: { modelName: "Invoice" },
      },
    );
    const event = withoutPrismaText(eventFor(err), { originalException: err });

    assert.deepEqual(event.exception?.values, [
      {
        type: "PrismaClientKnownRequestError",
        value: "P2000 on Invoice (message removed: Prisma quotes row data)",
      },
    ]);
  });

  it("drops the text of a Prisma error that caused another", () => {
    const cause = Object.assign(new Error("iban: GB00ROWIBAN00000"), {
      name: "PrismaClientValidationError",
    });
    const outer = new Error("Failed to save", { cause });
    const event = withoutPrismaText(eventFor(cause, outer), {
      originalException: outer,
    });

    assert.deepEqual(event.exception?.values, [
      {
        type: "PrismaClientValidationError",
        value: "(message removed: Prisma quotes row data)",
      },
      { type: "Error", value: "Failed to save" },
    ]);
  });

  it("leaves every other error as it is", () => {
    const err = new TypeError("Cannot read properties of undefined");
    const event = withoutPrismaText(eventFor(err), { originalException: err });

    assert.deepEqual(event.exception?.values, [
      { type: "TypeError", value: "Cannot read properties of undefined" },
    ]);
  });
});

describe("withoutConsole", () => {
  it("drops console breadcrumbs and keeps the rest", () => {
    assert.equal(withoutConsole({ category: "console", message: "x" }), null);
    const navigation = { category: "navigation", message: "/invoices" };
    assert.equal(withoutConsole(navigation), navigation);
  });
});
