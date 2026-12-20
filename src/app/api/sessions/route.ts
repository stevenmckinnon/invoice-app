import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { readJson, routeError } from "@/lib/route-error";

const revokeSchema = z.object({
  sessionId: z
    .string("Session is required.")
    .min(1, "Session is required.")
    .max(200, "Session must be 200 characters or fewer."),
});

export const GET = async () => {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sessions = await prisma.session.findMany({
      where: {
        userId: session.user.id,
      },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        createdAt: true,
        expiresAt: true,
        ipAddress: true,
        userAgent: true,
      },
    });

    return NextResponse.json(sessions);
  } catch (err) {
    return await routeError(err, { fallback: "Failed to fetch sessions" });
  }
};

export const DELETE = async (req: Request) => {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { sessionId } = revokeSchema.parse(await readJson(req));

    // Don't allow deleting the current session
    if (sessionId === session.session.id) {
      return NextResponse.json(
        { error: "Cannot revoke current session. Please sign out instead." },
        { status: 400 },
      );
    }

    // Scoped to the user, so someone else's session id deletes nothing and
    // answers as if it didn't exist
    const { count } = await prisma.session.deleteMany({
      where: { id: sessionId, userId: session.user.id },
    });
    if (count === 0) {
      return NextResponse.json(
        { error: "That session has already ended." },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return await routeError(err, { fallback: "Failed to revoke session" });
  }
};
