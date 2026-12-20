import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  holdSelect,
  holdUpdateSchema,
  isPencilled,
  promotedByRelease,
} from "@/lib/holds";
import { readJson, routeError } from "@/lib/route-error";

type RouteContext = { params: Promise<{ id: string }> };

/** Change a pencil's job, dates or rank. A confirmed one is its invoice's now. */
export const PATCH = async (req: NextRequest, context: RouteContext) => {
  try {
    return await updateHold(req, context);
  } catch (err) {
    return await routeError(err, { fallback: "Failed to change the pencil" });
  }
};

const updateHold = async (req: NextRequest, { params }: RouteContext) => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const parsed = { data: holdUpdateSchema.parse(await readJson(req)) };
  const hold = await prisma.hold.findFirst({
    where: { id, userId: session.user.id },
    select: { id: true, invoiceId: true },
  });
  if (!hold) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (hold.invoiceId) {
    return NextResponse.json(
      { error: "This job is confirmed: change its days on the invoice." },
      { status: 409 },
    );
  }
  if (parsed.data.clientId) {
    const client = await prisma.client.findFirst({
      where: { id: parsed.data.clientId, userId: session.user.id },
      select: { id: true },
    });
    if (!client) {
      return NextResponse.json({ error: "Client not found" }, { status: 400 });
    }
  }
  const updated = await prisma.hold.update({
    where: { id },
    data: parsed.data,
    select: holdSelect,
  });
  return NextResponse.json(updated);
};

/**
 * Release a pencil (or take a confirmed job off the Diary; its invoice stays).
 * Releasing a 1st moves the 2nd pencils on its dates up, in the same step.
 */
export const DELETE = async (req: NextRequest, context: RouteContext) => {
  try {
    return await releaseHold(req, context);
  } catch (err) {
    return await routeError(err, { fallback: "Failed to release the pencil" });
  }
};

const releaseHold = async (_req: NextRequest, { params }: RouteContext) => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const userId = session.user.id;
  // Read, delete and promote as one unit: two releases at the same moment
  // must not each decide from a list the other is about to change
  const promoted = await prisma.$transaction(async (tx) => {
    const holds = await tx.hold.findMany({
      where: { userId },
      select: { id: true, dates: true, rank: true, invoiceId: true },
    });
    const released = holds.find((hold) => hold.id === id);
    if (!released) return null;
    const promoted = isPencilled(released) ? promotedByRelease(holds, released) : [];
    await tx.hold.delete({ where: { id } });
    await tx.hold.updateMany({
      where: { id: { in: promoted }, userId },
      data: { rank: 1 },
    });
    return promoted;
  });
  if (!promoted) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ promoted });
};
