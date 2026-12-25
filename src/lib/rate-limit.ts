import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { isGuardedAuthPath } from "@/lib/signup-guard";

export interface RateLimitWindow {
  /** Distinguishes windows for the same subject, e.g. "chat:burst" */
  name: string;
  limit: number;
  windowMs: number;
}

export type RateLimitResult =
  | { ok: true }
  | { ok: false; window: RateLimitWindow; retryAfterSeconds: number };

/**
 * Fixed-window counter in Postgres. One statement per window: it either
 * starts a fresh window or increments the current one, atomically, so
 * concurrent requests on different serverless instances can't both slip
 * under the limit.
 *
 * A request counts against every window even when an earlier one already
 * refused it — otherwise someone sitting on the burst limit would never
 * accrue against the daily one.
 */
export const checkRateLimit = async (
  subject: string,
  windows: RateLimitWindow[],
): Promise<RateLimitResult> => {
  let refusal: RateLimitResult = { ok: true };

  for (const window of windows) {
    const key = `${window.name}:${subject}`;
    const windowSeconds = window.windowMs / 1000;

    const [row] = await prisma.$queryRaw<
      { count: number; windowStart: Date }[]
    >`
      INSERT INTO "RateLimit" ("key", "count", "windowStart")
      VALUES (${key}, 1, now())
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "RateLimit"."windowStart" <= now() - make_interval(secs => ${windowSeconds})
          THEN 1
          ELSE "RateLimit"."count" + 1
        END,
        "windowStart" = CASE
          WHEN "RateLimit"."windowStart" <= now() - make_interval(secs => ${windowSeconds})
          THEN now()
          ELSE "RateLimit"."windowStart"
        END
      RETURNING "count", "windowStart"
    `;

    if (refusal.ok && row.count > window.limit) {
      const resetsAt = row.windowStart.getTime() + window.windowMs;
      refusal = {
        ok: false,
        window,
        retryAfterSeconds: Math.max(1, Math.ceil((resetsAt - Date.now()) / 1000)),
      };
    }
  }

  return refusal;
};

/**
 * Deletes every counter kept for these subjects, whatever its window. Keys
 * end in `:<subject>`. Compared exactly rather than with LIKE, where the `_`
 * in an email address would match any character.
 */
export const clearRateLimits = async (
  db: Prisma.TransactionClient,
  subjects: string[],
) => {
  for (const subject of subjects) {
    const ending = `:${subject}`;
    await db.$executeRaw`
      DELETE FROM "RateLimit"
      WHERE right("key", length(${ending}::text)) = ${ending}
    `;
  }
};

/** The `RateLimit.count` column is a 32-bit integer */
const MAX_COUNT = 2_147_483_647;

/**
 * Adds `amount` to the counter `key` for the period that began at
 * `periodStart` (a UTC day or month, say), in one atomic statement, and
 * answers the new total. A counter left over from an earlier period starts
 * again from `amount`. The period start is stored in `windowStart`, so a
 * fixed key is reused from one period to the next with no new rows or
 * columns. The total is capped at what the column holds rather than
 * overflowing.
 */
export const addToCounter = async (
  key: string,
  amount: number,
  periodStart: Date,
): Promise<number> => {
  const add = Math.max(0, Math.min(MAX_COUNT, Math.round(amount)));
  const [row] = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "windowStart")
    VALUES (${key}, ${add}, ${periodStart})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "RateLimit"."windowStart" < ${periodStart}
        THEN ${add}
        ELSE LEAST("RateLimit"."count"::bigint + ${add}, ${MAX_COUNT})::int
      END,
      "windowStart" = GREATEST("RateLimit"."windowStart", ${periodStart})
    RETURNING "count"
  `;
  return row.count;
};

/**
 * The counter `key` for the period that began at `periodStart`; 0 when it
 * doesn't exist or belongs to an earlier period.
 */
export const readCounter = async (
  key: string,
  periodStart: Date,
): Promise<number> => {
  const row = await prisma.rateLimit.findUnique({ where: { key } });
  if (!row || row.windowStart < periodStart) return 0;
  return row.count;
};

/**
 * better-auth's rate-limit store. Its default keeps counts in memory, one
 * set per serverless instance, so sign-in guesses were only limited per warm
 * instance. The paths that check or send a password or a link
 * (`isGuardedAuthPath`) are counted here in Postgres instead, in the same
 * table, with no schema change. Everything else (session reads on every
 * page) stays in memory, so it doesn't cost a database write per request.
 */
const authMemory = new Map<string, { count: number; start: number }>();

export const authRateLimitStorage = {
  consume: async (
    key: string,
    rule: { window: number; max: number },
  ): Promise<{ allowed: boolean; retryAfter: number | null }> => {
    const windowMs = rule.window * 1000;
    if (isGuardedAuthPath(key)) {
      const result = await checkRateLimit(key, [
        { name: "auth", limit: rule.max, windowMs },
      ]);
      return result.ok
        ? { allowed: true, retryAfter: null }
        : { allowed: false, retryAfter: result.retryAfterSeconds };
    }

    const now = Date.now();
    if (authMemory.size > 10_000) {
      for (const [k, entry] of authMemory) {
        if (now - entry.start >= windowMs) authMemory.delete(k);
      }
    }
    const entry = authMemory.get(key);
    if (!entry || now - entry.start >= windowMs) {
      authMemory.set(key, { count: 1, start: now });
      return { allowed: true, retryAfter: null };
    }
    if (entry.count >= rule.max) {
      return {
        allowed: false,
        retryAfter: Math.max(1, Math.ceil((entry.start + windowMs - now) / 1000)),
      };
    }
    entry.count += 1;
    return { allowed: true, retryAfter: null };
  },
};
