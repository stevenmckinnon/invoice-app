/**
 * The assistant's spend ceiling. The rules are pure and tested first; the
 * guard `/api/chat` runs before calling the model is then tested against
 * Postgres (needs `TEST_DATABASE_URL`, like rate-limit.test.ts), so a user
 * over budget is shown to get the 429 shape without any model involved.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";

import {
  BUDGET_MESSAGES,
  DEFAULT_DAILY_TOKENS_PER_USER,
  DEFAULT_MONTHLY_TOKENS_GLOBAL,
  DEFAULT_MONTHLY_TOKENS_PER_USER,
  budgetDecision,
  budgetKeys,
  budgetRefusal,
  parseBudget,
  parseBudgets,
  tokensUsed,
  utcDayStart,
  utcMonthStart,
} from "@/lib/assistant-budget";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
// Must be set before anything pulls in db.ts, which reads it at module load
if (testDatabaseUrl) process.env.DATABASE_URL = testDatabaseUrl;

const budgets = { dailyPerUser: 100, monthlyPerUser: 1000, monthlyGlobal: 10_000 };

describe("assistant budget rules", () => {
  it("starts the day and the month at midnight UTC", () => {
    const late = new Date("2026-12-31T23:59:59.999Z");
    assert.equal(utcDayStart(late).toISOString(), "2026-12-31T00:00:00.000Z");
    assert.equal(utcMonthStart(late).toISOString(), "2026-12-01T00:00:00.000Z");
    const early = new Date("2027-01-01T00:00:00.000Z");
    assert.equal(utcDayStart(early).toISOString(), "2027-01-01T00:00:00.000Z");
    assert.equal(utcMonthStart(early).toISOString(), "2027-01-01T00:00:00.000Z");
  });

  it("keys the counters per user, with one global counter", () => {
    const a = budgetKeys("user-a");
    const b = budgetKeys("user-b");
    assert.notEqual(a.day, b.day);
    assert.notEqual(a.month, b.month);
    assert.notEqual(a.day, a.month);
    assert.equal(a.global, b.global);
    // Never the request-count limiter's keys
    assert.ok(!a.day.startsWith("chat:"));
  });

  it("lets a request through under every budget", () => {
    assert.deepEqual(
      budgetDecision({ day: 99, month: 999, global: 9999 }, budgets),
      { ok: true },
    );
  });

  it("refuses at the daily budget, then the monthly one", () => {
    assert.deepEqual(
      budgetDecision({ day: 100, month: 100, global: 0 }, budgets),
      { ok: false, kind: "user", scope: "day" },
    );
    assert.deepEqual(
      budgetDecision({ day: 0, month: 1000, global: 0 }, budgets),
      { ok: false, kind: "user", scope: "month" },
    );
  });

  it("pauses everyone at the global ceiling, whatever the user's own count", () => {
    assert.deepEqual(
      budgetDecision({ day: 500, month: 5000, global: 10_000 }, budgets),
      { ok: false, kind: "paused" },
    );
  });

  it("answers 429 for a user's budget and 503 when paused", () => {
    assert.deepEqual(budgetRefusal({ ok: false, kind: "user", scope: "day" }), {
      status: 429,
      body: { error: "assistant_budget", scope: "day", message: BUDGET_MESSAGES.day },
    });
    assert.equal(
      budgetRefusal({ ok: false, kind: "user", scope: "month" }).body.message,
      "You've reached this month's limit for the assistant. It resets on the 1st.",
    );
    assert.deepEqual(budgetRefusal({ ok: false, kind: "paused" }), {
      status: 503,
      body: { error: "assistant_paused", message: BUDGET_MESSAGES.paused },
    });
    for (const message of Object.values(BUDGET_MESSAGES)) {
      assert.ok(!message.includes("—"), "no em-dashes in user-facing messages");
    }
  });

  it("counts input plus output tokens, ignoring missing or bad values", () => {
    assert.equal(tokensUsed({ inputTokens: 1200, outputTokens: 300 }), 1500);
    assert.equal(tokensUsed({ inputTokens: undefined, outputTokens: 40 }), 40);
    assert.equal(tokensUsed({ inputTokens: Number.NaN, outputTokens: -5 }), 0);
    assert.equal(tokensUsed(undefined), 0);
  });

  it("reads budgets from the environment and falls back on bad values", () => {
    assert.deepEqual(parseBudgets({}), {
      dailyPerUser: DEFAULT_DAILY_TOKENS_PER_USER,
      monthlyPerUser: DEFAULT_MONTHLY_TOKENS_PER_USER,
      monthlyGlobal: DEFAULT_MONTHLY_TOKENS_GLOBAL,
    });
    assert.deepEqual(
      parseBudgets({
        ASSISTANT_DAILY_TOKENS_PER_USER: "50000",
        ASSISTANT_MONTHLY_TOKENS_PER_USER: " 1_000_000 ",
        ASSISTANT_MONTHLY_TOKENS_GLOBAL: "20000000",
      }),
      { dailyPerUser: 50_000, monthlyPerUser: 1_000_000, monthlyGlobal: 20_000_000 },
    );
    for (const bad of ["", "abc", "-5", "0", "1.5", "1e6", "99999999999"]) {
      assert.equal(parseBudget(bad, 7), 7, `"${bad}" falls back`);
    }
  });
});

describe(
  "assistant budget guard (database)",
  { skip: testDatabaseUrl ? false : "TEST_DATABASE_URL is not set" },
  () => {
    let mod: typeof import("@/lib/assistant-budget");
    let rl: typeof import("@/lib/rate-limit");
    let prisma: typeof import("@/lib/db").prisma;
    const user = `test-budget-${randomUUID()}`;
    const other = `test-budget-${randomUUID()}`;
    const now = new Date();
    /** Tokens this test put on the shared global counter */
    let recorded = 0;
    const record = async (tokens: number, at = now) => {
      await mod.recordAssistantUsage(user, tokens, at);
      recorded += tokens;
    };
    // The global counter is shared with the running app, so the guard is
    // tested with a ceiling no real use reaches, then with one already passed
    const roomy = { dailyPerUser: 1000, monthlyPerUser: 5000, monthlyGlobal: 2_000_000_000 };

    before(async () => {
      mod = await import("@/lib/assistant-budget");
      rl = await import("@/lib/rate-limit");
      ({ prisma } = await import("@/lib/db"));
    });

    after(async () => {
      // Take this test's tokens back off the global counter
      const global = budgetKeys(user).global;
      await prisma.rateLimit.updateMany({
        where: { key: global },
        data: { count: { decrement: recorded } },
      });
      await prisma.rateLimit.deleteMany({
        where: {
          OR: [
            { key: { contains: user } },
            { key: { contains: other } },
            // The hourly alert gate the paused test set
            { key: "assistant-paused-alert:global" },
          ],
        },
      });
      await prisma.$disconnect();
    });

    it("adds amounts atomically and starts again in a new period", async () => {
      const key = `test-counter-${user}`;
      const jan = new Date("2026-01-01T00:00:00.000Z");
      const feb = new Date("2026-02-01T00:00:00.000Z");
      assert.equal(await rl.addToCounter(key, 10, jan), 10);
      await Promise.all(Array.from({ length: 20 }, () => rl.addToCounter(key, 5, jan)));
      assert.equal(await rl.readCounter(key, jan), 110);
      // A new period: the old count is gone
      assert.equal(await rl.readCounter(key, feb), 0);
      assert.equal(await rl.addToCounter(key, 7, feb), 7);
      // A late write for the old period never resets the new one
      assert.equal(await rl.addToCounter(key, 1, jan), 8);
      assert.equal(await rl.readCounter(key, feb), 8);
    });

    it("lets a user under budget through, then refuses with the 429 shape", async () => {
      assert.equal(await mod.assistantBudgetRefusal(user, { now, budgets: roomy }), null);

      await record(600);
      await record(400);
      const usage = await mod.readBudgetUsage(user, now);
      assert.equal(usage.day, 1000);
      assert.equal(usage.month, 1000);

      const res = await mod.assistantBudgetRefusal(user, { now, budgets: roomy });
      assert.ok(res);
      assert.equal(res.status, 429);
      assert.deepEqual(await res.json(), {
        error: "assistant_budget",
        scope: "day",
        message: "You've reached today's limit for the assistant. It resets at midnight UTC.",
      });

      // Someone else is unaffected
      assert.equal(await mod.assistantBudgetRefusal(other, { now, budgets: roomy }), null);
    });

    it("refuses on the monthly budget once the day has turned", async () => {
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      // Same month only: skip the check on the last day of a month
      if (utcMonthStart(tomorrow).getTime() !== utcMonthStart(now).getTime()) return;
      await record(1500);
      const res = await mod.assistantBudgetRefusal(user, {
        now: tomorrow,
        budgets: { ...roomy, monthlyPerUser: 2500 },
      });
      assert.ok(res);
      assert.equal(res.status, 429);
      assert.equal(((await res.json()) as { scope: string }).scope, "month");
    });

    it("pauses everyone with a 503 once the global ceiling is passed", async () => {
      const res = await mod.assistantBudgetRefusal(other, {
        now,
        budgets: { ...roomy, monthlyGlobal: 1 },
      });
      assert.ok(res);
      assert.equal(res.status, 503);
      assert.deepEqual(await res.json(), {
        error: "assistant_paused",
        message: "The assistant is paused for now. Everything else in Caley works as usual.",
      });
    });
  },
);
