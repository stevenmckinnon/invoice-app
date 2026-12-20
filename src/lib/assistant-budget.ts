/**
 * A spend ceiling for the assistant (`POST /api/chat`). Every reply costs
 * Anthropic credit and sign-up is open, so on top of the request-count limits
 * in the route, the tokens each reply actually used are counted per account
 * (per UTC day and per UTC month) and across everyone (per UTC month). An
 * account over its budget gets a 429 and the assistant stays quiet; once the
 * global ceiling is passed, every request gets a 503 and the owner is told
 * through Sentry, at most once an hour.
 *
 * Counters live in the existing `RateLimit` table (`addToCounter` in
 * rate-limit.ts), one row per counter: no schema change.
 *
 * ## The defaults, and what they cost
 *
 * The route uses `claude-haiku-5-5`. Price assumption (Anthropic's list
 * price, December 2026; correct it here if it changes): $0.10 per million
 * input tokens and $0.50 per million output tokens for prompts up to 100K
 * tokens, $0.50 / $2.50 beyond. A conversation is almost all input (each step
 * re-sends the conversation; replies are capped at 8,000 tokens), so a
 * million counted tokens costs roughly $0.10 to $0.20, and up to about $0.75
 * if every prompt ran past 100K tokens.
 *
 * - 300,000 tokens a day per account: about $0.03 to $0.06 a day, enough for
 *   a few dozen ordinary invoice conversations.
 * - 3,000,000 tokens a month per account: about $0.30 to $0.60 a month
 *   (worst case about $2.25).
 * - 150,000,000 tokens a month for everyone: about $15 to $30 a month
 *   (worst case about $110). It is a backstop for a crowd of new accounts,
 *   not the normal limit.
 *
 * Each can be changed through the environment (read once at start-up):
 * `ASSISTANT_DAILY_TOKENS_PER_USER`, `ASSISTANT_MONTHLY_TOKENS_PER_USER`,
 * `ASSISTANT_MONTHLY_TOKENS_GLOBAL` (whole numbers; anything else falls back
 * to the default).
 *
 * ## What counts
 *
 * Input plus output tokens of every model step, as the AI SDK reports them
 * when the step ends (cached input included: it is cheaper, but counting it
 * keeps the rule simple and errs on the safe side). A reply that is stopped
 * or disconnected counts the steps that finished; the step cut off mid-way
 * reports no usage, so at most one step (one request's worth) goes uncounted.
 * The check happens before a request, so one request may run past the budget;
 * the next one is refused.
 */
import * as Sentry from "@sentry/nextjs";

import { addToCounter, checkRateLimit, readCounter } from "@/lib/rate-limit";

export const DEFAULT_DAILY_TOKENS_PER_USER = 300_000;
export const DEFAULT_MONTHLY_TOKENS_PER_USER = 3_000_000;
export const DEFAULT_MONTHLY_TOKENS_GLOBAL = 150_000_000;

/** What the `RateLimit.count` column can hold */
const MAX_BUDGET = 2_147_483_647;

export interface AssistantBudgets {
  dailyPerUser: number;
  monthlyPerUser: number;
  monthlyGlobal: number;
}

/** A positive whole number from the environment, else the default */
export const parseBudget = (raw: string | undefined, fallback: number) => {
  if (raw === undefined) return fallback;
  const trimmed = raw.trim().replace(/_/g, "");
  if (!/^\d+$/.test(trimmed)) return fallback;
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_BUDGET) {
    return fallback;
  }
  return value;
};

export const parseBudgets = (
  env: Record<string, string | undefined>,
): AssistantBudgets => ({
  dailyPerUser: parseBudget(
    env.ASSISTANT_DAILY_TOKENS_PER_USER,
    DEFAULT_DAILY_TOKENS_PER_USER,
  ),
  monthlyPerUser: parseBudget(
    env.ASSISTANT_MONTHLY_TOKENS_PER_USER,
    DEFAULT_MONTHLY_TOKENS_PER_USER,
  ),
  monthlyGlobal: parseBudget(
    env.ASSISTANT_MONTHLY_TOKENS_GLOBAL,
    DEFAULT_MONTHLY_TOKENS_GLOBAL,
  ),
});

/** Read once, when the module loads */
export const ASSISTANT_BUDGETS = parseBudgets(process.env);

/** Midnight UTC at the start of `now`'s day */
export const utcDayStart = (now: Date) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

/** Midnight UTC on the 1st of `now`'s month */
export const utcMonthStart = (now: Date) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

/**
 * The counters' keys. Fixed per user: the period they belong to is kept in
 * the row's `windowStart`, so a new day or month starts the count again.
 */
export const budgetKeys = (userId: string) => ({
  day: `assistant-tokens:day:${userId}`,
  month: `assistant-tokens:month:${userId}`,
  global: "assistant-tokens:month:global",
});

export interface BudgetUsage {
  day: number;
  month: number;
  global: number;
}

export type BudgetDecision =
  | { ok: true }
  | { ok: false; kind: "paused" }
  | { ok: false; kind: "user"; scope: "day" | "month" };

/**
 * Whether a request may run. Reaching a budget counts as over it. The global
 * ceiling wins, since nothing the user waits for will lift it.
 */
export const budgetDecision = (
  usage: BudgetUsage,
  budgets: AssistantBudgets,
): BudgetDecision => {
  if (usage.global >= budgets.monthlyGlobal) return { ok: false, kind: "paused" };
  if (usage.day >= budgets.dailyPerUser) {
    return { ok: false, kind: "user", scope: "day" };
  }
  if (usage.month >= budgets.monthlyPerUser) {
    return { ok: false, kind: "user", scope: "month" };
  }
  return { ok: true };
};

export const BUDGET_MESSAGES = {
  day: "You've reached today's limit for the assistant. It resets at midnight UTC.",
  month: "You've reached this month's limit for the assistant. It resets on the 1st.",
  paused:
    "The assistant is paused for now. Everything else in Caley works as usual.",
} as const;

/** The status and JSON body a refusal answers with */
export const budgetRefusal = (
  decision: Exclude<BudgetDecision, { ok: true }>,
) =>
  decision.kind === "paused"
    ? {
        status: 503,
        body: { error: "assistant_paused", message: BUDGET_MESSAGES.paused },
      }
    : {
        status: 429,
        body: {
          error: "assistant_budget",
          scope: decision.scope,
          message: BUDGET_MESSAGES[decision.scope],
        },
      };

/** Input plus output tokens of one step's (or a reply's) usage */
export const tokensUsed = (
  usage:
    | { inputTokens?: number | undefined; outputTokens?: number | undefined }
    | undefined,
) => {
  const n = (v: number | undefined) =>
    typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
  return n(usage?.inputTokens) + n(usage?.outputTokens);
};

/** The counters for this user, now */
export const readBudgetUsage = async (
  userId: string,
  now = new Date(),
): Promise<BudgetUsage> => {
  const keys = budgetKeys(userId);
  const day = utcDayStart(now);
  const month = utcMonthStart(now);
  const [dayCount, monthCount, globalCount] = await Promise.all([
    readCounter(keys.day, day),
    readCounter(keys.month, month),
    readCounter(keys.global, month),
  ]);
  return { day: dayCount, month: monthCount, global: globalCount };
};

/** Adds a reply's (or a step's) tokens to all three counters */
export const recordAssistantUsage = async (
  userId: string,
  tokens: number,
  now = new Date(),
) => {
  if (!(tokens > 0)) return;
  const keys = budgetKeys(userId);
  const day = utcDayStart(now);
  const month = utcMonthStart(now);
  await Promise.all([
    addToCounter(keys.day, tokens, day),
    addToCounter(keys.month, tokens, month),
    addToCounter(keys.global, tokens, month),
  ]);
};

/**
 * Tells the owner the assistant has been paused, at most once an hour across
 * every serverless instance (counted in the same table).
 */
const reportPaused = async (usage: BudgetUsage, budgets: AssistantBudgets) => {
  const gate = await checkRateLimit("global", [
    { name: "assistant-paused-alert", limit: 1, windowMs: 60 * 60 * 1000 },
  ]);
  if (!gate.ok) return;
  Sentry.captureException(
    new Error(
      `The assistant is paused: ${usage.global} tokens used this month against a ceiling of ${budgets.monthlyGlobal} (ASSISTANT_MONTHLY_TOKENS_GLOBAL).`,
    ),
    { level: "error", tags: { feature: "assistant-budget" } },
  );
  await Sentry.flush(2000);
};

/**
 * The guard `/api/chat` runs before calling the model: null when the request
 * may go ahead, otherwise the refusal to answer with.
 */
export const assistantBudgetRefusal = async (
  userId: string,
  { now = new Date(), budgets = ASSISTANT_BUDGETS } = {},
): Promise<Response | null> => {
  const usage = await readBudgetUsage(userId, now);
  const decision = budgetDecision(usage, budgets);
  if (decision.ok) return null;
  if (decision.kind === "paused") await reportPaused(usage, budgets);
  const { status, body } = budgetRefusal(decision);
  return Response.json(body, { status });
};
