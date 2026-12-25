/**
 * Every route that needs a session answers 401 without one, in the shape the
 * web and iOS apps read, before it looks at the request.
 */
import { NextRequest } from "next/server";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { before, describe, it, mock } from "node:test";

type Handler = (
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) => Promise<Response>;

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type Method = (typeof METHODS)[number];

/** Routes with no session of their own, and what lets a caller in instead */
const NOT_BY_SESSION: Record<string, string> = {
  "auth/[...all]": "signs people in",
  mcp: "an OAuth access token",
};

/** These two answer 401 as plain text */
const PLAIN_TEXT = new Set(["GET profile/photo", "POST chat"]);

const API = join(process.cwd(), "src/app/api");
const routes = readdirSync(API, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith("route.ts"))
  .map((file) => file.slice(0, -"/route.ts".length))
  .filter((route) => !(route in NOT_BY_SESSION))
  .sort();

describe("signed out", () => {
  before(() => {
    mock.module("next/headers", {
      namedExports: { headers: async () => new Headers() },
    });
  });

  for (const route of routes) {
    it(`/api/${route} answers 401`, async () => {
      const handlers = (await import(join(API, route, "route.ts"))) as Partial<
        Record<Method, Handler>
      >;
      const methods = METHODS.filter((method) => handlers[method]);
      assert.ok(methods.length > 0, "the route exports no handler");
      for (const method of methods) {
        const res = await handlers[method]!(
          new NextRequest(`http://localhost/api/${route}`, {
            method,
            // Not valid JSON, so reading it first would answer 400
            body: method === "GET" ? undefined : "{",
          }),
          { params: Promise.resolve({ id: "someone-elses" }) },
        );
        const name = `${method} ${route}`;
        assert.equal(res.status, 401, name);
        if (PLAIN_TEXT.has(name)) assert.equal(await res.text(), "Unauthorized");
        else assert.deepEqual(await res.json(), { error: "Unauthorized" }, name);
      }
    });
  }
});
