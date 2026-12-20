import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { revokeConnection } from "@/lib/connections";
import { routeError } from "@/lib/route-error";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * `DELETE /api/connections/<id>`: disconnects that app for the signed-in
 * user. Its consent, refresh tokens and stored access tokens are deleted, so
 * its next refresh fails and it has to be connected again. An access token it
 * already holds is a signed JWT and lasts until it expires (an hour at most).
 * 204 when done; 404 for an id that isn't one of this user's connections,
 * whether or not it exists for someone else.
 */
export const DELETE = async (_req: NextRequest, { params }: RouteContext) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    if (!id || id.length > 200) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const revoked = await revokeConnection(session.user.id, id);
    if (!revoked) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return new Response(null, { status: 204 });
  } catch (err) {
    return await routeError(err, { fallback: "Failed to disconnect the app" });
  }
};
