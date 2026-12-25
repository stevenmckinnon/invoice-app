import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { mayHaveChangedDiary } from "@/lib/chat-tools";

import type { UIMessage } from "ai";

const reply = (...types: string[]): UIMessage[] => [
  { id: "1", role: "user", parts: [{ type: "text", text: "Hello" }] },
  {
    id: "2",
    role: "assistant",
    parts: types.map((type) => ({ type, state: "output-available" })) as never,
  },
];

describe("mayHaveChangedDiary", () => {
  it("is true after a pencil is made, changed or released", () => {
    for (const tool of ["createPencil", "updatePencil", "releasePencil"]) {
      assert.equal(mayHaveChangedDiary(reply("text", `tool-${tool}`)), true);
    }
  });

  it("is true after a draft, which can confirm a pencil", () => {
    assert.equal(mayHaveChangedDiary(reply("tool-createInvoiceDraft")), true);
  });

  it("is false after a lookup, or a reply with no tools", () => {
    assert.equal(mayHaveChangedDiary(reply("tool-listPencils")), false);
    assert.equal(mayHaveChangedDiary(reply("text")), false);
    assert.equal(mayHaveChangedDiary([]), false);
  });

  it("looks at the latest reply only", () => {
    assert.equal(
      mayHaveChangedDiary([...reply("tool-createPencil"), ...reply("text")]),
      false,
    );
  });
});
