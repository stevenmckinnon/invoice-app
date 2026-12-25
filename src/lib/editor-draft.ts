/**
 * The invoice editor's working state, as far as leaving and coming back are
 * concerned: whether it differs from what the editor opened with, and how a
 * tab keeps it across a reload. The rules are pure, so they are tested here and
 * the editor only wires them up; `forgetKeptDrafts` is the one exception.
 */
import {
  type Painted,
  type PaintedDay,
  toBillableDays,
} from "@/lib/day-editor";

export interface DraftExpense {
  description: string;
  quantity: number;
  /** As typed */
  unitPrice: string;
}

export interface DraftFields {
  clientId: string | null;
  showName: string;
  invoiceDate: string;
  invoiceNumber: string;
  /** Undefined while it follows the client */
  attentionTo?: string;
  notes: string;
  painted: Painted;
  expenses: DraftExpense[];
}

/** The expense rows that count: a blank row added and left is nothing */
export const countedExpenses = (expenses: DraftExpense[]) =>
  expenses
    .filter((e) => e.description.trim() || Number(e.unitPrice))
    .map((e) => ({
      description: e.description.trim(),
      quantity: e.quantity,
      unitPrice: Number.parseFloat(e.unitPrice) || 0,
    }));

const comparable = (fields: DraftFields) =>
  JSON.stringify({
    clientId: fields.clientId,
    showName: fields.showName.trim(),
    invoiceDate: fields.invoiceDate,
    invoiceNumber: fields.invoiceNumber.trim(),
    attentionTo: fields.attentionTo?.trim() ?? null,
    notes: fields.notes.trim(),
    // The days as billed, so painting a day and taking it off again is no change
    days: toBillableDays(fields.painted),
    expenses: countedExpenses(fields.expenses),
  });

/**
 * Whether the working invoice differs from what the editor opened with. The
 * baseline's number is the one the invoice had, or for a new invoice the one
 * filled in automatically, so the number alone changes nothing until the
 * person types their own.
 */
export const draftDiffers = (baseline: DraftFields, current: DraftFields) =>
  comparable(baseline) !== comparable(current);

const KEY_PREFIX = "caley-invoice-draft:";

/** Tells an open editor to stop keeping its draft; see `forgetKeptDrafts` */
export const FORGET_DRAFTS_EVENT = "caley:forget-drafts";

/**
 * Forgets every half-made invoice this tab holds, because the person is
 * leaving. An open editor writes its draft once more as the page goes, so it
 * is told to stop first.
 */
export const forgetKeptDrafts = () => {
  window.dispatchEvent(new Event(FORGET_DRAFTS_EVENT));
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(KEY_PREFIX)) sessionStorage.removeItem(key);
    }
  } catch {
    // Storage can be blocked; there is nothing kept to clear then
  }
};

/** Each kind of start keeps its own draft, so they never cross */
export const draftKey = ({
  invoiceId,
  correctsId,
  holdId,
}: {
  invoiceId?: string;
  correctsId?: string;
  holdId?: string;
}) =>
  `${KEY_PREFIX}${
    invoiceId
      ? `edit:${invoiceId}`
      : correctsId
        ? `corrects:${correctsId}`
        : holdId
          ? `hold:${holdId}`
          : "new"
  }`;

const VERSION = 1;

/**
 * What the tab keeps: the invoice's own working fields and nothing else. The
 * number only if the person typed it, so a restored new invoice still takes
 * the next number in the sequence.
 */
export const serialiseDraft = (
  fields: DraftFields,
  { keepNumber }: { keepNumber: boolean },
) =>
  JSON.stringify({
    v: VERSION,
    clientId: fields.clientId,
    showName: fields.showName,
    invoiceDate: fields.invoiceDate,
    invoiceNumber: keepNumber ? fields.invoiceNumber : "",
    attentionTo: fields.attentionTo ?? null,
    notes: fields.notes,
    days: [...fields.painted.entries()],
    expenses: fields.expenses.map(({ description, quantity, unitPrice }) => ({
      description,
      quantity,
      unitPrice,
    })),
  });

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_TYPES = new Set(["work", "travel", "dark", "off"]);
const DIRECTIONS = new Set(["out", "home", "auto"]);

const isPaintedDay = (value: unknown): value is PaintedDay => {
  if (!value || typeof value !== "object") return false;
  const day = value as Record<string, unknown>;
  return (
    typeof day.type === "string" &&
    DAY_TYPES.has(day.type) &&
    (day.alsoTravel === undefined ||
      (typeof day.alsoTravel === "string" && DIRECTIONS.has(day.alsoTravel))) &&
    (day.direction === undefined ||
      day.direction === "out" ||
      day.direction === "home") &&
    (day.overtimeHours === undefined ||
      (typeof day.overtimeHours === "number" &&
        Number.isFinite(day.overtimeHours) &&
        day.overtimeHours >= 0))
  );
};

/** A kept draft, or null if there is none or it isn't one this code wrote */
export const parseDraft = (raw: string | null): DraftFields | null => {
  if (!raw) return null;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || data.v !== VERSION) return null;
  const text = (value: unknown) => (typeof value === "string" ? value : null);

  const showName = text(data.showName);
  const invoiceDate = text(data.invoiceDate);
  const invoiceNumber = text(data.invoiceNumber);
  const notes = text(data.notes);
  if (
    showName === null ||
    invoiceDate === null ||
    !DATE.test(invoiceDate) ||
    invoiceNumber === null ||
    notes === null ||
    !Array.isArray(data.days) ||
    !Array.isArray(data.expenses)
  ) {
    return null;
  }

  const painted: Painted = new Map();
  for (const entry of data.days) {
    if (
      !Array.isArray(entry) ||
      typeof entry[0] !== "string" ||
      !DATE.test(entry[0]) ||
      !isPaintedDay(entry[1])
    ) {
      return null;
    }
    painted.set(entry[0], entry[1]);
  }

  const expenses: DraftExpense[] = [];
  for (const e of data.expenses as unknown[]) {
    const row = e as Record<string, unknown> | null;
    if (
      !row ||
      typeof row.description !== "string" ||
      typeof row.unitPrice !== "string" ||
      typeof row.quantity !== "number" ||
      !(row.quantity > 0)
    ) {
      return null;
    }
    expenses.push({
      description: row.description,
      quantity: row.quantity,
      unitPrice: row.unitPrice,
    });
  }

  return {
    clientId: text(data.clientId),
    showName,
    invoiceDate,
    invoiceNumber,
    attentionTo: text(data.attentionTo) ?? undefined,
    notes,
    painted,
    expenses,
  };
};

/**
 * An amount as money in an input: "38.5" reads "38.50". Anything that isn't a
 * number, or is empty, is left as typed, so a half-typed value is never lost,
 * and neither are more than two decimals: the value never changes, only how
 * it's written.
 */
export const moneyInput = (value: string) => {
  const trimmed = value.trim();
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(trimmed)) return value;
  return Number.parseFloat(trimmed).toFixed(2);
};
