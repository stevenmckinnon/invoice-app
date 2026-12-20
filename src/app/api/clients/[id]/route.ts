import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { clientData, clientInputSchema, clientSelect } from "@/lib/client-input";
import { prisma } from "@/lib/db";
import { readJson, routeError } from "@/lib/route-error";

export const PUT = async (
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) => {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Verify the client belongs to the user
    const existingClient = await prisma.client.findFirst({
      where: { id, userId: session.user.id },
      select: { id: true },
    });

    if (!existingClient) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 });
    }

    const parsed = clientInputSchema.parse(await readJson(req));

    const updated = await prisma.client.update({
      where: { id, userId: session.user.id },
      data: clientData(parsed),
      select: clientSelect,
    });

    return NextResponse.json(updated);
  } catch (err) {
    return await routeError(err, { fallback: "Failed to update client" });
  }
};

export const DELETE = async (
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) => {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Verify the client belongs to the user
    const existingClient = await prisma.client.findFirst({
      where: { id, userId: session.user.id },
      select: { id: true },
    });

    if (!existingClient) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 });
    }

    await prisma.client.delete({
      where: { id, userId: session.user.id },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return await routeError(err, { fallback: "Failed to delete client" });
  }
};
