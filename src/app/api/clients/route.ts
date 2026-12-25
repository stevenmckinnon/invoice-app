import { NextRequest, NextResponse } from "next/server";

import { clientData, clientInputSchema, clientSelect } from "@/lib/client-input";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/require-session";
import { readJson, routeError } from "@/lib/route-error";

export const POST = async (req: NextRequest) => {
  try {
    const session = await requireSession();

    const parsed = clientInputSchema.parse(await readJson(req));

    const created = await prisma.client.create({
      data: { userId: session.user.id, ...clientData(parsed) },
      select: clientSelect,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return await routeError(err, { fallback: "Failed to create client" });
  }
};

export const GET = async () => {
  try {
    const session = await requireSession();

    const clients = await prisma.client.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      select: clientSelect,
    });

    return NextResponse.json(clients);
  } catch (err) {
    return await routeError(err, { fallback: "Failed to load clients" });
  }
};
