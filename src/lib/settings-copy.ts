/**
 * Words for the clients, Diary and Settings screens that depend on data:
 * what deleting a client takes with it, what releasing a pencil leaves
 * behind, and what a connected app can do. Pure, so each sentence is tested.
 */
import { format } from "date-fns";

import { type HoldLike, holdRangeLabel } from "@/lib/holds";

/** "A", "A and B", "A, B and C" */
export const listNames = (names: string[]) =>
  names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/**
 * What a client's delete confirmation says under "Delete <name>?". Pencils
 * cascade with the client; invoices keep their own copy of its details (the
 * invoice's client link is set to null). `pencils` is null when the Diary
 * couldn't be read, so the count isn't known.
 */
export const clientDeleteWarning = (pencils: number | null) => {
  const kept = "Invoices already made are kept.";
  if (pencils === null) {
    return `Any pencils for this client will be deleted too. ${kept}`;
  }
  if (pencils === 0) return kept;
  return `Its ${pencils} pencil${pencils === 1 ? "" : "s"} will be deleted too. ${kept}`;
};

/** How many holds (pencils and confirmed jobs alike) belong to a client */
export const holdsForClient = (
  holds: ReadonlyArray<{ client: { id: string } }> | undefined,
  clientId: string,
): number | null =>
  holds ? holds.filter((h) => h.client.id === clientId).length : null;

type NamedHold = HoldLike & { showName: string };

/**
 * What happens to a pencil's dates when it's released, in words: who moves
 * up, who still holds which of them, or that they're free. `promotedIds` is
 * who moves up to 1st (from `promotedByRelease` before, or the server's
 * answer after). Never says the dates are free while another hold has them.
 */
export const releaseOutcome = (
  holds: NamedHold[],
  released: NamedHold,
  promotedIds: string[],
  currentYear?: number,
) => {
  const mine = new Set(released.dates);
  const sharing = holds.filter(
    (h) => h.id !== released.id && h.dates.some((d) => mine.has(d)),
  );
  if (sharing.length === 0) {
    return `Its dates (${holdRangeLabel(released.dates, currentYear)}) are free again.`;
  }
  const promoted = sharing.filter((h) => promotedIds.includes(h.id));
  const others = sharing.filter((h) => !promotedIds.includes(h.id));
  const sentences: string[] = [];
  if (promoted.length > 0) {
    sentences.push(
      `${listNames(promoted.map((h) => h.showName))} ${promoted.length === 1 ? "moves" : "move"} up to 1st pencil.`,
    );
  }
  for (const hold of others) {
    const shared = hold.dates.filter((d) => mine.has(d));
    sentences.push(
      `${hold.showName} still holds ${holdRangeLabel(shared, currentYear)}.`,
    );
  }
  return sentences.join(" ");
};

/** What each OAuth scope lets a connected app do, in words */
const SCOPE_WORDS: Record<string, string> = {
  "invoices:read": "Read your invoices and clients",
  "invoices:write": "Create and change draft invoices and pencils",
};

/** The scopes a person would recognise, in a fixed order; the rest are dropped */
export const scopeDescriptions = (scopes: string[]) =>
  Object.keys(SCOPE_WORDS)
    .filter((scope) => scopes.includes(scope))
    .map((scope) => SCOPE_WORDS[scope]!);

/** "9 Jun 2026" */
export const shortDate = (value: string | Date) =>
  format(new Date(value), "d MMM yyyy");
