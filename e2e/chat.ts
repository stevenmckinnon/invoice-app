import type { Page } from "@playwright/test";

/** One event of the stream the chat route answers with */
type Chunk = { type: string; [field: string]: unknown };

const REPLY = {
  status: 200,
  headers: {
    "content-type": "text/event-stream",
    "x-vercel-ai-ui-message-stream": "v1",
  },
};

/**
 * Stands in for `/api/chat`, which has no model behind it in these tests.
 * `reply` answers with the chunks for one assistant message; it may wait
 * first, to hold a reply open.
 */
export const answerChat = (
  page: Page,
  reply: (requestNumber: number) => Promise<Chunk[]> | Chunk[],
) => {
  let requests = 0;
  return page.route("**/api/chat", async (route) => {
    requests += 1;
    const chunks = await reply(requests);
    const events = [
      { type: "start", messageId: `reply-${requests}` },
      { type: "start-step" },
      ...chunks,
      { type: "finish-step" },
      { type: "finish" },
    ];
    await route
      .fulfill({
        ...REPLY,
        body: `${events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("")}data: [DONE]\n\n`,
      })
      // The page may have gone, or stopped the reply, by now
      .catch(() => {});
  });
};

export const textReply = (text: string): Chunk[] => [
  { type: "text-start", id: "t" },
  { type: "text-delta", id: "t", delta: text },
  { type: "text-end", id: "t" },
];

/** A server tool's call and its answer */
export const toolReply = (toolName: string, output: object): Chunk[] => [
  {
    type: "tool-input-available",
    toolCallId: `call-${toolName}`,
    toolName,
    input: {},
  },
  { type: "tool-output-available", toolCallId: `call-${toolName}`, output },
];
