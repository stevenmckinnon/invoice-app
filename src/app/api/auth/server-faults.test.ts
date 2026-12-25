/**
 * A fault of ours inside sign-in, sign-up or a password reset reaches Sentry.
 * better-auth catches it and answers 500 itself, so nothing is thrown for the
 * route to report. The database is a closed port; no test database is needed.
 */
process.env.DATABASE_URL = "postgresql://nobody:nothing@127.0.0.1:9/none";

import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it, mock } from "node:test";

const captured: unknown[] = [];

describe("faults inside better-auth", () => {
  let POST: (request: Request) => Promise<Response>;

  const post = (path: string, body: object) =>
    POST(
      new Request(`http://localhost:3000/api/auth${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify(body),
      }),
    );

  before(async () => {
    mock.module("@sentry/nextjs", {
      exports: {
        captureException: (err: unknown) => captured.push(err),
        flush: async () => true,
      },
    });
    mock.method(console, "error", () => {});
    ({ POST } = await import("@/app/api/auth/[...all]/route"));
  });
  beforeEach(() => {
    captured.length = 0;
  });
  after(() => mock.reset());

  const account = {
    email: "someone@example.test",
    password: "test-password-123",
  };
  for (const [path, body] of [
    ["/sign-in/email", account],
    ["/sign-up/email", { ...account, name: "Someone" }],
    ["/request-password-reset", { email: account.email }],
  ] as const) {
    it(`reports one from ${path}, once`, async () => {
      assert.equal((await post(path, body)).status, 500);
      assert.equal(captured.length, 1);
    });
  }

  it("doesn't report a caller's mistake", async () => {
    const res = await post("/sign-in/email", { email: "not an address" });
    assert.ok(res.status >= 400 && res.status < 500, String(res.status));
    assert.equal(captured.length, 0);
  });
});
