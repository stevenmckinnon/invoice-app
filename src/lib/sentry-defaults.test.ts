/**
 * The control for sentry-options.test.ts: with the SDK's own defaults the
 * same failed request does carry private data, so that test passing means
 * the options removed it, not that the test couldn't see it.
 */
import assert from "node:assert/strict";
import { it } from "node:test";

import { failedWriteEvent, SECRET } from "@/lib/sentry-failed-write";

it("a failed request sends private data with the SDK's defaults", async () => {
  const event = await failedWriteEvent({});
  assert.ok(event, "an event was sent");

  for (const [kind, marker] of Object.entries(SECRET)) {
    assert.ok(event.includes(marker), `expected the ${kind} marker to leave`);
  }
  assert.ok(event.includes('"ip_address"'), "the caller's IP address");
});
