import type { UIMessage } from "ai";

/**
 * The tools that write to the Diary. A draft counts too: made from a pencil,
 * it confirms it. `listPencils` only looks.
 */
const DIARY_TOOL_PARTS = new Set([
  "tool-createPencil",
  "tool-updatePencil",
  "tool-releasePencil",
  "tool-createInvoiceDraft",
]);

/**
 * Whether the latest reply may have changed the Diary. Any call counts, even
 * one with no answer: stopping the reply doesn't undo what the server did.
 */
export const mayHaveChangedDiary = (messages: UIMessage[]) => {
  const last = messages.at(-1);
  return (
    last?.role === "assistant" &&
    last.parts.some((part) => DIARY_TOOL_PARTS.has(part.type))
  );
};
