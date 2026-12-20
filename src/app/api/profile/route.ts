import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_SHORT_TEXT_LENGTH,
  currencyCode,
  isCalendarDate,
  text,
} from "@/lib/input-limits";
import { readJson, routeError } from "@/lib/route-error";
import { parseDate } from "@/lib/utils";

const profileSelect = {
  id: true,
  name: true,
  firstName: true,
  lastName: true,
  email: true,
  fullName: true,
  image: true,
  addressLine1: true,
  addressLine2: true,
  city: true,
  state: true,
  postalCode: true,
  country: true,
  dateOfBirth: true,
  iban: true,
  swiftBic: true,
  accountNumber: true,
  sortCode: true,
  bankAddress: true,
  currency: true,
} as const;

const name = (label: string) => text(label, MAX_NAME_LENGTH).nullish();
const short = (label: string) => text(label, MAX_SHORT_TEXT_LENGTH).nullish();

/**
 * Every field is optional: only the keys sent are changed, so a body of
 * `{ "currency": "EUR" }` changes the currency and nothing else. Unknown keys
 * (the web form also sends `email`) are ignored; the email changes through
 * better-auth, not here.
 */
const profileUpdateSchema = z.object({
  firstName: name("First name"),
  lastName: name("Last name"),
  name: name("Name"),
  fullName: name("Your name"),
  addressLine1: name("Address line 1"),
  addressLine2: name("Address line 2"),
  city: name("Town or city"),
  state: name("County or state"),
  postalCode: short("Postcode"),
  country: name("Country"),
  // yyyy-mm-dd; "" or null clears it
  dateOfBirth: z
    .string()
    .refine(
      (s) => s === "" || isCalendarDate(s),
      "Date of birth must be a real date, written yyyy-mm-dd.",
    )
    .nullish(),
  iban: short("IBAN"),
  swiftBic: short("SWIFT/BIC"),
  accountNumber: short("Account number"),
  sortCode: short("Sort code"),
  bankAddress: text("Bank address", MAX_NOTES_LENGTH).nullish(),
  currency: currencyCode.optional(),
});

/** The fields a whole-form save always sends (the web profile page and iOS) */
const isWholeForm = (body: Record<string, unknown>) =>
  ["firstName", "lastName", "addressLine1", "city", "country"].every(
    (key) => key in body,
  );

export const GET = async () => {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: profileSelect,
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json(user);
  } catch (err) {
    return await routeError(err, { fallback: "Failed to load your details" });
  }
};

export const PUT = async (req: NextRequest) => {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await readJson(req);
    const parsed = profileUpdateSchema.parse(body);
    const sent = body as Record<string, unknown>;

    const { dateOfBirth, firstName, lastName, name, fullName, ...rest } = parsed;

    // The display names follow the first and last name when those are sent
    // and no name is given; a partial body never writes "undefined undefined"
    const joined =
      firstName !== undefined || lastName !== undefined
        ? `${firstName ?? ""} ${lastName ?? ""}`.trim() || null
        : undefined;

    const data = {
      ...rest,
      firstName,
      lastName,
      name: name || fullName || joined || undefined,
      fullName: fullName || joined || undefined,
      // Sent as "" or null clears it. iOS leaves the key out to clear it, so
      // on a whole-form save a missing date of birth clears it too.
      dateOfBirth:
        dateOfBirth !== undefined
          ? dateOfBirth
            ? parseDate(dateOfBirth)
            : null
          : isWholeForm(sent)
            ? null
            : undefined,
    };

    const updatedUser = await prisma.user.update({
      where: { id: session.user.id },
      data,
      select: profileSelect,
    });

    return NextResponse.json(updatedUser);
  } catch (err) {
    return await routeError(err, { fallback: "Failed to save your details" });
  }
};
