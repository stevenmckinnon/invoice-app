import { headers } from "next/headers";
import { NextResponse } from "next/server";

import {
  accountExportFilename,
  buildAccountExport,
} from "@/lib/account-export";
import { auth } from "@/lib/auth";
import { checkRateLimit, type RateLimitWindow } from "@/lib/rate-limit";
import { routeError } from "@/lib/route-error";

/** The heaviest read in the app: everything the user has, in one go */
const ACCOUNT_EXPORT_RATE_LIMITS: RateLimitWindow[] = [
  { name: "account-export", limit: 5, windowMs: 60 * 60 * 1000 },
];

/**
 * `GET /api/account/export`: a JSON download of everything the signed-in user
 * has in Caley (account, profile with bank details, clients, invoices with
 * their lines and days, pencils and saved chats). Works with a cookie or the
 * app's bearer token. Never includes passwords, sessions, OAuth tokens or
 * anyone else's data (see account-export.ts).
 */
export const GET = async () => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const limit = await checkRateLimit(
      session.user.id,
      ACCOUNT_EXPORT_RATE_LIMITS,
    );
    if (!limit.ok) {
      const minutes = Math.ceil(limit.retryAfterSeconds / 60);
      return NextResponse.json(
        {
          error: `You've downloaded your data several times in the last hour. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        },
      );
    }

    const now = new Date();
    const data = await buildAccountExport(session.user.id, now);
    if (!data) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${accountExportFilename(now)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return await routeError(err, { fallback: "Failed to export your data" });
  }
};
