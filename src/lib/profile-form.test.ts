/** What the details form shows when a fresh copy of the profile arrives */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { keepTyped } from "@/lib/profile-form";

describe("keepTyped", () => {
  const base = { city: "Leeds", iban: "", notes: "a" };

  it("takes the fresh copy where nothing was typed", () => {
    const fresh = { city: "York", iban: "GB00", notes: "b" };
    assert.deepEqual(keepTyped({ fresh, base, current: base }), fresh);
  });

  it("keeps what was typed since the form last matched", () => {
    assert.deepEqual(
      keepTyped({
        fresh: { city: "York", iban: "", notes: "a" },
        base,
        current: { ...base, iban: "GB00TYPED" },
      }),
      { city: "York", iban: "GB00TYPED", notes: "a" },
    );
  });

  it("keeps a field that was emptied", () => {
    assert.equal(
      keepTyped({ fresh: base, base, current: { ...base, city: "" } }).city,
      "",
    );
  });
});
