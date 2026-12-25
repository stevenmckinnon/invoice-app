import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  checkRateLimit,
  clearRateLimits,
  type RateLimitWindow,
} from "@/lib/rate-limit";
import { requireSession } from "@/lib/require-session";
import { readJson, routeError } from "@/lib/route-error";

/**
 * Password guesses per account. Whoever holds a stolen session cookie could
 * otherwise guess the password here without limit, and with it take the
 * account for good. Counted in Postgres, so it holds across instances.
 */
const ACCOUNT_DELETE_RATE_LIMITS: RateLimitWindow[] = [
  { name: "account-delete", limit: 5, windowMs: 10 * 60 * 1000 },
];

export const POST = async (req: NextRequest) => {
  try {
    const session = await requireSession();

    const body = await readJson(req);
    const { password, confirmation } = (
      typeof body === "object" && body !== null ? body : {}
    ) as { password?: unknown; confirmation?: unknown };

    // Verify confirmation text
    if (confirmation !== "DELETE MY ACCOUNT") {
      return NextResponse.json(
        { error: "Invalid confirmation text" },
        { status: 400 },
      );
    }

    const limit = await checkRateLimit(session.user.id, ACCOUNT_DELETE_RATE_LIMITS);
    if (!limit.ok) {
      const minutes = Math.ceil(limit.retryAfterSeconds / 60);
      return NextResponse.json(
        {
          error: `Too many password attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        },
      );
    }

    // Verify password before deletion
    const account = await prisma.account.findFirst({
      where: {
        userId: session.user.id,
        providerId: "credential",
      },
    });

    if (!account?.password) {
      return NextResponse.json(
        { error: "Unable to verify account" },
        { status: 400 },
      );
    }

    // better-auth hashes with scrypt, so verify with its own hasher
    const { password: hasher } = await auth.$context;
    const isValid =
      typeof password === "string" &&
      (await hasher.verify({ hash: account.password, password }));

    if (!isValid) {
      return NextResponse.json({ error: "Invalid password" }, { status: 401 });
    }

    // Delete user and all related data (cascading delete configured in Prisma schema)
    await prisma.$transaction(async (tx) => {
      const { email } = await tx.user.delete({
        where: { id: session.user.id },
        select: { email: true },
      });
      // The abuse counters have no relation to cascade along, and their keys
      // hold the person's id and, for sign-ins, their email address
      await clearRateLimits(tx, [
        session.user.id,
        `email:${email.trim().toLowerCase()}`,
      ]);
    });

    return NextResponse.json({
      success: true,
    });
  } catch (err) {
    return await routeError(err, { fallback: "Failed to delete account" });
  }
};
