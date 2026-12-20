import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { listConnections } from "@/lib/connections";
import { routeError } from "@/lib/route-error";

/**
 * `GET /api/connections`: the apps the signed-in user has connected to Caley
 * through OAuth (Claude's connector), one entry per app, newest first.
 * Answers `{ connections: [{ id, name, connectedAt, scopes }] }`.
 */
export const GET = async () => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const connections = await listConnections(session.user.id);
    return NextResponse.json(
      { connections },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return await routeError(err, { fallback: "Failed to load connected apps" });
  }
};
