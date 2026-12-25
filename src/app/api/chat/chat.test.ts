/**
 * What the chat route sends the model when an earlier reply was stopped in
 * the middle of a tool call. The model is a stand-in, so nothing is spent.
 *
 * Needs a database, like authz.test.ts: set `TEST_DATABASE_URL`.
 */
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import assert from "node:assert/strict";
import { after, before, describe, it, mock } from "node:test";

import { needsDatabase } from "@/test-support/database";
import { session, stubSession } from "@/test-support/session";

const model = new MockLanguageModelV4({
  doStream: async () => ({
    stream: simulateReadableStream({
      chunks: [
        { type: "stream-start", warnings: [] },
        { type: "text-start", id: "1" },
        { type: "text-delta", id: "1", delta: "Two pencils." },
        { type: "text-end", id: "1" },
        {
          type: "finish",
          finishReason: { unified: "stop", raw: "stop" },
          usage: {
            inputTokens: {
              total: 1,
              noCache: 1,
              cacheRead: undefined,
              cacheWrite: undefined,
            },
            outputTokens: { total: 1, text: 1, reasoning: undefined },
          },
        },
      ],
    }),
  }),
});

const load = async () => {
  stubSession();
  mock.module("@ai-sdk/anthropic", { exports: { anthropic: () => model } });
  const [{ prisma }, route] = await Promise.all([
    import("@/lib/db"),
    import("@/app/api/chat/route"),
  ]);
  return { prisma, route };
};

describe("a chat after a stopped reply", needsDatabase, () => {
  let mod: Awaited<ReturnType<typeof load>>;

  before(async () => {
    mod = await load();
    const user = await mod.prisma.user.create({
      data: { email: `chat-${Date.now()}@example.test` },
    });
    session.userId = user.id;
  });

  after(async () => {
    if (session.userId) {
      await mod.prisma.user.deleteMany({ where: { id: session.userId } });
      await mod.prisma.rateLimit.deleteMany({
        where: { key: { contains: session.userId } },
      });
    }
    session.userId = null;
    mock.reset();
    await mod.prisma.$disconnect();
  });

  it("still answers when a tool call was left without a result", async () => {
    const res = await mod.route.POST(
      new Request("http://localhost/api/chat", {
        method: "POST",
        body: JSON.stringify({
          messages: [
            {
              id: "1",
              role: "user",
              parts: [{ type: "text", text: "What have I pencilled?" }],
            },
            {
              id: "2",
              role: "assistant",
              parts: [
                { type: "step-start" },
                { type: "text", text: "Let me look." },
                {
                  type: "tool-listPencils",
                  toolCallId: "call-1",
                  state: "input-available",
                  input: {},
                },
              ],
            },
            {
              id: "3",
              role: "user",
              parts: [{ type: "text", text: "Sorry, go on" }],
            },
          ],
        }),
      }),
    );
    assert.equal(res.status, 200);
    const reply = await res.text();
    assert.match(reply, /Two pencils\./);
    assert.doesNotMatch(reply, /"type":"error"/);

    // The text it had written is kept; only the unanswered call goes
    const sent = JSON.stringify(model.doStreamCalls[0].prompt);
    assert.match(sent, /Let me look\./);
    assert.doesNotMatch(sent, /call-1/);
  });
});
