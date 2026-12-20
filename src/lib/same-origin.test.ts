/**
 * The API's cross-site request guard (A4-07): a cookie-authenticated change
 * must come from Caley's own origin, while the iOS app (bearer, no cookies),
 * better-auth's routes and the MCP connector keep working.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type OriginCheckInput, isAllowedApiOrigin } from "@/lib/same-origin";
import { safeCallbackUrl } from "@/lib/utils";

const base: OriginCheckInput = {
  method: "POST",
  pathname: "/api/clients",
  origin: "https://caley.app",
  authorization: null,
  requestOrigin: "https://caley.app",
  allowedOrigins: ["https://caley.app"],
};

const allowed = (overrides: Partial<OriginCheckInput>) =>
  isAllowedApiOrigin({ ...base, ...overrides });

describe("isAllowedApiOrigin", () => {
  it("lets a same-origin change through", () => {
    assert.equal(allowed({}), true);
    // The Host the browser used (a phone on the LAN in development)
    assert.equal(
      allowed({
        origin: "http://192.168.1.20:3000",
        requestOrigin: "http://localhost:3000",
        allowedOrigins: ["http://localhost:3000", "http://192.168.1.20:3000"],
      }),
      true,
    );
  });

  it("refuses a change from another site, whatever the method", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "delete"]) {
      assert.equal(
        allowed({ method, origin: "https://evil.example" }),
        false,
        method,
      );
    }
  });

  it("refuses a same-site origin that isn't the app (a subdomain)", () => {
    assert.equal(allowed({ origin: "https://preview.caley.app" }), false);
  });

  it('refuses Origin "null" (a sandboxed frame or a file)', () => {
    assert.equal(allowed({ origin: "null" }), false);
  });

  it("lets safe methods through from anywhere", () => {
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      assert.equal(
        allowed({ method, origin: "https://evil.example" }),
        true,
        method,
      );
    }
  });

  it("lets a bearer request through: the iOS app sends no cookies", () => {
    assert.equal(
      allowed({
        origin: "https://evil.example",
        authorization: "Bearer abc.def",
      }),
      true,
    );
    // A bare "Bearer" carries no token, so it doesn't count
    assert.equal(
      allowed({ origin: "https://evil.example", authorization: "Bearer " }),
      false,
    );
  });

  it("leaves better-auth's routes and the MCP endpoint to check themselves", () => {
    assert.equal(
      allowed({
        pathname: "/api/auth/sign-out",
        origin: "https://evil.example",
      }),
      true,
    );
    assert.equal(
      allowed({ pathname: "/api/mcp", origin: "https://evil.example" }),
      true,
    );
    // Not a prefix match: /api/mcpx is an ordinary route
    assert.equal(
      allowed({ pathname: "/api/mcpx", origin: "https://evil.example" }),
      false,
    );
  });

  it("lets a request with no Origin through (curl, native clients)", () => {
    assert.equal(allowed({ origin: null }), true);
  });

  it("matches origins exactly, not by prefix", () => {
    assert.equal(allowed({ origin: "https://caley.app.evil.example" }), false);
    assert.equal(allowed({ origin: "http://caley.app" }), false);
    assert.equal(allowed({ origin: "https://caley.app:8443" }), false);
  });
});

describe("the sign-in callback keeps the query", () => {
  it("keeps a same-site path and its query", () => {
    assert.equal(
      safeCallbackUrl("/invoices/new?hold=abc123"),
      "/invoices/new?hold=abc123",
    );
  });

  it("still refuses anything that isn't a path on this site", () => {
    for (const value of [
      "//evil.example/x",
      "/\\evil.example",
      "https://evil.example",
      "/\tx",
    ]) {
      assert.equal(safeCallbackUrl(value), "/dashboard", value);
    }
  });
});
