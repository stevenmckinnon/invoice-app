import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { errorDigest } from "@/lib/error-digest";

describe("errorDigest", () => {
  it("gives a server error's digest, so the page can show it", () => {
    const error = Object.assign(new Error("Hidden"), { digest: "2338571" });
    assert.equal(errorDigest(error), "2338571");
  });

  it("is null for an error without one, and for anything else", () => {
    assert.equal(errorDigest(new Error("Failed to fetch")), null);
    assert.equal(errorDigest({ digest: "2338571" }), null);
    assert.equal(errorDigest(undefined), null);
  });
});
