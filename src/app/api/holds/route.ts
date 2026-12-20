import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { holdInputSchema, holdSelect } from "@/lib/holds";
import { readJson, routeError } from "@/lib/route-error";

/** Every pencil you hold, confirmed ones too, by their first date */
export const GET = async () => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const holds = await prisma.hold.findMany({
      where: { userId: session.user.id },
      select: holdSelect,
    });
    holds.sort((a, b) => (a.dates[0] ?? "").localeCompare(b.dates[0] ?? ""));
    return NextResponse.json(holds);
  } catch (err) {
    return await routeError(err, { fallback: "Failed to load your pencils" });
  }
};

export const POST = async (req: NextRequest) => {
  try {
    return await createHold(req);
  } catch (err) {
    return await routeError(err, { fallback: "Failed to pencil the job" });
  }
};

const createHold = async (req: NextRequest) => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = { data: holdInputSchema.parse(await readJson(req)) };
  // A clientId from another user would put your pencil on their client
  const client = await prisma.client.findFirst({
    where: { id: parsed.data.clientId, userId: session.user.id },
    select: { id: true },
  });
  if (!client) {
    return NextResponse.json({ error: "Client not found" }, { status: 400 });
  }
  const hold = await prisma.hold.create({
    data: { ...parsed.data, userId: session.user.id },
    select: holdSelect,
  });
  return NextResponse.json(hold, { status: 201 });
};
