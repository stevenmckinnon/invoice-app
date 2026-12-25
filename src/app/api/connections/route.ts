import { NextResponse } from "next/server";

import { listConnections } from "@/lib/connections";
import { requireSession } from "@/lib/require-session";
import { routeError } from "@/lib/route-error";

/**
 * `GET /api/connections`: the apps the signed-in user has connected to Caley
 * through OAuth (Claude's connector), one entry per app, newest first.
 * Answers `{ connections: [{ id, name, connectedAt, scopes }] }`.
 */
export const GET = async () => {
  try {
    const session = await requireSession();
    const connections = await listConnections(session.user.id);
    return NextResponse.json(
      { connections },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return await routeError(err, { fallback: "Failed to load connected apps" });
  }
};
