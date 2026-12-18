/**
 * Pencils for the assistant and the MCP connector: see what's held, pencil a
 * job, change one, release one. The same rules as the Diary and its routes
 * (`holds.ts`): a confirmed job belongs to its invoice, releasing a 1st moves
 * the 2nds on its dates up, and every query is scoped to the user.
 *
 * The work is in plain functions so the connector calls them directly; the
 * chat tools at the bottom only wrap them.
 */
import { tool } from "ai";
import { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import {
  clashesOf,
  followUpOf,
  holdDatesSchema,
  type HoldFollowUp,
  holdRangeLabel,
  isPencilled,
  MAX_HOLD_DATES,
  promotedByRelease,
} from "@/lib/holds";

/** Today in the UK, as yyyy-mm-dd. The server runs on UTC, which during
 *  British Summer Time is still yesterday until 1am. */
export const ukToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(
    new Date(),
  );

/** The shape only: `holdDatesSchema` checks they're real dates and sorts them */
const datesInput = z
  .array(
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be an ISO date (YYYY-MM-DD)"),
  )
  .min(1)
  .max(MAX_HOLD_DATES);

const rankSchema = z
  .union([z.literal(1), z.literal(2)])
  .describe(
    "1: a 1st pencil, first refusal on the dates. 2: a 2nd pencil, next in line behind someone else's.",
  );

export const listPencilsInput = z.object({
  includePast: z
    .boolean()
    .default(false)
    .describe(
      "Also list jobs that are over and settled (confirmed and invoiced). Off by default: upcoming jobs and ones that still need something are always listed.",
    ),
});

export const createPencilInput = z.object({
  clientId: z.string().min(1).describe("ID of a saved client"),
  showName: z.string().trim().min(1).max(200).describe("The job's name"),
  dates: datesInput.describe(
    "Every held date, one entry each (YYYY-MM-DD). Work out real dates from what the user says.",
  ),
  rank: rankSchema.default(1),
});

export const updatePencilInput = z.object({
  id: z.string().min(1),
  clientId: z.string().min(1).optional(),
  showName: z.string().trim().min(1).max(200).optional(),
  dates: datesInput
    .optional()
    .describe(
      "Replaces the held dates: send all of them, not only the change.",
    ),
  rank: rankSchema.optional(),
});

export const releasePencilInput = z.object({
  id: z.string().min(1),
  confirmed: z
    .boolean()
    .default(false)
    .describe(
      "true only once the user has agreed, in this conversation, to release this pencil after hearing what it does. Leave it false to find out what releasing would do.",
    ),
});

const rowSelect = {
  id: true,
  showName: true,
  dates: true,
  rank: true,
  invoiceId: true,
  client: { select: { id: true, name: true } },
  invoice: { select: { id: true, invoiceNumber: true, status: true } },
} as const;

type Row = {
  id: string;
  showName: string;
  dates: string[];
  rank: number;
  invoiceId: string | null;
  client: { id: string; name: string };
  invoice: { id: string; invoiceNumber: string; status: string } | null;
};

const rankLabel = (rank: number) => (rank === 2 ? "2nd" : "1st");

/** "Triplemania (Lucha Co), 10–13 Dec, 1st pencil" */
const nameOf = (row: Row, today: string) =>
  `${row.showName} (${row.client.name}), ${holdRangeLabel(row.dates, Number(today.slice(0, 4)))}, ${
    isPencilled(row) ? `${rankLabel(row.rank)} pencil` : "confirmed"
  }`;

const FOLLOW_UPS: Record<HoldFollowUp, string> = {
  "passed-unconfirmed":
    "The dates have passed and it was never confirmed. If the job happened, it needs an invoice; if not, release it.",
  "finished-unsent":
    "The job is over and its invoice is still a draft: check overtime and expenses, then send it.",
};

const present = (row: Row, all: Row[], today: string) => {
  const clashes = clashesOf(all).get(row.id) ?? [];
  const followUp = followUpOf(row, row.invoice?.status ?? null, today);
  return {
    id: row.id,
    job: row.showName,
    client: row.client.name,
    clientId: row.client.id,
    dates: row.dates,
    when: holdRangeLabel(row.dates, Number(today.slice(0, 4))),
    state: isPencilled(row) ? ("pencilled" as const) : ("confirmed" as const),
    ...(isPencilled(row) && { rank: rankLabel(row.rank) }),
    ...(row.invoice && {
      invoice: {
        id: row.invoice.id,
        number: row.invoice.invoiceNumber,
        status: row.invoice.status,
      },
    }),
    ...(clashes.length > 0 && {
      clashesWith: clashes.map((other) => nameOf(other, today)),
    }),
    ...(followUp && { needs: FOLLOW_UPS[followUp] }),
  };
};

/** `db` is a transaction's client when the read must be part of one */
const allHolds = async (
  userId: string,
  db: Prisma.TransactionClient = prisma,
): Promise<Row[]> => {
  const rows = await db.hold.findMany({
    where: { userId },
    select: rowSelect,
  });
  return rows.sort((a, b) =>
    (a.dates[0] ?? "").localeCompare(b.dates[0] ?? ""),
  );
};

const ownClient = (userId: string, clientId: string) =>
  prisma.client.findFirst({
    where: { id: clientId, userId },
    select: { id: true },
  });

/** Real calendar dates, once each and in order, or why not */
const cleanDates = (dates: string[]) => {
  const parsed = holdDatesSchema.safeParse(dates);
  return parsed.success
    ? { dates: parsed.data }
    : { error: parsed.error.issues[0]?.message ?? "Those dates aren't valid." };
};

const noClient = (clientId: string) => ({
  error: `No saved client with id "${clientId}". A pencil needs a saved client: use an id from the client list, or ask the user to add the client first.`,
});

/**
 * Upcoming jobs and any that still need something, in date order. A job that
 * is over and settled is history, so it's left out unless asked for.
 */
export const listPencils = async (
  userId: string,
  { includePast }: z.infer<typeof listPencilsInput>,
  today = ukToday(),
) => {
  const all = await allHolds(userId);
  const pencils = all
    .map((row) => present(row, all, today))
    .filter(
      (hold) => includePast || hold.needs || (hold.dates.at(-1) ?? "") >= today,
    );
  return {
    today,
    pencils,
    ...(pencils.length === 0 && { note: "Nothing is pencilled." }),
  };
};

/** The jobs that are over and still need something, for the assistant to raise */
export const pencilsNeedingFollowUp = async (
  userId: string,
  today = ukToday(),
) => {
  const all = await allHolds(userId);
  return all
    .map((row) => present(row, all, today))
    .filter((hold) => hold.needs);
};

export const createPencil = async (
  userId: string,
  input: z.infer<typeof createPencilInput>,
  today = ukToday(),
) => {
  if (!(await ownClient(userId, input.clientId))) {
    return noClient(input.clientId);
  }
  const clean = cleanDates(input.dates);
  if ("error" in clean) return { error: clean.error };
  const created = await prisma.hold.create({
    data: { ...input, dates: clean.dates, userId },
    select: { id: true },
  });
  const all = await allHolds(userId);
  const row = all.find((hold) => hold.id === created.id)!;
  return { success: true, pencil: present(row, all, today) };
};

export const updatePencil = async (
  userId: string,
  { id, ...changes }: z.infer<typeof updatePencilInput>,
  today = ukToday(),
) => {
  const existing = await prisma.hold.findFirst({
    where: { id, userId },
    select: { id: true, invoiceId: true },
  });
  if (!existing) return { error: "No pencil with that id." };
  if (existing.invoiceId) {
    return {
      error:
        "This job is confirmed, so its days are changed on its invoice, not here.",
    };
  }
  if (changes.clientId && !(await ownClient(userId, changes.clientId))) {
    return noClient(changes.clientId);
  }
  const clean = changes.dates ? cleanDates(changes.dates) : null;
  if (clean && "error" in clean) return { error: clean.error };
  await prisma.hold.update({
    where: { id },
    data: { ...changes, ...(clean && { dates: clean.dates }) },
  });
  const all = await allHolds(userId);
  const row = all.find((hold) => hold.id === id)!;
  return { success: true, pencil: present(row, all, today) };
};

/**
 * Releasing deletes the pencil and moves the 2nds on a released 1st's dates
 * up, which can't be put back by pencilling it again. So the first call only
 * says what would happen; it takes `confirmed` to do it.
 */
export const releasePencil = async (
  userId: string,
  { id, confirmed }: z.infer<typeof releasePencilInput>,
  today = ukToday(),
) => {
  const release = async (db: Prisma.TransactionClient) => {
    const all = await allHolds(userId, db);
    const released = all.find((hold) => hold.id === id);
    if (!released) return { error: "No pencil with that id." };
    const promoted = promotedByRelease(all, released);
    const movesUp = all
      .filter((hold) => promoted.includes(hold.id))
      .map((hold) => nameOf(hold, today));

    if (!confirmed) {
      return {
        needsConfirmation: true,
        wouldRelease: nameOf(released, today),
        ...(movesUp.length > 0 && { wouldMoveUpTo1st: movesUp }),
        ...(released.invoice && {
          note: `This job is confirmed. Releasing takes it off the Diary; invoice ${released.invoice.invoiceNumber} stays as it is.`,
        }),
        next: "Nothing has changed. Tell the user this and ask; call again with confirmed: true only if they say yes.",
      };
    }

    await db.hold.delete({ where: { id } });
    await db.hold.updateMany({
      where: { id: { in: promoted }, userId },
      data: { rank: 1 },
    });
    return {
      success: true,
      released: nameOf(released, today),
      ...(movesUp.length > 0 && { movedUpTo1st: movesUp }),
    };
  };
  // A real release reads, deletes and promotes as one unit, so two at the
  // same moment can't each decide from a list the other is about to change.
  // Asking what a release would do writes nothing and needs no transaction.
  return confirmed ? prisma.$transaction(release) : release(prisma);
};

/** The chat assistant's pencil tools */
export const buildHoldTools = ({ userId }: { userId: string }) => ({
  listPencils: tool({
    description:
      "The Diary: dates held (pencilled) for jobs and jobs that are confirmed, in date order, with clashes and anything a finished job still needs. Use it for questions about availability, what's coming up, or before changing or releasing a pencil (it gives the ids).",
    inputSchema: listPencilsInput,
    execute: (input) => listPencils(userId, input),
  }),
  createPencil: tool({
    description:
      "Pencil a job: hold dates for a saved client before the job is confirmed. Not an invoice and not money. Say afterwards if it clashes with another hold.",
    inputSchema: createPencilInput,
    execute: (input) => createPencil(userId, input),
  }),
  updatePencil: tool({
    description:
      "Change a pencil's job name, client, dates or rank. A confirmed job can't be changed here.",
    inputSchema: updatePencilInput,
    execute: (input) => updatePencil(userId, input),
  }),
  releasePencil: tool({
    description:
      "Release a pencil: the dates are no longer held, and 2nd pencils on a released 1st's dates move up to 1st. Call it without confirmed first to learn what it would do, tell the user, and only call it with confirmed: true after they agree.",
    inputSchema: releasePencilInput,
    execute: (input) => releasePencil(userId, input),
  }),
});

export const HOLD_TOOL_NAMES = [
  "listPencils",
  "createPencil",
  "updatePencil",
  "releasePencil",
] as const;
